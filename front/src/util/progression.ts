// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import type {
  Biofeedback,
  CreateMesocycleRequest,
  DraftDay,
  Exercise,
  ExerciseWeek,
  MesoExercise,
  Mesocycle,
  RIRRange,
  Settings,
  State,
} from "@/util/types";
import { defaultDayNames } from "@/util/types";
import { deepClone } from "@/util/utils";

export const DEFAULT_SETTINGS: Settings = {
  units: "lb",
  goal: "bulk",
  intraJumpPercents: { bulk: 7.5, cut: 5, maintenance: 0 },
  interJumpPercents: { bulk: 5, cut: 2.5, maintenance: 0 },
  maintenanceMuscles: [],
  theme: "dark",
  mesocycleWeeks: 5,
  deloadWeightCut: "none",
  compoundRir: { start: 3, end: 0, configured: true },
  isolationRir: { start: 3, end: 0, configured: true },
};

function normalizeRirRange(range?: RIRRange): RIRRange {
  const r = range || { start: 3, end: 0 };
  if (!r.configured && r.start === 0 && r.end === 0) {
    return { start: 3, end: 0, configured: true };
  }
  return {
    start: clamp(Math.round(r.start), -1, 4),
    end: clamp(Math.round(r.end), -1, 4),
    configured: true,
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
    compoundRir: normalizeRirRange(settings?.compoundRir),
    isolationRir: normalizeRirRange(settings?.isolationRir),
  };
  s.mesocycleWeeks = clamp(Math.round(s.mesocycleWeeks), 1, 12);
  return s;
}

export function normalizeState(state: State): State {
  const settings = normalizeSettings(state.settings);
  const mesocycles = state.mesocycles || [];
  for (const meso of mesocycles) hydrateTargets(meso, settings);
  return {
    ...state,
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

export function normalizeDeloadWeightCut(value?: string): string {
  return value === "full" || value === "second-half" ? value : "none";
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
  const effort = f.effort || f.volume;
  return [
    clamp(f.pump, 1, 4),
    clamp(effort, 1, 4),
    clamp(f.soreness, 1, 4),
    clamp(f.joint, 1, 4),
  ];
}

export function inferIntensity(
  ex: Pick<MesoExercise, "repStart">,
  weeks: number,
  intraJumpPercent = 0,
): { label: string; base: number; inc: number } {
  let label: string;
  let base: number;
  const repStart = ex.repStart || 12;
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
  ex: MesoExercise,
  settings: Settings,
): boolean {
  return (
    !!ex.maintenance ||
    settings.maintenanceMuscles.some(
      (m) => m.toLowerCase() === ex.muscle.toLowerCase(),
    )
  );
}

export function targetWeight(
  ex: MesoExercise,
  week: number,
  weeks: number,
  settings: Settings,
  intraJumpPercent = 0,
): number {
  const { base, inc } = inferIntensity(ex, weeks, intraJumpPercent);
  if (isMaintenanceExercise(ex, settings)) {
    return roundToIncrement(ex.base10rm * base, ex.weightIncrement);
  }
  let mult = base;
  const effectiveWeek = progressWeek(week, weeks);
  if (effectiveWeek > 1) {
    mult = base + (effectiveWeek - 1) * inc;
    const jump = Math.max(0, intraJumpPercent / 100);
    if (mult > base + jump) mult = base + jump;
  }
  return roundToIncrement(ex.base10rm * mult, ex.weightIncrement);
}

export function targetReps(
  ex: MesoExercise,
  week: number,
  weeks: number,
  settings: Settings,
): number {
  const start = ex.repStart || 12;
  const end = ex.repEnd < start ? start : ex.repEnd;
  if (isDeloadWeek(weeks, week)) return Math.max(1, Math.floor(start / 2));
  const tw = trainingWeeks(weeks);
  if (isMaintenanceExercise(ex, settings) || tw <= 1 || end === start)
    return start;
  const t = (week - 1) / (tw - 1);
  return start + Math.ceil((end - start) * t);
}

export function targetRIR(
  ex: MesoExercise,
  week: number,
  weeks: number,
  settings: Settings,
): number {
  const range = ex.isCompound ? settings.compoundRir : settings.isolationRir;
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
  if (set?.reps) return set.reps;
  if (set?.targetReps) return set.targetReps;
  return perSetReps(fallbackFirst, setIndex, drop);
}

export function hydrateTargets(m: Mesocycle, settingsInput: Settings): void {
  const settings = normalizeSettings(settingsInput);
  m.weeks = Math.max(1, m.weeks || settings.mesocycleWeeks || 5);
  m.units = m.units || settings.units || "lb";
  m.goal = m.goal || settings.goal || "bulk";
  m.status = m.status || "active";
  m.currentWeek = clamp(m.currentWeek || 1, 1, m.weeks);
  m.deloadWeightCut = normalizeDeloadWeightCut(
    m.deloadWeightCut || settings.deloadWeightCut,
  );
  m.daysPerWeek = m.days.length;

  for (const [dayIdx, day] of m.days.entries()) {
    for (const ex of day.exercises) {
      ex.sets = Math.max(1, ex.sets || 2);
      ex.weightIncrement = ex.weightIncrement || 5;
      ex.repStart = ex.repStart || 12;
      ex.repEnd = Math.max(ex.repStart, ex.repEnd || ex.repStart + 3);
      const range = ex.isCompound
        ? settings.compoundRir
        : settings.isolationRir;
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
          tw = roundToIncrement(tw / 2, ex.weightIncrement);
        }
        const trir = targetRIR(ex, week.week, m.weeks, settings);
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
          wi > 0 ? targetReps(ex, wi, m.weeks, settings) : 0;
        const plannedCurFirst =
          wi > 0 ? targetReps(ex, wi + 1, m.weeks, settings) : 0;
        const prevWeek = wi > 0 ? ex.weeks[wi - 1] : undefined;
        const prevFirstReps = prevWeek
          ? effectiveSetReps(prevWeek, 0, repDrop, plannedPrevFirst)
          : 0;
        let firstSetTarget = 0;
        if (wi === 0) {
          firstSetTarget = targetReps(ex, 1, m.weeks, settings);
        } else if (deload) {
          const base = week1Reps || targetReps(ex, 1, m.weeks, settings);
          firstSetTarget = Math.max(1, Math.floor(base / 2));
        }

        for (const [si, set] of week.sets.entries()) {
          let setReps: number;
          if (wi === 0 || deload) {
            setReps = perSetReps(firstSetTarget, si, repDrop);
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
          const wasAutoReps = !set.reps || set.reps === set.targetReps;
          set.targetWeight = tw;
          set.targetReps = setReps;
          set.targetRir = trir;
          set.rir = trir;
          if (!set.weight && !set.reps) {
            set.weight = tw;
            set.reps = setReps;
          } else if (wasAutoReps) {
            set.reps = setReps;
          }
        }
        if (wi === 0) {
          week1Reps =
            week.sets.length > 0 && week.sets[0].reps > 0
              ? week.sets[0].reps
              : firstSetTarget;
        }
        if (week.feedback && !deload) {
          week.recommendedSets = calculateSets(
            ex.sets,
            mapBiofeedback(week.feedback),
          );
        }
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

function rirRangeFor(compound: boolean, settings: Settings) {
  return compound ? settings.compoundRir : settings.isolationRir;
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

  const m: Mesocycle = {
    id: uid("meso"),
    name,
    goal,
    units,
    weeks,
    daysPerWeek: draftDays.length,
    currentWeek: 1,
    currentDay: 0,
    createdAt: new Date().toISOString(),
    startedAt,
    status: "active",
    sourceTemplate: req.sourceTemplate,
    intraJumpPercent,
    interJumpPercent,
    deloadWeightCut,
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
        const range = rirRangeFor(compound, settings);
        return [
          {
            id: uid("mex"),
            exerciseId: def.id,
            name: def.name,
            muscle: def.muscle || dg.muscle,
            secondaryMuscles: def.secondaryMuscles,
            equipment: def.equipment,
            videoUrl: def.videoUrl,
            repStart:
              dg.repStart && dg.repStart > 0 ? dg.repStart : def.repStart,
            repEnd:
              dg.repEnd && dg.repEnd >= (dg.repStart || def.repStart)
                ? dg.repEnd
                : def.repEnd,
            base10rm:
              dg.base10rm && dg.base10rm > 0 ? dg.base10rm : def.base10rm,
            isCompound: def.isCompound,
            rirStart: range.start,
            rirEnd: range.end,
            intensityTechnique: dg.intensityTechnique || "",
            maintenance: !!dg.maintenance,
            sets: Math.max(1, dg.sets || 2),
            weightIncrement:
              dg.weightIncrement && dg.weightIncrement > 0
                ? dg.weightIncrement
                : def.weightIncrement || 5,
            weeks: [],
          } satisfies MesoExercise,
        ];
      }),
    })),
  };
  hydrateTargets(m, settings);
  return m;
}

function estimateRepsAtWeight(
  oldReps: number,
  oldWeight: number,
  newWeight: number,
): number {
  if (oldReps <= 0 || oldWeight <= 0 || newWeight <= 0) return oldReps;
  // Epley: 1RM = weight * (1 + reps / 30)
  const reps = (oldWeight / newWeight) * (oldReps + 30) - 30;
  return clamp(Math.round(reps), 1, oldReps);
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
      if (latestFeedback) {
        let newSets = calculateSets(
          prevEx.sets,
          mapBiofeedback(latestFeedback),
        );
        if (
          latestFeedback.pump + latestFeedback.soreness < 4 &&
          newSets <= prevEx.sets
        ) {
          newSets = prevEx.sets + 1;
        }
        ex.sets = clamp(newSets, 1, 8);
      }
      const progression = nextProgressionTargets(prevEx, jump);
      ex.base10rm = progression.base10rm;
      ex.repStart = progression.repStart;
      ex.repEnd = progression.repEnd;
    }
  }
  hydrateTargets(next, settings);
  return next;
}
