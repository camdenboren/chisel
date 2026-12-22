// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import type { DraftDay, Exercise, Template } from "@/util/types";
import { defaultDayNames } from "@/util/types";
import { uid } from "@/util/progression";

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
        exerciseName: g.exerciseName || def?.name,
        sets: g.sets || 2,
        repStart: g.repStart || def?.repStart || 12,
        repEnd: g.repEnd || def?.repEnd || 15,
        base10rm: g.base10rm || def?.base10rm || 0,
        weightIncrement: g.weightIncrement || def?.weightIncrement || 5,
        intensityTechnique: g.intensityTechnique || "",
        maintenance: g.maintenance || false,
      };
    }),
  }));
}
