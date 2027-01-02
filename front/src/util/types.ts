// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

export interface User {
  id: string;
  email: string;
  name: string;
}

export interface Exercise {
  id: string;
  name: string;
  muscle: string;
  secondaryMuscles?: string[];
  equipment: string;
  videoUrl?: string;
  notes?: string;
  repStart: number;
  repEnd: number;
  base10rm: number;
  weightIncrement: number;
  isCompound: boolean;
  assisted?: boolean;
  custom?: boolean;
}

export interface TemplateMuscleGroup {
  id?: string;
  muscle: string;
  secondary?: boolean;
  exerciseId?: string;
  exerciseName?: string;
  sets: number;
  repStart?: number;
  repEnd?: number;
  base10rm?: number;
  weightIncrement?: number;
  intensityTechnique?: string;
  maintenance?: boolean;
  assisted?: boolean;
  /** Fixed reps for the whole mesocycle; the load ramp carries progression. */
  disableRepProgression?: boolean;
}

export interface TemplateDay {
  id?: string;
  name: string;
  label?: string;
  muscleGroups: TemplateMuscleGroup[];
}

export interface Template {
  id: string;
  name: string;
  category: string;
  sex: string;
  daysPerWeek: number;
  weeks: number;
  description?: string;
  builtIn?: boolean;
  workouts: TemplateDay[];
}

export interface SetLog {
  weight: number;
  reps: number;
  done: boolean;
  rir?: number;
  targetWeight: number;
  targetReps: number;
  targetRir: number;
  isDropSet?: boolean;
  isMyoRep?: boolean;
  ignoreForProgression?: boolean;
}

export interface Biofeedback {
  joint: number;
  soreness: number;
  pump: number;
  /** Perceived effort 1-4. */
  effort: number;
}

export interface ExerciseWeek {
  week: number;
  sets: SetLog[];
  feedback?: Biofeedback;
  recommendedSets?: number;
  applyRecommendedSets?: boolean;
  notes?: string;
}

export interface MesoExercise {
  id: string;
  exerciseId: string;
  name: string;
  muscle: string;
  secondaryMuscles?: string[];
  equipment: string;
  videoUrl?: string;
  repStart: number;
  repEnd: number;
  base10rm: number;
  weightIncrement: number;
  isCompound: boolean;
  rirStart?: number;
  rirEnd?: number;
  intensityTechnique?: string;
  maintenance?: boolean;
  assisted?: boolean;
  sets: number;
  notes?: string;
  /**
   * Per-exercise override: keeps this exercise's reps fixed for the whole
   * mesocycle. The load then carries the progression, so the weekly ramp uses
   * the Settings `linearRampPercent` instead of the mesocycle's goal-derived
   * intra jump. There is no mesocycle-wide switch for it.
   */
  disableRepProgression?: boolean;
  intensityLabel?: string;
  intensityMultiplier?: number;
  weeks: ExerciseWeek[];
}

export interface MesoDay {
  id: string;
  name: string;
  label?: string;
  muscleGroups?: TemplateMuscleGroup[];
  exercises: MesoExercise[];
}

export interface Mesocycle {
  id: string;
  name: string;
  goal: string;
  units: string;
  weeks: number;
  daysPerWeek: number;
  currentWeek: number;
  currentDay: number;
  createdAt: string;
  startedAt: string;
  status: string;
  sourceTemplate?: string;
  intraJumpPercent: number;
  interJumpPercent: number;
  deloadWeightCut: string;
  /** When true, set counts stay fixed for the whole mesocycle. */
  disableSetProgression?: boolean;
  /**
   * Per-mesocycle RIR ranges, snapshotted from Settings (or the creation
   * request) when the mesocycle is created, so later Settings edits only
   * apply to new mesocycles.
   */
  compoundRir: RIRRange;
  isolationRir: RIRRange;
  /**
   * Whether the mesocycle's RIR ranges diverged from the Settings defaults
   * when they were assigned (creation or an explicit edit). A display hint
   * for the builder's custom RIR toggle.
   */
  customRir: boolean;
  /** Snapshot of Settings.maintenanceMuscles at mesocycle creation. */
  maintenanceMuscles: string[];
  /** Snapshot of Settings.addRepMaxJumpPercents at mesocycle creation. */
  addRepMaxJumpPercents: Record<string, number>;
  /**
   * Snapshot of Settings.linearRampPercent at mesocycle creation; exercises
   * with rep progression disabled ramp on it instead of the goal-derived
   * intra jump. Later Settings edits only apply to new mesocycles. Legacy
   * mesocycles without it follow the global setting.
   */
  linearRampPercent?: number;
  notes?: string;
  days: MesoDay[];
}

export interface RIRRange {
  start: number;
  end: number;
}

export interface Settings {
  units: string;
  goal: string;
  intraJumpPercents: Record<string, number>;
  interJumpPercents: Record<string, number>;
  maintenanceMuscles: string[];
  theme: string;
  displayName?: string;
  mesocycleWeeks: number;
  deloadWeightCut?: string;
  /** Default for new mesocycles: disable set progression. */
  disableSetProgression?: boolean;
  addRepMaxJumpPercents: Record<string, number>;
  /**
   * Linear intra-mesocycle weight ramp used by exercises with rep progression
   * disabled, in place of the goal-derived intra jump (default 12.5%).
   */
  linearRampPercent: number;
  compoundRir: RIRRange;
  isolationRir: RIRRange;
}

export interface State {
  schemaVersion: number;
  revision: number;
  customExercises: Exercise[];
  templates: Template[];
  mesocycles: Mesocycle[];
  settings: Settings;
}

export interface BootstrapData {
  user: User;
  state: State;
  library: Exercise[];
  templates: Template[];
  muscleGroups: string[];
}

export interface DraftMuscleGroup {
  id?: string;
  muscle: string;
  secondary?: boolean;
  exerciseId?: string;
  exerciseName?: string;
  sets: number;
  repStart?: number;
  repEnd?: number;
  base10rm?: number;
  weightIncrement?: number;
  intensityTechnique?: string;
  maintenance?: boolean;
  assisted?: boolean;
  /** Fixed reps for the whole mesocycle; the load ramp carries progression. */
  disableRepProgression?: boolean;
}

export interface DraftDay {
  id?: string;
  name: string;
  label?: string;
  muscleGroups: DraftMuscleGroup[];
}

export interface CreateMesocycleRequest {
  name: string;
  goal: string;
  units: string;
  weeks: number;
  startedAt?: string;
  sourceTemplate?: string;
  intraJumpPercent?: number;
  interJumpPercent?: number;
  deloadWeightCut?: string;
  disableSetProgression?: boolean;
  /** Optional per-mesocycle RIR overrides (nil follows the global settings). */
  compoundRir?: RIRRange;
  isolationRir?: RIRRange;
  notes?: string;
  days: DraftDay[];
}

export const DAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export const FOUR_DAY_NAMES = ["Monday", "Tuesday", "Thursday", "Friday"];

export function defaultDayNames(count: number): string[] {
  if (count === 4) return FOUR_DAY_NAMES;
  return Array.from(
    { length: count },
    (_, index) => DAY_NAMES[index % DAY_NAMES.length],
  );
}

export const MUSCLE_GROUPS = [
  "Chest",
  "Back",
  "Triceps",
  "Biceps",
  "Shoulders",
  "Quads",
  "Glutes",
  "Hamstrings",
  "Calves",
  "Traps",
  "Forearms",
  "Abs",
];

export const INTENSITY_TECHNIQUES = [
  "",
  "Myo-rep match",
  "Dropset",
  "Rest-pause",
];
