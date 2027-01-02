// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import type { DraftDay, Exercise, Mesocycle, Template } from "./types.ts";
import { defaultDayNames } from "./types.ts";
import { uid } from "./progression.ts";

export function templateToDraftDays(
  tpl: Template,
  library: Exercise[],
  customExercises: Exercise[],
): DraftDay[] {
  const all = [...customExercises, ...library];
  const names = defaultDayNames(tpl.workouts.length);
  return tpl.workouts.map((day, di) => ({
    id: day.id || uid("day"),
    name: day.name || names[di],
    label: day.label || "",
    muscleGroups: (day.muscleGroups || []).map((g) => {
      const def = all.find(
        (e) => e.id === g.exerciseId || e.name === g.exerciseName,
      );
      return {
        id: g.id || uid("mg"),
        muscle: g.muscle,
        secondary: g.secondary,
        exerciseId: g.exerciseId || def?.id,
        exerciseName: def?.name || g.exerciseName,
        sets: g.sets || 2,
        // Starting reps are intentionally not carried over: they are derived
        // from the exercise's intensity tier and the configured RIR target at
        // mesocycle creation.
        base10rm: g.base10rm || def?.base10rm || 0,
        weightIncrement: g.weightIncrement || def?.weightIncrement || 5,
        intensityTechnique: g.intensityTechnique || "",
        maintenance: g.maintenance || false,
        assisted: g.assisted || false,
        disableRepProgression: !!g.disableRepProgression,
      };
    }),
  }));
}

export function mesocycleToDraftDays(meso: Mesocycle): DraftDay[] {
  const names = defaultDayNames(meso.days.length);
  return meso.days.map((day, di) => ({
    id: day.id || uid("day"),
    name: day.name || names[di],
    label: day.label || "",
    muscleGroups: day.exercises.map((ex) => ({
      id: ex.id || uid("mg"),
      muscle: ex.muscle,
      exerciseId: ex.exerciseId,
      exerciseName: ex.name,
      sets: ex.sets,
      repStart: ex.repStart,
      repEnd: ex.repEnd,
      base10rm: ex.base10rm,
      weightIncrement: ex.weightIncrement,
      intensityTechnique: ex.intensityTechnique || "",
      maintenance: !!ex.maintenance,
      assisted: !!ex.assisted,
      disableRepProgression: !!ex.disableRepProgression,
    })),
  }));
}
