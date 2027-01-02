// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import type {
  Biofeedback,
  CreateMesocycleRequest,
  DraftDay,
  Exercise,
  ExerciseWeek,
  MesoDay,
  MesoExercise,
  Mesocycle,
  RIRRange,
  SetLog,
  Settings,
  State,
} from "./types.ts";
import { defaultDayNames } from "./types.ts";
import { deepClone } from "./utils.ts";

export const SCHEMA_VERSION = 1;

// Week-over-week target weight-jump cutoff per intensity level that gates
// planned rep increases.
export const DEFAULT_ADD_REP_MAX_JUMP_PERCENTS: Record<string, number> = {
  heavy: 5,
  moderate: 5,
  light: 5,
};

// Linear intra-mesocycle weight ramp used by exercises with rep progression
// disabled. Without planned rep increases the load has to carry the whole
// progression, so the default ramp is steeper than the mesocycle's goal-derived
// intra jump. The default lives on Settings (Settings.linearRampPercent); each
// mesocycle snapshots the value it was created with, and the disable flag
// itself is per exercise.
export const DEFAULT_LINEAR_RAMP_PERCENT = 12.5;

// MAX_LINEAR_RAMP_PERCENT bounds a configured ramp; anything outside
// the valid range falls back to the default.
export const MAX_LINEAR_RAMP_PERCENT = 100;

export const DEFAULT_SETTINGS: Settings = {
  units: "lb",
  goal: "bulk",
  intraJumpPercents: { bulk: 7.5, cut: 5, maintenance: 0 },
  interJumpPercents: { bulk: 5, cut: 2.5, maintenance: 0 },
  maintenanceMuscles: [],
  theme: "dark",
  mesocycleWeeks: 5,
  deloadWeightCut: "none",
  disableSetProgression: false,
  addRepMaxJumpPercents: { ...DEFAULT_ADD_REP_MAX_JUMP_PERCENTS },
  linearRampPercent: DEFAULT_LINEAR_RAMP_PERCENT,
  compoundRir: { start: 3, end: 0 },
  isolationRir: { start: 3, end: 0 },
};

function normalizeRirRange(range?: RIRRange): RIRRange {
  const r = range || { start: 3, end: 0 };
  return {
    start: clamp(Math.round(r.start), -1, 4),
    end: clamp(Math.round(r.end), -1, 4),
  };
}

export function normalizeSettings(settings?: Partial<Settings>): Settings {
  const s: Settings = {
    ...DEFAULT_SETTINGS,
    ...settings,
    intraJumpPercents: {
      ...DEFAULT_SETTINGS.intraJumpPercents,
      ...settings?.intraJumpPercents,
    },
    interJumpPercents: {
      ...DEFAULT_SETTINGS.interJumpPercents,
      ...settings?.interJumpPercents,
    },
    maintenanceMuscles: settings?.maintenanceMuscles || [],
    mesocycleWeeks: settings?.mesocycleWeeks || 5,
    deloadWeightCut: normalizeDeloadWeightCut(settings?.deloadWeightCut),
    disableSetProgression: !!settings?.disableSetProgression,
    addRepMaxJumpPercents: normalizeAddRepMaxJumpPercents(
      settings?.addRepMaxJumpPercents,
    ),
    linearRampPercent: normalizeLinearRampPercent(settings?.linearRampPercent),
    compoundRir: normalizeRirRange(settings?.compoundRir),
    isolationRir: normalizeRirRange(settings?.isolationRir),
  };
  s.mesocycleWeeks = clamp(Math.round(s.mesocycleWeeks), 1, 12);
  return s;
}

export function normalizeState(state: State): State {
  const settings = normalizeSettings(state.settings);
  const mesocycles = state.mesocycles || [];
  for (const meso of mesocycles) {
    if (
      typeof meso.linearRampPercent !== "number" ||
      meso.linearRampPercent <= 0
    ) {
      // Legacy mesocycles without a snapshot follow the global setting until
      // they are recreated.
      meso.linearRampPercent = settings.linearRampPercent;
    }
    hydrateTargets(meso, settings);
  }
  return {
    ...state,
    schemaVersion: state.schemaVersion || SCHEMA_VERSION,
    revision: state.revision || 0,
    customExercises: state.customExercises || [],
    templates: state.templates || [],
    mesocycles,
    settings,
  };
}

export function uid(prefix: string): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${random}`;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

// countTrainingDays counts distinct training days. Multiple workouts sharing
// the same day name (e.g. two sessions on a Monday) count as a single training
// day. Falls back to the workout count when any name is missing, since the day
// cannot be distinguished in that case.
export function countTrainingDays(days: { name?: string }[]): number {
  if (days.length === 0) return 0;
  const seen = new Set<string>();
  for (const day of days) {
    const name = (day.name || "").trim().toLowerCase();
    if (!name) return days.length;
    seen.add(name);
  }
  return seen.size || days.length;
}

export function normalizeDeloadWeightCut(value?: string): string {
  return value === "full" || value === "second-half" ? value : "none";
}

// mesoSettings overlays a mesocycle's snapshotted settings onto the global
// settings, so edits to Settings only apply to mesocycles created after the
// change.
export function mesoSettings(
  m: Pick<
    Mesocycle,
    "maintenanceMuscles" | "addRepMaxJumpPercents" | "linearRampPercent"
  >,
  settings: Settings,
): Settings {
  return {
    ...settings,
    maintenanceMuscles: m.maintenanceMuscles,
    addRepMaxJumpPercents: m.addRepMaxJumpPercents,
    // Legacy mesocycles without a snapshot follow the global setting.
    linearRampPercent: m.linearRampPercent ?? settings.linearRampPercent,
  };
}

function normalizeAddRepMaxJumpPercents(
  value?: Record<string, number>,
): Record<string, number> {
  const out: Record<string, number> = { ...DEFAULT_ADD_REP_MAX_JUMP_PERCENTS };
  for (const [key, percent] of Object.entries(value || {})) {
    if (typeof percent !== "number" || !Number.isFinite(percent)) continue;
    out[key] = clamp(percent, 0.5, 100);
  }
  return out;
}

// normalizeLinearRampPercent clamps a requested ramp, falling back
// to the default for anything unset or out of range.
export function normalizeLinearRampPercent(value?: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_LINEAR_RAMP_PERCENT;
  }
  if (value <= 0 || value > MAX_LINEAR_RAMP_PERCENT) {
    return DEFAULT_LINEAR_RAMP_PERCENT;
  }
  return Math.round(value * 100) / 100;
}

// exerciseRampPercent returns the intra-mesocycle ramp percent driving an
// exercise's weekly weight ramp: the configured linear ramp from Settings when
// rep progression is disabled, otherwise the mesocycle's goal-derived intra jump.
export function exerciseRampPercent(
  ex: Pick<MesoExercise, "disableRepProgression">,
  settings: Pick<Settings, "linearRampPercent">,
  intraJumpPercent: number,
): number {
  if (!ex.disableRepProgression) return intraJumpPercent;
  return normalizeLinearRampPercent(settings.linearRampPercent);
}

// repProgressionOverride resolves a draft exercise's per-exercise progression
// override. The keys are only written when the option is on, so default
// exercises stay free of progression-override fields.
function repProgressionOverride(dg: {
  disableRepProgression?: boolean;
}): Partial<Pick<MesoExercise, "disableRepProgression">> {
  if (!dg.disableRepProgression) return {};
  return { disableRepProgression: true };
}

function addRepMaxJumpPercent(settings: Settings, label: string): number {
  const key = label.toLowerCase();
  const configured = settings.addRepMaxJumpPercents?.[key];
  if (
    typeof configured === "number" &&
    Number.isFinite(configured) &&
    configured > 0 &&
    configured <= 100
  ) {
    return configured;
  }
  return DEFAULT_ADD_REP_MAX_JUMP_PERCENTS[key] ?? 2.5;
}

function isDeloadWeek(weeks: number, week: number): boolean {
  return weeks > 1 && week === weeks;
}

function trainingWeeks(weeks: number): number {
  return weeks <= 1 ? 1 : weeks - 1;
}

function progressWeek(week: number, weeks: number): number {
  if (isDeloadWeek(weeks, week)) return 1;
  return Math.min(week, trainingWeeks(weeks));
}

function shouldCutDeloadWeight(
  mode: string | undefined,
  dayIdx: number,
  dayCount: number,
): boolean {
  if (dayCount <= 0) return false;
  switch (normalizeDeloadWeightCut(mode)) {
    case "full":
      return true;
    case "second-half":
      return dayIdx >= Math.ceil(dayCount / 2);
    default:
      return false;
  }
}

export function calculateSets(
  sets: number,
  feedback: [number, number, number, number],
): number {
  let maxAdd = 1;
  let oneRemove = 0;
  let twoRemove = 0;
  const occurrences = [0, 0, 0, 0];
  if (sets > 1) {
    oneRemove = 1;
    twoRemove = 1;
  }
  if (sets > 2) twoRemove = 2;
  for (const rating of feedback) {
    if (rating >= 1 && rating <= 4) occurrences[rating - 1] += 1;
  }
  if (occurrences[2] === 0 && occurrences[1] < 2) maxAdd += 1;
  if (occurrences[3] === 1) sets -= oneRemove;
  else if (occurrences[3] > 1) sets -= twoRemove;
  if (occurrences[3] === 0 && occurrences[2] < 2) sets += maxAdd;
  return Math.max(1, sets);
}

export function mapBiofeedback(
  f: Biofeedback,
): [number, number, number, number] {
  return [
    clamp(f.pump, 1, 4),
    clamp(f.effort, 1, 4),
    clamp(f.soreness, 1, 4),
    clamp(f.joint, 1, 4),
  ];
}

export function isFeedbackComplete(f: Biofeedback | undefined): boolean {
  if (!f) return false;
  return f.pump > 0 && f.effort > 0 && f.soreness > 0 && f.joint > 0;
}

export function targetsMuscle(
  ex: Pick<MesoExercise, "muscle">,
  muscle: string,
): boolean {
  const target = muscle.trim().toLowerCase();
  if (!target) return false;
  return (ex.muscle || "").trim().toLowerCase() === target;
}

interface MuscleFeedbackAggregate {
  pumpSum: number;
  pumpCount: number;
  effortSum: number;
  effortCount: number;
  sorenessSum: number;
  sorenessCount: number;
  jointSum: number;
  jointCount: number;
}

const emptyFeedbackAggregate = (): MuscleFeedbackAggregate => ({
  pumpSum: 0,
  pumpCount: 0,
  effortSum: 0,
  effortCount: 0,
  sorenessSum: 0,
  sorenessCount: 0,
  jointSum: 0,
  jointCount: 0,
});

function addFeedbackToAggregate(
  agg: MuscleFeedbackAggregate,
  fb: Biofeedback | undefined,
) {
  if (!fb) return;
  if (fb.pump > 0) {
    agg.pumpSum += clamp(fb.pump, 1, 4);
    agg.pumpCount += 1;
  }
  if (fb.effort > 0) {
    agg.effortSum += clamp(fb.effort, 1, 4);
    agg.effortCount += 1;
  }
  if (fb.soreness > 0) {
    agg.sorenessSum += clamp(fb.soreness, 1, 4);
    agg.sorenessCount += 1;
  }
  if (fb.joint > 0) {
    agg.jointSum += clamp(fb.joint, 1, 4);
    agg.jointCount += 1;
  }
}

function aggregateValue(sum: number, count: number, fallback = 2): number {
  if (count === 0) return clamp(fallback, 1, 4);
  return clamp(Math.round(sum / count), 1, 4);
}

function mesocycleWeekCount(m: Mesocycle): number {
  if (m.weeks > 0) return m.weeks;
  let weeks = 0;
  for (const day of m.days) {
    for (const ex of day.exercises) {
      if (ex.weeks.length > weeks) weeks = ex.weeks.length;
    }
  }
  return weeks;
}

function aggregateMuscleSessionFeedback(
  m: Mesocycle,
  dayIdx: number,
  weekIdx: number,
  muscle: string,
  excludeExerciseId?: string,
): MuscleFeedbackAggregate {
  const agg = emptyFeedbackAggregate();
  const day = m.days[dayIdx];
  if (!day || weekIdx < 0) return agg;
  for (const ex of day.exercises) {
    if (excludeExerciseId && ex.id === excludeExerciseId) continue;
    if (!targetsMuscle(ex, muscle)) continue;
    addFeedbackToAggregate(agg, ex.weeks[weekIdx]?.feedback);
  }
  return agg;
}

function dayTargetsMuscle(
  m: Mesocycle,
  dayIdx: number,
  weekIdx: number,
  muscle: string,
): boolean {
  const day = m.days[dayIdx];
  if (!day) return false;
  return day.exercises.some(
    (ex) => targetsMuscle(ex, muscle) && weekIdx < ex.weeks.length,
  );
}

function nextMuscleSession(
  m: Mesocycle,
  dayIdx: number,
  weekIdx: number,
  muscle: string,
): { dayIdx: number; weekIdx: number } | null {
  const dayCount = m.days.length;
  const weekCount = mesocycleWeekCount(m);
  if (
    !dayCount ||
    !weekCount ||
    weekIdx < 0 ||
    dayIdx < 0 ||
    dayIdx >= dayCount
  )
    return null;
  const start = weekIdx * dayCount + dayIdx;
  const total = weekCount * dayCount;
  for (let session = start + 1; session < total; session++) {
    const w = Math.floor(session / dayCount);
    const d = session % dayCount;
    if (dayTargetsMuscle(m, d, w, muscle)) return { dayIdx: d, weekIdx: w };
  }
  return null;
}

export function previousMuscleSession(
  m: Mesocycle,
  dayIdx: number,
  weekIdx: number,
  muscle: string,
): { dayIdx: number; weekIdx: number } | null {
  const dayCount = m.days.length;
  const weekCount = mesocycleWeekCount(m);
  if (
    !dayCount ||
    !weekCount ||
    weekIdx < 0 ||
    dayIdx < 0 ||
    dayIdx >= dayCount
  )
    return null;
  const start = weekIdx * dayCount + dayIdx;
  for (let session = start - 1; session >= 0; session--) {
    const w = Math.floor(session / dayCount);
    const d = session % dayCount;
    if (dayTargetsMuscle(m, d, w, muscle)) return { dayIdx: d, weekIdx: w };
  }
  return null;
}

// Composes the 4-point CalculateSets feedback for one session and muscle group:
// acute pump/effort from this session, delayed soreness/joint from the next
// session that targets the same muscle group. All four indicators must be
// present; incomplete feedback never produces a set adjustment.
export function muscleFeedbackForSession(
  m: Mesocycle,
  dayIdx: number,
  weekIdx: number,
  muscle: string,
  excludeExerciseId?: string,
): [number, number, number, number] | null {
  const acute = aggregateMuscleSessionFeedback(
    m,
    dayIdx,
    weekIdx,
    muscle,
    excludeExerciseId,
  );
  if (acute.pumpCount === 0 || acute.effortCount === 0) return null;
  const next = nextMuscleSession(m, dayIdx, weekIdx, muscle);
  if (!next) return null;
  const recovery = aggregateMuscleSessionFeedback(
    m,
    next.dayIdx,
    next.weekIdx,
    muscle,
  );
  if (recovery.sorenessCount === 0 || recovery.jointCount === 0) return null;
  return [
    aggregateValue(acute.pumpSum, acute.pumpCount),
    aggregateValue(acute.effortSum, acute.effortCount),
    aggregateValue(recovery.sorenessSum, recovery.sorenessCount),
    aggregateValue(recovery.jointSum, recovery.jointCount),
  ];
}

export interface MuscleSessionFeedbackParts {
  acutePump: number[];
  acuteEffort: number[];
  recoverySoreness: number[];
  recoveryJoint: number[];
}

function collectSessionFeedback(
  m: Mesocycle,
  dayIdx: number,
  weekIdx: number,
  muscle: string,
  excludeExerciseId?: string,
): {
  pump: number[];
  effort: number[];
  soreness: number[];
  joint: number[];
} {
  const values = {
    pump: [] as number[],
    effort: [] as number[],
    soreness: [] as number[],
    joint: [] as number[],
  };
  const day = m.days[dayIdx];
  if (!day) return values;
  for (const ex of day.exercises) {
    if (excludeExerciseId && ex.id === excludeExerciseId) continue;
    if (!targetsMuscle(ex, muscle)) continue;
    const fb = ex.weeks[weekIdx]?.feedback;
    if (!fb) continue;
    if (fb.pump > 0) values.pump.push(clamp(fb.pump, 1, 4));
    if (fb.effort > 0) values.effort.push(clamp(fb.effort, 1, 4));
    if (fb.soreness > 0) values.soreness.push(clamp(fb.soreness, 1, 4));
    if (fb.joint > 0) values.joint.push(clamp(fb.joint, 1, 4));
  }
  return values;
}

export function muscleSessionFeedbackParts(
  m: Mesocycle,
  dayIdx: number,
  weekIdx: number,
  muscle: string,
  excludeExerciseId?: string,
): MuscleSessionFeedbackParts {
  const acute = collectSessionFeedback(
    m,
    dayIdx,
    weekIdx,
    muscle,
    excludeExerciseId,
  );
  let recovery = {
    pump: [] as number[],
    effort: [] as number[],
    soreness: [] as number[],
    joint: [] as number[],
  };
  const next = nextMuscleSession(m, dayIdx, weekIdx, muscle);
  if (next) {
    recovery = collectSessionFeedback(m, next.dayIdx, next.weekIdx, muscle);
  }
  return {
    acutePump: acute.pump,
    acuteEffort: acute.effort,
    recoverySoreness: recovery.soreness,
    recoveryJoint: recovery.joint,
  };
}

export interface PreviousWorkoutFeedbackContext {
  dayIdx: number;
  weekIdx: number;
  sets: number;
  pump: number[];
  effort: number[];
  soreness: number[];
  joint: number[];
}

// Context for the previous muscle session that this session's lagging
// soreness/joint feedback finalizes.
export function previousWorkoutFeedbackContext(
  m: Mesocycle,
  dayIdx: number,
  weekIdx: number,
  muscle: string,
  excludeExerciseId?: string,
): PreviousWorkoutFeedbackContext | null {
  const prev = previousMuscleSession(m, dayIdx, weekIdx, muscle);
  if (!prev) return null;
  const previous = collectSessionFeedback(m, prev.dayIdx, prev.weekIdx, muscle);
  const current = collectSessionFeedback(
    m,
    dayIdx,
    weekIdx,
    muscle,
    excludeExerciseId,
  );
  const day = m.days[prev.dayIdx];
  const target = day?.exercises.find((ex) => targetsMuscle(ex, muscle));
  if (!target) return null;
  const prevWeek = target.weeks[prev.weekIdx];
  return {
    dayIdx: prev.dayIdx,
    weekIdx: prev.weekIdx,
    sets: prevWeek?.sets.length || target.sets,
    pump: previous.pump,
    effort: previous.effort,
    soreness: current.soreness,
    joint: current.joint,
  };
}

export function inferIntensity(
  ex: Pick<MesoExercise, "repStart">,
  weeks: number,
  intraJumpPercent = 0,
): { label: string; base: number; inc: number } {
  let label: string;
  let base: number;
  const repStart = ex.repStart > 0 ? ex.repStart : 12;
  if (repStart < 10) {
    label = "Heavy";
    base = 0.95;
  } else if (repStart < 20) {
    label = "Moderate";
    base = 0.65;
  } else {
    label = "Light";
    base = 0.45;
  }
  const tw = trainingWeeks(weeks);
  const inc =
    tw > 1 && intraJumpPercent > 0 ? intraJumpPercent / 100 / (tw - 1) : 0;
  return { label, base, inc };
}

// intensityRepAnchor returns the rep count at RIR 0 that anchors each
// intensity tier's default starting rep range. The anchors keep reps + RIR
// constant across the configured RIR range: the default 3→0 target yields
// 7-10 reps for heavy, 13-16 for moderate, and 24-27 for light, while a
// 4→1 ramp shifts each range down by one rep.
export function intensityRepAnchor(label: string): number {
  if (label === "Heavy") return 10;
  if (label === "Moderate") return 16;
  return 27;
}

// defaultRepRangeForRIR derives the starting rep range for an exercise in the
// given intensity tier from its configured RIR range. Lower (harder) RIR
// targets raise the starting reps so the range still lands on the tier's
// anchor rep count by the final training week.
export function defaultRepRangeForRIR(
  label: string,
  rir: RIRRange,
): { start: number; end: number } {
  const anchor = intensityRepAnchor(label);
  let start = anchor - rir.start;
  const end = anchor - rir.end;
  if (label === "Heavy" && start > 9) {
    // Keep derived heavy ranges inside the Heavy inference band
    // (repStart < 10) so aggressive RIR targets do not demote the
    // exercise to Moderate.
    start = 9;
  }
  start = Math.max(1, start);
  return { start, end: Math.max(start, end) };
}

// resolveDraftReps resolves the starting rep range for a draft exercise:
// explicit reps win, missing or invalid reps fall back to the RIR-derived
// range, and the end is never below the start. Mirrored by the rep
// resolution in CreateMesocycleFromDraft on the Go side.
function resolveDraftReps(
  dg: { repStart?: number; repEnd?: number },
  derived: { start: number; end: number },
): { start: number; end: number } {
  const start = dg.repStart && dg.repStart > 0 ? dg.repStart : derived.start;
  let end = dg.repEnd && dg.repEnd >= start ? dg.repEnd : derived.end;
  if (end < start) end = start + 3;
  return { start, end };
}

function repDropPerSet(label: string): number {
  if (label === "Heavy") return 1;
  if (label === "Moderate") return 2;
  return 3;
}

function perSetReps(
  firstSetReps: number,
  setIndex: number,
  drop: number,
): number {
  return Math.max(1, firstSetReps - setIndex * drop);
}

export function roundToIncrement(value: number, increment: number): number {
  if (increment <= 0) increment = 1;
  if (value <= 0) return 0;
  let rounded = Math.round(value / increment) * increment;
  if (rounded < increment) rounded = increment;
  return Math.round(rounded * 100) / 100;
}

export function isMaintenanceExercise(
  ex: Pick<MesoExercise, "muscle" | "maintenance">,
  settings: Settings,
): boolean {
  return (
    !!ex.maintenance ||
    settings.maintenanceMuscles.some(
      (m) => m.toLowerCase() === ex.muscle.toLowerCase(),
    )
  );
}

export function targetWeightMultiplier(
  ex: Pick<
    MesoExercise,
    "repStart" | "muscle" | "maintenance" | "disableRepProgression"
  >,
  week: number,
  weeks: number,
  settings: Settings,
  intraJumpPercent = 0,
): number {
  // Exercises with fixed reps ramp on the configured linear percentage from
  // Settings instead of the mesocycle's goal-derived intra jump.
  const ramp = exerciseRampPercent(ex, settings, intraJumpPercent);
  const { base, inc } = inferIntensity(ex, weeks, ramp);
  if (isMaintenanceExercise(ex, settings)) return base;
  let mult = base;
  const effectiveWeek = progressWeek(week, weeks);
  if (effectiveWeek > 1) {
    mult = base + (effectiveWeek - 1) * inc;
    const jump = Math.max(0, ramp / 100);
    if (mult > base + jump) mult = base + jump;
  }
  return mult;
}

export function targetWeight(
  ex: MesoExercise,
  week: number,
  weeks: number,
  settings: Settings,
  intraJumpPercent = 0,
): number {
  const mult = targetWeightMultiplier(
    ex,
    week,
    weeks,
    settings,
    intraJumpPercent,
  );
  if (ex.assisted) {
    // Mirrored progression: Base10RM is the assistance weight for the target
    // reps (e.g. an assisted pullup machine), and getting stronger means
    // *less* assistance. Start at Base10RM and shed the same weekly amount
    // a normal lift would add.
    const { base } = inferIntensity(ex, weeks, intraJumpPercent);
    return roundToIncrement(
      ex.base10rm - (mult - base) * ex.base10rm,
      ex.weightIncrement,
    );
  }
  return roundToIncrement(ex.base10rm * mult, ex.weightIncrement);
}

function weeklyTargetWeightJumpPercent(
  ex: MesoExercise,
  week: number,
  weeks: number,
  settings: Settings,
  intraJumpPercent: number,
): number {
  if (week <= 1) return 0;
  const prevWeight = targetWeight(
    ex,
    week - 1,
    weeks,
    settings,
    intraJumpPercent,
  );
  const curWeight = targetWeight(ex, week, weeks, settings, intraJumpPercent);
  if (prevWeight <= 0) return 0;
  if (ex.assisted) {
    // For assisted exercises the weight counts down, so the gated jump is
    // the relative weekly reduction in assistance.
    if (curWeight >= prevWeight) return 0;
    return ((prevWeight - curWeight) / prevWeight) * 100;
  }
  if (curWeight <= prevWeight) return 0;
  return ((curWeight - prevWeight) / prevWeight) * 100;
}

export function targetReps(
  ex: MesoExercise,
  week: number,
  weeks: number,
  settings: Settings,
  intraJumpPercent = 0,
): number {
  const start = ex.repStart > 0 ? ex.repStart : 12;
  const end = ex.repEnd < start ? start : ex.repEnd;
  if (isDeloadWeek(weeks, week)) return Math.max(1, Math.floor(start / 2));
  const tw = trainingWeeks(weeks);
  // Fixed-rep exercises keep repStart for every training week; the exercise's
  // linear ramp carries the progression on the load side.
  if (
    ex.disableRepProgression ||
    isMaintenanceExercise(ex, settings) ||
    tw <= 1 ||
    end === start
  )
    return start;
  const { label } = inferIntensity(ex, weeks, intraJumpPercent);
  const maxJump = addRepMaxJumpPercent(settings, label);
  const maxWeek = Math.min(week, tw);
  let reps = start;
  let prevPlanned = start;
  for (let w = 2; w <= maxWeek; w++) {
    const t = (w - 1) / (tw - 1);
    const planned = start + Math.ceil((end - start) * t);
    const step = planned - prevPlanned;
    prevPlanned = planned;
    if (
      step > 0 &&
      weeklyTargetWeightJumpPercent(ex, w, weeks, settings, intraJumpPercent) <=
        maxJump
    ) {
      reps += step;
    }
  }
  return reps;
}

export function targetRIR(
  ex: MesoExercise,
  week: number,
  weeks: number,
  settings: Settings,
): number {
  return targetRIRFromRange(
    ex,
    week,
    weeks,
    ex.isCompound ? settings.compoundRir : settings.isolationRir,
    settings,
  );
}

function targetRIRFromRange(
  ex: MesoExercise,
  week: number,
  weeks: number,
  range: RIRRange,
  settings: Settings,
): number {
  const tw = trainingWeeks(weeks);
  if (isMaintenanceExercise(ex, settings) || tw <= 1) return range.start;
  const effectiveWeek = progressWeek(week, weeks);
  const t = (effectiveWeek - 1) / (tw - 1);
  const delta = (range.end - range.start) * t;
  if (range.end < range.start) {
    return range.start + Math.ceil(delta);
  }
  return range.start + Math.round(delta);
}

function effectiveSetReps(
  week: ExerciseWeek | undefined,
  setIndex: number,
  drop: number,
  fallbackFirst: number,
): number {
  const set = week?.sets[setIndex];
  if (set?.ignoreForProgression) {
    if (set.targetReps) return set.targetReps;
    return perSetReps(fallbackFirst, setIndex, drop);
  }
  if (set?.reps) return set.reps;
  if (set?.targetReps) return set.targetReps;
  return perSetReps(fallbackFirst, setIndex, drop);
}

function deloadTargetReps(
  si: number,
  week1Effective: number,
  plannedFirstWeek: number,
  plannedPrevFirst: number,
  prevWeek: ExerciseWeek | undefined,
  prevFirstReps: number,
  repDrop: number,
): number {
  const baseline = Math.max(1, Math.floor(week1Effective / 2));
  const plannedLast = perSetReps(plannedPrevFirst, si, repDrop);
  const effectiveLast = effectiveSetReps(prevWeek, si, repDrop, prevFirstReps);
  const week1Delta = week1Effective - perSetReps(plannedFirstWeek, si, repDrop);
  return Math.max(1, baseline + effectiveLast - plannedLast - week1Delta);
}

function resetSetLog(set: SetLog): void {
  set.done = false;
  set.weight = set.targetWeight;
  set.reps = set.targetReps;
  if (typeof set.targetRir === "number") set.rir = set.targetRir;
  set.ignoreForProgression = false;
}

export function resetExerciseWeek(ex: MesoExercise, weekIdx: number): void {
  const week = ex.weeks[weekIdx];
  if (!week) return;
  for (const set of week.sets) resetSetLog(set);
  delete week.feedback;
  delete week.applyRecommendedSets;
  week.recommendedSets = 0;
}

export function resetExercise(ex: MesoExercise): void {
  for (let wi = 0; wi < ex.weeks.length; wi++) resetExerciseWeek(ex, wi);
}

export function resetDayWeek(day: MesoDay, weekIdx: number): void {
  for (const ex of day.exercises) resetExerciseWeek(ex, weekIdx);
}

export function resetMesocycle(m: Mesocycle): void {
  for (const day of m.days) {
    for (const ex of day.exercises) resetExercise(ex);
  }
  m.currentWeek = 1;
  m.currentDay = 0;
  m.status = "active";
}

export function hydrateTargets(m: Mesocycle, settingsInput: Settings): void {
  const globalSettings = normalizeSettings(settingsInput);
  const settings = mesoSettings(m, globalSettings);
  m.weeks = Math.max(1, m.weeks || settings.mesocycleWeeks || 5);
  m.units = m.units || settings.units || "lb";
  m.goal = m.goal || settings.goal || "bulk";
  m.status = m.status || "active";
  m.currentWeek = clamp(m.currentWeek || 1, 1, m.weeks);
  m.deloadWeightCut = normalizeDeloadWeightCut(m.deloadWeightCut);
  m.daysPerWeek = countTrainingDays(m.days);

  for (const [dayIdx, day] of m.days.entries()) {
    for (const ex of day.exercises) {
      ex.sets = Math.max(1, ex.sets || 2);
      ex.weightIncrement = ex.weightIncrement || 5;
      ex.repStart = ex.repStart || 12;
      ex.repEnd = Math.max(ex.repStart, ex.repEnd || ex.repStart + 3);
      const range = rirRangeForMesocycle(m, ex.isCompound);
      ex.rirStart = range.start;
      ex.rirEnd = range.end;
      const intensity = inferIntensity(ex, m.weeks, m.intraJumpPercent);
      const repDrop = repDropPerSet(intensity.label);
      ex.intensityLabel = isMaintenanceExercise(ex, settings)
        ? "Maintenance"
        : intensity.label;
      ex.intensityMultiplier = intensity.base;
      while (ex.weeks.length < m.weeks)
        ex.weeks.push({ week: ex.weeks.length + 1, sets: [] });
      if (ex.weeks.length > m.weeks) ex.weeks.length = m.weeks;

      let week1Reps = 0;
      let week1SetReps: number[] = [];
      ex.weeks.forEach((week, wi) => {
        week.week = wi + 1;
        const deload = isDeloadWeek(m.weeks, week.week);
        let tw = targetWeight(
          ex,
          week.week,
          m.weeks,
          settings,
          m.intraJumpPercent,
        );
        if (
          deload &&
          shouldCutDeloadWeight(m.deloadWeightCut, dayIdx, m.days.length)
        ) {
          // Less assistance is harder, so a deload *adds* assistance.
          tw = roundToIncrement(
            ex.assisted ? tw * 2 : tw / 2,
            ex.weightIncrement,
          );
        }
        const trir = targetRIRFromRange(
          ex,
          week.week,
          m.weeks,
          range,
          settings,
        );
        const setCount =
          deload && ex.weeks[0]?.sets.length
            ? ex.weeks[0].sets.length
            : week.sets.length > 0
              ? week.sets.length
              : ex.sets;
        while (week.sets.length < setCount) {
          week.sets.push({
            weight: tw,
            reps: 0,
            done: false,
            targetWeight: tw,
            targetReps: 0,
            targetRir: trir,
            rir: trir,
          });
        }
        if (week.sets.length > setCount) week.sets.length = setCount;

        const plannedPrevFirst =
          wi > 0
            ? targetReps(ex, wi, m.weeks, settings, m.intraJumpPercent)
            : 0;
        const plannedCurFirst =
          wi > 0
            ? targetReps(ex, wi + 1, m.weeks, settings, m.intraJumpPercent)
            : 0;
        const prevWeek = wi > 0 ? ex.weeks[wi - 1] : undefined;
        const prevFirstReps = prevWeek
          ? effectiveSetReps(prevWeek, 0, repDrop, plannedPrevFirst)
          : 0;
        const plannedFirstWeek =
          wi === 0 || deload
            ? targetReps(ex, 1, m.weeks, settings, m.intraJumpPercent)
            : 0;
        const firstSetTarget = wi === 0 ? plannedFirstWeek : 0;

        for (const [si, set] of week.sets.entries()) {
          let setReps: number;
          if (wi === 0) {
            setReps = perSetReps(firstSetTarget, si, repDrop);
          } else if (deload) {
            const week1Effective =
              week1SetReps[si] ??
              effectiveSetReps(
                ex.weeks[0],
                si,
                repDrop,
                week1Reps || plannedFirstWeek,
              );
            setReps = deloadTargetReps(
              si,
              week1Effective,
              plannedFirstWeek,
              plannedPrevFirst,
              prevWeek,
              prevFirstReps,
              repDrop,
            );
          } else {
            const plannedCur = perSetReps(plannedCurFirst, si, repDrop);
            const plannedPrev = perSetReps(plannedPrevFirst, si, repDrop);
            const prevReps = effectiveSetReps(
              prevWeek,
              si,
              repDrop,
              prevFirstReps,
            );
            setReps = Math.max(1, prevReps + plannedCur - plannedPrev);
          }
          const wasAutoWeight = !set.weight || set.weight === set.targetWeight;
          const wasAutoReps = !set.reps || set.reps === set.targetReps;
          set.targetWeight = tw;
          set.targetReps = setReps;
          set.targetRir = trir;
          set.rir = trir;
          if (!set.weight && !set.reps) {
            set.weight = tw;
            set.reps = setReps;
          } else {
            if (wasAutoWeight) set.weight = tw;
            if (wasAutoReps) set.reps = setReps;
          }
        }
        if (wi === 0) {
          week1SetReps = week.sets.map((_, si) =>
            effectiveSetReps(week, si, repDrop, firstSetTarget),
          );
          week1Reps =
            week1SetReps.length > 0 ? week1SetReps[0] : firstSetTarget;
        }
      });
    }
  }

  // Set recommendations are muscle-group based: acute pump/effort from this
  // session, delayed soreness/joint from the next session training the muscle.
  // Disabled mesocycles keep their set counts fixed; weight and rep
  // progression still apply.
  for (const [di, day] of m.days.entries()) {
    for (const ex of day.exercises) {
      ex.weeks.forEach((week, wi) => {
        if (isDeloadWeek(m.weeks, week.week) || m.disableSetProgression) {
          week.recommendedSets = 0;
          return;
        }
        const fb = muscleFeedbackForSession(m, di, wi, ex.muscle);
        week.recommendedSets = fb ? calculateSets(ex.sets, fb) : 0;
      });
    }
  }
}

function findExerciseDefinition(
  id: string | undefined,
  name: string | undefined,
  state: State,
  library: Exercise[],
): Exercise | undefined {
  const all = [...state.customExercises, ...library];
  if (id) {
    const byId = all.find((e) => e.id === id);
    if (byId) return byId;
  }
  if (name) {
    const lower = name.toLowerCase();
    return all.find((e) => e.name.toLowerCase() === lower);
  }
  return undefined;
}

// rirRangeForMesocycle returns the mesocycle's snapshotted RIR range for the
// exercise's intensity tier.
function rirRangeForMesocycle(
  m: Pick<Mesocycle, "compoundRir" | "isolationRir">,
  compound: boolean,
): RIRRange {
  return compound ? m.compoundRir : m.isolationRir;
}

function clampRirRange(range: RIRRange): RIRRange {
  return {
    start: clamp(Math.round(range.start), -1, 4),
    end: clamp(Math.round(range.end), -1, 4),
  };
}

// normalizeMesoRirRanges clamps requested mesocycle RIR overrides.
function normalizeMesoRirRanges(req: {
  compoundRir?: RIRRange;
  isolationRir?: RIRRange;
}): { compoundRir?: RIRRange; isolationRir?: RIRRange } {
  return {
    compoundRir: req.compoundRir ? clampRirRange(req.compoundRir) : undefined,
    isolationRir: req.isolationRir
      ? clampRirRange(req.isolationRir)
      : undefined,
  };
}

// rirRangesDiffer reports whether two RIR ranges diverge.
function rirRangesDiffer(a: RIRRange, b: RIRRange): boolean {
  return a.start !== b.start || a.end !== b.end;
}

export function createMesocycleFromDraft(
  req: CreateMesocycleRequest,
  stateInput: State,
  library: Exercise[],
): Mesocycle {
  const state = {
    ...stateInput,
    settings: normalizeSettings(stateInput.settings),
  };
  const settings = state.settings;
  const weeks = req.weeks || settings.mesocycleWeeks || 5;
  const deloadWeightCut = normalizeDeloadWeightCut(
    req.deloadWeightCut || settings.deloadWeightCut,
  );
  const goal = req.goal || settings.goal || "bulk";
  const units = req.units || settings.units || "lb";
  const intraJumpPercent =
    req.intraJumpPercent ?? settings.intraJumpPercents[goal] ?? 0;
  const interJumpPercent =
    req.interJumpPercent ?? settings.interJumpPercents[goal] ?? 0;
  const name = req.name.trim() || "Untitled mesocycle";
  const requestedStart = req.startedAt ? new Date(req.startedAt) : null;
  const startedAt =
    requestedStart && !Number.isNaN(requestedStart.getTime())
      ? req.startedAt!
      : new Date().toISOString();
  const draftDays: DraftDay[] =
    req.days.length > 0
      ? req.days
      : [{ name: "Monday", label: "Full Body", muscleGroups: [] }];
  const dayNames = defaultDayNames(draftDays.length);
  const rirOverrides = normalizeMesoRirRanges(req);
  // RIR ranges are snapshotted into the new mesocycle at creation, so later
  // edits to Settings only apply to new mesocycles.
  const compoundRir =
    rirOverrides.compoundRir ?? clampRirRange(settings.compoundRir);
  const isolationRir =
    rirOverrides.isolationRir ?? clampRirRange(settings.isolationRir);

  const m: Mesocycle = {
    id: uid("meso"),
    name,
    goal,
    units,
    weeks,
    daysPerWeek: countTrainingDays(draftDays),
    currentWeek: 1,
    currentDay: 0,
    createdAt: new Date().toISOString(),
    startedAt,
    status: "active",
    sourceTemplate: req.sourceTemplate,
    intraJumpPercent,
    interJumpPercent,
    deloadWeightCut,
    disableSetProgression:
      req.disableSetProgression ?? settings.disableSetProgression ?? false,
    compoundRir,
    isolationRir,
    customRir:
      rirRangesDiffer(compoundRir, settings.compoundRir) ||
      rirRangesDiffer(isolationRir, settings.isolationRir),
    maintenanceMuscles: [...settings.maintenanceMuscles],
    addRepMaxJumpPercents: { ...settings.addRepMaxJumpPercents },
    linearRampPercent: normalizeLinearRampPercent(settings.linearRampPercent),
    notes: req.notes,
    days: draftDays.map((dd, di) => ({
      id: dd.id || uid("day"),
      name: dd.name || dayNames[di],
      label: dd.label,
      muscleGroups: dd.muscleGroups.map((g) => ({ ...g })),
      exercises: dd.muscleGroups.flatMap((dg) => {
        if (!dg.exerciseId && !dg.exerciseName) return [];
        const found = findExerciseDefinition(
          dg.exerciseId,
          dg.exerciseName,
          state,
          library,
        );
        const def: Exercise =
          found ||
          ({
            id: uid("ex"),
            name: dg.exerciseName || "Custom exercise",
            muscle: dg.muscle,
            equipment: "Other",
            repStart: 12,
            repEnd: 15,
            base10rm: 50,
            weightIncrement: 5,
            isCompound: false,
            custom: true,
          } as Exercise);
        const compound = def.isCompound;
        const range = compound ? compoundRir : isolationRir;
        const derived = defaultRepRangeForRIR(
          inferIntensity({ repStart: def.repStart }, 1).label,
          range,
        );
        const reps = resolveDraftReps(dg, derived);
        return [
          {
            id: uid("mex"),
            exerciseId: def.id,
            name: def.name,
            muscle: def.muscle || dg.muscle,
            secondaryMuscles: def.secondaryMuscles,
            equipment: def.equipment,
            videoUrl: def.videoUrl,
            repStart: reps.start,
            repEnd: reps.end,
            base10rm:
              dg.base10rm && dg.base10rm > 0 ? dg.base10rm : def.base10rm,
            isCompound: def.isCompound,
            rirStart: range.start,
            rirEnd: range.end,
            intensityTechnique: dg.intensityTechnique || "",
            maintenance: !!dg.maintenance,
            assisted: !!dg.assisted || !!def.assisted,
            sets: Math.max(1, dg.sets || 2),
            weightIncrement:
              dg.weightIncrement && dg.weightIncrement > 0
                ? dg.weightIncrement
                : def.weightIncrement || 5,
            ...repProgressionOverride(dg),
            weeks: [],
          } satisfies MesoExercise,
        ];
      }),
    })),
  };
  hydrateTargets(m, settings);
  return m;
}

function resizeExerciseSets(ex: MesoExercise, count: number): void {
  for (const week of ex.weeks) {
    while (week.sets.length < count) {
      const last = week.sets[week.sets.length - 1];
      week.sets.push({
        weight: 0,
        reps: 0,
        done: false,
        targetWeight: last?.targetWeight ?? ex.base10rm,
        targetReps: last?.targetReps ?? ex.repStart,
        targetRir: last?.targetRir ?? ex.rirStart ?? 0,
        rir: last?.targetRir ?? ex.rirStart ?? 0,
      });
    }
    if (week.sets.length > count) week.sets.length = count;
  }
}

// Updates an existing mesocycle from builder drafts while preserving matching
// exercises' logged sets, weekly progression history, and biofeedback.
export function updateMesocycleFromDraft(
  prev: Mesocycle,
  req: CreateMesocycleRequest,
  stateInput: State,
  library: Exercise[],
): Mesocycle {
  const state = {
    ...stateInput,
    settings: normalizeSettings(stateInput.settings),
  };
  const settings = state.settings;
  const m = deepClone(prev);
  const weeks = req.weeks || settings.mesocycleWeeks || m.weeks || 5;
  const goal = req.goal || m.goal || settings.goal || "bulk";
  const units = req.units || m.units || settings.units || "lb";
  const name = req.name.trim() || "Untitled mesocycle";
  const requestedStart = req.startedAt ? new Date(req.startedAt) : null;
  const startedAt =
    requestedStart && !Number.isNaN(requestedStart.getTime())
      ? req.startedAt!
      : m.startedAt;

  const previousExercises = new Map<string, MesoExercise>();
  for (const day of m.days) {
    for (const ex of day.exercises) previousExercises.set(ex.id, ex);
  }

  m.name = name;
  m.goal = goal;
  m.units = units;
  m.weeks = weeks;
  m.startedAt = startedAt;
  m.deloadWeightCut = normalizeDeloadWeightCut(
    req.deloadWeightCut || m.deloadWeightCut,
  );
  m.disableSetProgression =
    req.disableSetProgression ?? m.disableSetProgression ?? false;
  // Per-mesocycle RIR ranges: the builder sends them when custom RIR targets
  // are enabled; omitting them keeps the mesocycle's own snapshotted ranges,
  // since Settings edits must not retarget an existing mesocycle.
  const rirOverrides = normalizeMesoRirRanges(req);
  m.compoundRir = rirOverrides.compoundRir ?? m.compoundRir;
  m.isolationRir = rirOverrides.isolationRir ?? m.isolationRir;
  // An explicit range assignment re-evaluates the custom flag: the mesocycle
  // counts as custom only when its ranges diverge from the current defaults.
  // Omitting the ranges keeps both the frozen ranges and the flag.
  if (rirOverrides.compoundRir || rirOverrides.isolationRir) {
    m.customRir =
      rirRangesDiffer(m.compoundRir, settings.compoundRir) ||
      rirRangesDiffer(m.isolationRir, settings.isolationRir);
  }
  if (req.sourceTemplate !== undefined) m.sourceTemplate = req.sourceTemplate;
  if (req.notes !== undefined) m.notes = req.notes;
  if (goal !== prev.goal) {
    m.intraJumpPercent =
      req.intraJumpPercent ?? settings.intraJumpPercents[goal] ?? 0;
    m.interJumpPercent =
      req.interJumpPercent ?? settings.interJumpPercents[goal] ?? 0;
  }

  const draftDays: DraftDay[] =
    req.days.length > 0
      ? req.days
      : [{ name: "Monday", label: "Full Body", muscleGroups: [] }];
  const dayNames = defaultDayNames(draftDays.length);
  const doneSnapshots: {
    set: SetLog;
    weight: number;
    reps: number;
    rir?: number;
  }[] = [];

  m.days = draftDays.map((dd, di) => {
    const prevDay = m.days.find((day) => day.id === dd.id);
    return {
      id: dd.id || prevDay?.id || uid("day"),
      name: dd.name || prevDay?.name || dayNames[di],
      label: dd.label,
      muscleGroups: dd.muscleGroups.map((g) => ({ ...g })),
      exercises: dd.muscleGroups.flatMap((dg) => {
        if (!dg.exerciseId && !dg.exerciseName) return [];
        const prevEx = dg.id ? previousExercises.get(dg.id) : undefined;
        const def = findExerciseDefinition(
          dg.exerciseId,
          dg.exerciseName,
          state,
          library,
        );
        const exerciseChanged =
          !!prevEx &&
          ((!!dg.exerciseId && prevEx.exerciseId !== dg.exerciseId) ||
            (!dg.exerciseId &&
              !!dg.exerciseName &&
              prevEx.name.toLowerCase() !== dg.exerciseName.toLowerCase()));
        if (prevEx && !exerciseChanged) {
          const oldBase10rm = prevEx.base10rm;
          const oldIncrement = prevEx.weightIncrement;
          const oldSets = prevEx.sets;
          for (const week of prevEx.weeks) {
            for (const set of week.sets) {
              if (set.done) {
                doneSnapshots.push({
                  set,
                  weight: set.weight,
                  reps: set.reps,
                  rir: set.rir,
                });
              }
            }
          }
          prevEx.muscle = dg.muscle || prevEx.muscle;
          prevEx.sets = Math.max(1, dg.sets || prevEx.sets);
          if (prevEx.sets !== oldSets) resizeExerciseSets(prevEx, prevEx.sets);
          prevEx.weightIncrement =
            dg.weightIncrement && dg.weightIncrement > 0
              ? dg.weightIncrement
              : prevEx.weightIncrement;
          prevEx.base10rm =
            typeof dg.base10rm === "number" ? dg.base10rm : prevEx.base10rm;
          prevEx.intensityTechnique = dg.intensityTechnique || "";
          prevEx.maintenance = !!dg.maintenance;
          // Re-applying the override keeps an unchecked box from leaving a
          // stale flag behind on an exercise that kept its identity.
          if (dg.disableRepProgression) {
            prevEx.disableRepProgression = true;
          } else {
            delete prevEx.disableRepProgression;
          }
          if (dg.repStart && dg.repStart > 0) prevEx.repStart = dg.repStart;
          if (dg.repEnd && dg.repEnd >= prevEx.repStart) {
            prevEx.repEnd = dg.repEnd;
          }
          if (def) {
            prevEx.exerciseId = def.id;
            prevEx.name = def.name;
            prevEx.muscle = dg.muscle || def.muscle || prevEx.muscle;
            prevEx.secondaryMuscles = def.secondaryMuscles;
            prevEx.equipment = def.equipment;
            prevEx.videoUrl = def.videoUrl;
            prevEx.isCompound = def.isCompound;
          }
          if (
            prevEx.base10rm !== oldBase10rm ||
            prevEx.weightIncrement !== oldIncrement
          ) {
            for (const week of prevEx.weeks) {
              for (const set of week.sets) {
                if (!set.done) set.weight = 0;
              }
            }
          }
          return [prevEx];
        }

        const source: Exercise =
          def ||
          ({
            id: dg.exerciseId || uid("ex"),
            name: dg.exerciseName || "Custom exercise",
            muscle: dg.muscle,
            equipment: "Other",
            repStart: 12,
            repEnd: 15,
            base10rm: 50,
            weightIncrement: 5,
            isCompound: false,
            custom: true,
          } as Exercise);
        const range = rirRangeForMesocycle(m, source.isCompound);
        const derived = defaultRepRangeForRIR(
          inferIntensity({ repStart: source.repStart }, 1).label,
          range,
        );
        const reps = resolveDraftReps(dg, derived);
        return [
          {
            id: uid("mex"),
            exerciseId: source.id,
            name: source.name,
            muscle: dg.muscle || source.muscle,
            secondaryMuscles: source.secondaryMuscles,
            equipment: source.equipment,
            videoUrl: source.videoUrl,
            repStart: reps.start,
            repEnd: reps.end,
            base10rm:
              typeof dg.base10rm === "number" ? dg.base10rm : source.base10rm,
            isCompound: source.isCompound,
            rirStart: range.start,
            rirEnd: range.end,
            intensityTechnique: dg.intensityTechnique || "",
            maintenance: !!dg.maintenance,
            assisted: !!dg.assisted || !!source.assisted,
            sets: Math.max(1, dg.sets || 2),
            weightIncrement:
              dg.weightIncrement && dg.weightIncrement > 0
                ? dg.weightIncrement
                : source.weightIncrement || 5,
            ...repProgressionOverride(dg),
            weeks: [],
          } satisfies MesoExercise,
        ];
      }),
    };
  });

  hydrateTargets(m, settings);
  for (const snap of doneSnapshots) {
    snap.set.weight = snap.weight;
    snap.set.reps = snap.reps;
    if (typeof snap.rir === "number") snap.set.rir = snap.rir;
  }
  return m;
}

export function estimateRepsAtWeight(
  oldReps: number,
  oldWeight: number,
  newWeight: number,
  maxReps = oldReps,
): number {
  if (oldReps <= 0 || oldWeight <= 0 || newWeight <= 0) return oldReps;
  // Epley: 1RM = weight * (1 + reps / 30)
  const reps = (oldWeight / newWeight) * (oldReps + 30) - 30;
  return clamp(Math.round(reps), 1, maxReps);
}

function nextProgressionTargets(
  ex: MesoExercise,
  jump: number,
): { base10rm: number; repStart: number; repEnd: number } {
  let base10rm = ex.base10rm;
  let repStart = ex.repStart;
  let repEnd = ex.repEnd;
  if (base10rm <= 0) return { base10rm, repStart, repEnd };
  const label = inferIntensity(ex, 1).label;
  if (ex.assisted) {
    // Mirrored progression: shed assistance between mesocycles when the
    // jump survives rounding; otherwise add reps at the same assistance.
    if (label === "Heavy") {
      const delta = Math.max(2.5, (base10rm * jump) / 100);
      const reduced = Math.max(base10rm - delta, ex.weightIncrement);
      return {
        base10rm: roundToIncrement(reduced, ex.weightIncrement),
        repStart,
        repEnd,
      };
    }
    const candidate = roundToIncrement(
      base10rm * (1 - jump / 100),
      ex.weightIncrement,
    );
    if (candidate < base10rm) {
      return { base10rm: candidate, repStart, repEnd };
    }
    return { base10rm, repStart: repStart + 1, repEnd: repEnd + 1 };
  }
  if (repEnd >= 20) {
    let candidate = roundToIncrement(
      base10rm * (1 + jump / 100),
      ex.weightIncrement,
    );
    if (candidate > base10rm) {
      if (repStart < 20) {
        repStart = estimateRepsAtWeight(repStart, base10rm, candidate);
        repEnd = Math.max(
          repStart,
          estimateRepsAtWeight(repEnd, base10rm, candidate),
        );
      }
      return { base10rm: candidate, repStart, repEnd };
    }
    candidate = roundToIncrement(
      base10rm + ex.weightIncrement,
      ex.weightIncrement,
    );
    repStart = estimateRepsAtWeight(repStart, base10rm, candidate);
    repEnd = Math.max(
      repStart,
      estimateRepsAtWeight(repEnd, base10rm, candidate),
    );
    return { base10rm: candidate, repStart, repEnd };
  }
  if (label === "Heavy") {
    const delta = Math.max(2.5, (base10rm * jump) / 100);
    return {
      base10rm: roundToIncrement(base10rm + delta, ex.weightIncrement),
      repStart,
      repEnd,
    };
  }
  const candidate = roundToIncrement(
    base10rm * (1 + jump / 100),
    ex.weightIncrement,
  );
  if (candidate > base10rm) {
    return { base10rm: candidate, repStart, repEnd };
  }
  return { base10rm, repStart: repStart + 1, repEnd: repEnd + 1 };
}

export function nextMesocycle(
  prev: Mesocycle,
  settingsInput: Settings,
): Mesocycle {
  const settings = normalizeSettings(settingsInput);
  const jump = prev.interJumpPercent;
  const next = deepClone(prev);
  next.id = uid("meso");
  next.name = `${prev.name} (Next)`;
  next.createdAt = new Date().toISOString();
  next.startedAt = new Date().toISOString();
  next.status = "active";
  next.currentWeek = 1;
  next.currentDay = 0;
  next.interJumpPercent = jump;
  // The next mesocycle is a new one: settings-derived defaults (maintenance
  // muscles, rep-progression jump cutoffs) are snapshotted fresh from the
  // current Settings.
  next.maintenanceMuscles = [...settings.maintenanceMuscles];
  next.addRepMaxJumpPercents = { ...settings.addRepMaxJumpPercents };
  next.linearRampPercent = normalizeLinearRampPercent(
    settings.linearRampPercent,
  );

  const prevExercises = new Map<string, MesoExercise>();
  for (const day of prev.days) {
    for (const ex of day.exercises) prevExercises.set(ex.id, ex);
  }

  for (const day of next.days) {
    for (const ex of day.exercises) {
      const prevEx = prevExercises.get(ex.id);
      ex.weeks = [];
      if (!prevEx) continue;
      const maintenance = isMaintenanceExercise(prevEx, settings);
      if (maintenance || jump <= 0) continue;

      if (!prev.disableSetProgression) {
        let latestFeedback: Biofeedback | undefined;
        const lastTrainingWeek =
          prevEx.weeks.length > 1
            ? prevEx.weeks.length - 2
            : prevEx.weeks.length - 1;
        for (let i = lastTrainingWeek; i >= 0; i--) {
          if (prevEx.weeks[i].feedback) {
            latestFeedback = prevEx.weeks[i].feedback;
            break;
          }
        }
        if (isFeedbackComplete(latestFeedback)) {
          let newSets = calculateSets(
            prevEx.sets,
            mapBiofeedback(latestFeedback!),
          );
          if (
            latestFeedback!.pump + latestFeedback!.soreness < 4 &&
            newSets <= prevEx.sets
          ) {
            newSets = prevEx.sets + 1;
          }
          ex.sets = clamp(newSets, 1, 8);
        }
      }
      const progression = nextProgressionTargets(prevEx, jump);
      ex.base10rm = progression.base10rm;
      ex.repStart = progression.repStart;
      ex.repEnd = progression.repEnd;
      if (prevEx.disableRepProgression) {
        // Fixed reps stay frozen between mesocycles too; only the load
        // carries progression into the next block.
        ex.repStart = prevEx.repStart;
        ex.repEnd = prevEx.repEnd;
      }
    }
  }
  hydrateTargets(next, settings);
  return next;
}
