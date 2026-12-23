// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  calculateSets,
  estimateRepsAtWeight,
  hydrateTargets,
  inferIntensity,
  nextMesocycle,
  normalizeSettings,
  targetRIR,
  targetReps,
  targetWeight,
} from "../src/util/progression.ts";
import type { Mesocycle, MesoExercise, Settings } from "../src/util/types.ts";

const fixture = JSON.parse(
  readFileSync(
    new URL("../../back/testdata/progression-vectors.json", import.meta.url),
    "utf8",
  ),
);
type SetWant = {
  targetWeight: number;
  targetReps: number;
  targetRir: number;
  weight: number;
  reps: number;
};
type WeekWant = {
  week: number;
  recommendedSets: number;
  sets: SetWant[];
};
type ExerciseWant = {
  id: string;
  intensityLabel: string;
  intensityMultiplier: number;
  rirStart: number;
  rirEnd: number;
  weeks: WeekWant[];
};

function summarizeHydrate(m: Mesocycle): { exercises: ExerciseWant[] } {
  return {
    exercises: m.days.flatMap((day) =>
      day.exercises.map((ex) => ({
        id: ex.id,
        intensityLabel: ex.intensityLabel || "",
        intensityMultiplier: ex.intensityMultiplier || 0,
        rirStart: ex.rirStart || 0,
        rirEnd: ex.rirEnd || 0,
        weeks: ex.weeks.map((week) => ({
          week: week.week,
          recommendedSets: week.recommendedSets || 0,
          sets: week.sets.map((s) => ({
            targetWeight: s.targetWeight,
            targetReps: s.targetReps,
            targetRir: s.targetRir,
            weight: s.weight,
            reps: s.reps,
          })),
        })),
      })),
    ),
  };
}

function summarizeNext(m: Mesocycle) {
  return {
    exercises: m.days.flatMap((day) =>
      day.exercises.map((ex) => ({
        id: ex.id,
        base10rm: ex.base10rm,
        repStart: ex.repStart,
        repEnd: ex.repEnd,
        sets: ex.sets,
        intensityLabel: ex.intensityLabel || "",
        intensityMultiplier: ex.intensityMultiplier || 0,
      })),
    ),
  };
}

test("calculateSets golden vectors", () => {
  for (const tc of fixture.calculateSets as {
    sets: number;
    feedback: [number, number, number, number];
    want: number;
  }[]) {
    assert.equal(calculateSets(tc.sets, tc.feedback), tc.want);
  }
});

test("estimateRepsAtWeight golden vectors", () => {
  for (const tc of fixture.estimateRepsAtWeight as {
    oldReps: number;
    oldWeight: number;
    newWeight: number;
    want: number;
  }[]) {
    assert.equal(
      estimateRepsAtWeight(tc.oldReps, tc.oldWeight, tc.newWeight),
      tc.want,
    );
  }
});

test("target golden vectors", () => {
  for (const tc of fixture.targets as {
    name: string;
    exercise: MesoExercise;
    settings: Settings;
    weeks: number;
    intraJumpPercent: number;
    want: {
      label: string;
      baseMultiplier: number;
      weeklyIncrement: number;
      weights: number[];
      reps: number[];
      rirs: number[];
    };
  }[]) {
    const settings = normalizeSettings(tc.settings);
    const intensity = inferIntensity(
      tc.exercise,
      tc.weeks,
      tc.intraJumpPercent,
    );
    assert.equal(intensity.label, tc.want.label, tc.name);
    assert.ok(
      Math.abs(intensity.base - tc.want.baseMultiplier) < 1e-9,
      tc.name,
    );
    assert.ok(
      Math.abs(intensity.inc - tc.want.weeklyIncrement) < 1e-9,
      tc.name,
    );
    const weights: number[] = [];
    const reps: number[] = [];
    const rirs: number[] = [];
    for (let week = 1; week <= tc.weeks; week++) {
      weights.push(
        targetWeight(
          tc.exercise,
          week,
          tc.weeks,
          settings,
          tc.intraJumpPercent,
        ),
      );
      reps.push(
        targetReps(tc.exercise, week, tc.weeks, settings, tc.intraJumpPercent),
      );
      rirs.push(targetRIR(tc.exercise, week, tc.weeks, settings));
    }
    assert.deepEqual(weights, tc.want.weights, tc.name);
    assert.deepEqual(reps, tc.want.reps, tc.name);
    assert.deepEqual(rirs, tc.want.rirs, tc.name);
  }
});

test("hydrateTargets golden vectors", () => {
  const m = structuredClone(fixture.hydrate.mesocycle) as Mesocycle;
  hydrateTargets(m, normalizeSettings(fixture.hydrate.settings as Settings));
  assert.deepEqual(summarizeHydrate(m), fixture.hydrate.want);
});

test("nextMesocycle golden vectors", () => {
  const m = structuredClone(fixture.next.mesocycle) as Mesocycle;
  const settings = normalizeSettings(fixture.next.settings as Settings);
  hydrateTargets(m, settings);
  assert.deepEqual(
    summarizeNext(nextMesocycle(m, settings)),
    fixture.next.want,
  );
});
