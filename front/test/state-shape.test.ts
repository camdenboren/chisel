// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { State } from "../src/util/types.ts";

const fixture = JSON.parse(
  readFileSync(
    new URL("../../back/testdata/state-shape.json", import.meta.url),
    "utf8",
  ),
);

const sample = {
  schemaVersion: 1,
  revision: 2,
  customExercises: [
    {
      id: "cex_1",
      name: "Cable Pullover",
      muscle: "Back",
      secondaryMuscles: ["Chest"],
      equipment: "Cable",
      videoUrl: "https://example.com/video",
      notes: "Keep elbows fixed",
      repStart: 10,
      repEnd: 15,
      base10rm: 80,
      weightIncrement: 5,
      isCompound: false,
      assisted: false,
      custom: true,
    },
  ],
  templates: [
    {
      id: "tpl_1",
      name: "Saved Template",
      category: "Custom",
      sex: "All",
      daysPerWeek: 1,
      weeks: 5,
      description: "A saved template",
      builtIn: false,
      workouts: [
        {
          id: "day_1",
          name: "Monday",
          label: "Upper",
          muscleGroups: [
            {
              id: "mg_1",
              muscle: "Chest",
              secondary: false,
              exerciseId: "flat-barbell-bench-press",
              exerciseName: "Flat Barbell Bench Press",
              sets: 2,
              repStart: 6,
              repEnd: 9,
              base10rm: 185,
              weightIncrement: 5,
              intensityTechnique: "Dropset",
              maintenance: false,
              assisted: false,
              disableRepProgression: false,
            },
          ],
        },
      ],
    },
  ],
  mesocycles: [
    {
      id: "meso_1",
      name: "Block 1",
      goal: "bulk",
      units: "lb",
      weeks: 5,
      daysPerWeek: 1,
      currentWeek: 1,
      currentDay: 0,
      createdAt: "2026-01-01T00:00:00Z",
      startedAt: "2026-01-01T00:00:00Z",
      status: "active",
      sourceTemplate: "Upper / Lower 4-Day",
      intraJumpPercent: 7.5,
      interJumpPercent: 5,
      deloadWeightCut: "none",
      disableSetProgression: false,
      compoundRir: { start: 4, end: 1 },
      isolationRir: { start: 2, end: 0 },
      customRir: true,
      maintenanceMuscles: [],
      addRepMaxJumpPercents: { heavy: 5, moderate: 5, light: 5 },
      linearRampPercent: 12.5,
      notes: "Block notes",
      days: [
        {
          id: "day_1",
          name: "Monday",
          label: "Upper",
          muscleGroups: [
            {
              id: "mg_1",
              muscle: "Chest",
              secondary: false,
              exerciseId: "flat-barbell-bench-press",
              exerciseName: "Flat Barbell Bench Press",
              sets: 2,
              repStart: 6,
              repEnd: 9,
              base10rm: 185,
              weightIncrement: 5,
              intensityTechnique: "Rest-pause",
              maintenance: false,
              assisted: false,
              disableRepProgression: false,
            },
          ],
          exercises: [
            {
              id: "mex_1",
              exerciseId: "flat-barbell-bench-press",
              name: "Flat Barbell Bench Press",
              muscle: "Chest",
              secondaryMuscles: ["Triceps", "Shoulders"],
              equipment: "Barbell",
              videoUrl: "https://example.com/bench",
              repStart: 6,
              repEnd: 9,
              base10rm: 185,
              weightIncrement: 5,
              isCompound: true,
              rirStart: 3,
              rirEnd: 0,
              intensityTechnique: "Dropset",
              maintenance: false,
              assisted: false,
              sets: 2,
              notes: "Exercise notes",
              disableRepProgression: false,
              intensityLabel: "Heavy",
              intensityMultiplier: 0.95,
              weeks: [
                {
                  week: 1,
                  sets: [
                    {
                      weight: 175,
                      reps: 6,
                      done: true,
                      rir: 3,
                      targetWeight: 175,
                      targetReps: 6,
                      targetRir: 3,
                      isDropSet: false,
                      isMyoRep: false,
                      ignoreForProgression: false,
                    },
                  ],
                  feedback: {
                    joint: 1,
                    soreness: 2,
                    pump: 3,
                    effort: 2,
                  },
                  recommendedSets: 3,
                  applyRecommendedSets: true,
                  notes: "Week notes",
                },
              ],
            },
          ],
        },
      ],
    },
  ],
  settings: {
    units: "lb",
    goal: "bulk",
    intraJumpPercents: { bulk: 7.5, cut: 5, maintenance: 0 },
    interJumpPercents: { bulk: 5, cut: 2.5, maintenance: 0 },
    maintenanceMuscles: ["Biceps"],
    theme: "dark",
    displayName: "Test User",
    mesocycleWeeks: 5,
    deloadWeightCut: "none",
    disableSetProgression: false,
    linearRampPercent: 12.5,
    addRepMaxJumpPercents: { heavy: 5, moderate: 5, light: 5 },
    compoundRir: { start: 3, end: 0 },
    isolationRir: { start: 3, end: 0 },
  },
} satisfies State;

function compareKeys(a: unknown, b: unknown, path: string) {
  if (Array.isArray(a) || Array.isArray(b)) {
    assert.ok(Array.isArray(a) && Array.isArray(b), `${path}: array mismatch`);
    assert.equal(a.length, b.length, `${path}: array length mismatch`);
    a.forEach((item, i) => compareKeys(item, b[i], `${path}[${i}]`));
    return;
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ak = Object.keys(a as Record<string, unknown>).toSorted();
    const bk = Object.keys(b as Record<string, unknown>).toSorted();
    assert.deepEqual(ak, bk, `${path}: key mismatch`);
    for (const key of ak) {
      compareKeys(
        (a as Record<string, unknown>)[key],
        (b as Record<string, unknown>)[key],
        `${path}.${key}`,
      );
    }
  }
}

test("TypeScript State shape matches shared Go/TS fixture keys", () => {
  compareKeys(sample, fixture, "state");
});
