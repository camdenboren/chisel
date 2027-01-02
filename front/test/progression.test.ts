// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  DEFAULT_LINEAR_RAMP_PERCENT,
  calculateSets,
  createMesocycleFromDraft,
  defaultRepRangeForRIR,
  estimateRepsAtWeight,
  exerciseRampPercent,
  hydrateTargets,
  inferIntensity,
  mesoSettings,
  normalizeLinearRampPercent,
  nextMesocycle,
  normalizeSettings,
  resetDayWeek,
  resetExerciseWeek,
  resetMesocycle,
  targetRIR,
  targetReps,
  targetWeight,
  updateMesocycleFromDraft,
} from "../src/util/progression.ts";
import { mesocycleToDraftDays } from "../src/util/templates.ts";
import type {
  CreateMesocycleRequest,
  Exercise,
  Mesocycle,
  MesoExercise,
  RIRRange,
  Settings,
  State,
} from "../src/util/types.ts";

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
    // Exercises with rep progression disabled ramp on the Settings linear
    // percent, so the expected increment follows that ramp too.
    const intensity = inferIntensity(
      tc.exercise,
      tc.weeks,
      exerciseRampPercent(tc.exercise, settings, tc.intraJumpPercent),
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

test("incomplete biofeedback never recommends or applies set changes", () => {
  const m = structuredClone(fixture.hydrate.mesocycle) as Mesocycle;
  const settings = normalizeSettings(fixture.hydrate.settings as Settings);
  for (const day of m.days) {
    for (const ex of day.exercises) {
      for (const week of ex.weeks) delete week.feedback;
    }
  }
  m.days[0].exercises[0].weeks[0].feedback = {
    joint: 0,
    soreness: 0,
    pump: 1,
    effort: 1,
  };
  hydrateTargets(m, settings);
  assert.equal(m.days[0].exercises[0].weeks[0].recommendedSets, 0);

  const nextMeso = structuredClone(fixture.next.mesocycle) as Mesocycle;
  const nextSettings = normalizeSettings(fixture.next.settings as Settings);
  hydrateTargets(nextMeso, nextSettings);
  const partialEx = nextMeso.days[0].exercises[0];
  const partialWeek = Math.max(0, partialEx.weeks.length - 2);
  partialEx.weeks[partialWeek].feedback = {
    joint: 0,
    soreness: 4,
    pump: 1,
    effort: 1,
  };
  const next = nextMesocycle(nextMeso, nextSettings);
  assert.equal(next.days[0].exercises[0].sets, partialEx.sets);
});

test("disableSetProgression keeps set counts fixed while weight/reps progress", () => {
  const settings = normalizeSettings(fixture.hydrate.settings as Settings);

  const enabled = structuredClone(fixture.hydrate.mesocycle) as Mesocycle;
  hydrateTargets(enabled, settings);
  const disabled = structuredClone(fixture.hydrate.mesocycle) as Mesocycle;
  disabled.disableSetProgression = true;
  hydrateTargets(disabled, settings);

  assert.ok(
    enabled.days.some((day) =>
      day.exercises.some((ex) =>
        ex.weeks.some((week) => (week.recommendedSets || 0) > 0),
      ),
    ),
    "baseline mesocycle should recommend set changes",
  );
  for (let di = 0; di < disabled.days.length; di++) {
    for (let ei = 0; ei < disabled.days[di].exercises.length; ei++) {
      const baseEx = enabled.days[di].exercises[ei];
      const fixedEx = disabled.days[di].exercises[ei];
      for (const week of fixedEx.weeks) {
        assert.equal(week.recommendedSets || 0, 0);
      }
      // Weight and rep progression still apply, identical to the baseline.
      assert.deepEqual(
        fixedEx.weeks.map((week) => week.sets.map((s) => s.targetWeight)),
        baseEx.weeks.map((week) => week.sets.map((s) => s.targetWeight)),
      );
      assert.deepEqual(
        fixedEx.weeks.map((week) => week.sets.map((s) => s.targetReps)),
        baseEx.weeks.map((week) => week.sets.map((s) => s.targetReps)),
      );
    }
  }

  // The next mesocycle keeps the flag and does not change set counts.
  const next = nextMesocycle(disabled, settings);
  assert.equal(next.disableSetProgression, true);
  for (let di = 0; di < disabled.days.length; di++) {
    for (let ei = 0; ei < disabled.days[di].exercises.length; ei++) {
      assert.equal(
        next.days[di].exercises[ei].sets,
        disabled.days[di].exercises[ei].sets,
      );
    }
  }

  // Creation honors the request flag and falls back to the settings default.
  const state: State = {
    schemaVersion: 1,
    revision: 0,
    customExercises: [],
    templates: [],
    mesocycles: [],
    settings,
  };
  const created = createMesocycleFromDraft(
    {
      name: "Fixed sets",
      goal: "bulk",
      units: "lb",
      weeks: 5,
      disableSetProgression: true,
      days: [
        {
          name: "Monday",
          muscleGroups: [
            {
              muscle: "Chest",
              exerciseId: "flat-barbell-bench-press",
              exerciseName: "Medium Grip Bench Press",
              sets: 2,
            },
          ],
        },
      ],
    },
    state,
    [],
  );
  assert.equal(created.disableSetProgression, true);
  const off = createMesocycleFromDraft(
    {
      name: "Normal",
      goal: "bulk",
      units: "lb",
      weeks: 5,
      disableSetProgression: false,
      days: [
        {
          name: "Monday",
          muscleGroups: [
            {
              muscle: "Chest",
              exerciseId: "flat-barbell-bench-press",
              exerciseName: "Medium Grip Bench Press",
              sets: 2,
            },
          ],
        },
      ],
    },
    state,
    [],
  );
  assert.equal(off.disableSetProgression, false);
});

test("assisted exercises count the weight down", () => {
  const settings = normalizeSettings({});
  const state: State = {
    schemaVersion: 1,
    revision: 0,
    customExercises: [],
    templates: [],
    mesocycles: [],
    settings,
  };
  const library: Exercise[] = [
    {
      id: "assisted-normal-grip-pullup",
      name: "Assisted Normal Grip Pullup",
      muscle: "Back",
      equipment: "Machine",
      repStart: 6,
      repEnd: 9,
      base10rm: 120,
      weightIncrement: 5,
      isCompound: true,
      assisted: true,
    },
    {
      id: "preacher-curl",
      name: "Machine Preacher Curl",
      muscle: "Biceps",
      equipment: "Machine",
      repStart: 12,
      repEnd: 15,
      base10rm: 50,
      weightIncrement: 5,
      isCompound: false,
    },
  ];
  const m = createMesocycleFromDraft(
    {
      name: "Assisted",
      goal: "bulk",
      units: "lb",
      weeks: 5,
      deloadWeightCut: "full",
      days: [
        {
          name: "Monday",
          muscleGroups: [
            {
              muscle: "Back",
              exerciseId: "assisted-normal-grip-pullup",
              exerciseName: "Assisted Normal Grip Pullup",
              sets: 2,
              base10rm: 90,
              weightIncrement: 2.5,
            },
            {
              muscle: "Biceps",
              exerciseId: "preacher-curl",
              exerciseName: "Machine Preacher Curl",
              sets: 2,
              base10rm: 90,
              weightIncrement: 10,
              assisted: true,
            },
          ],
        },
      ],
    },
    state,
    library,
  );
  const ex = m.days[0].exercises[0];
  assert.ok(ex.assisted);
  assert.deepEqual(
    ex.weeks.map((week) => week.sets[0].targetWeight),
    [90, 87.5, 85, 82.5, 180],
  );
  // Starting reps are derived from the configured RIR target (default 3→0:
  // heavy 7-10, moderate 13-16), not copied from the exercise definitions.
  assert.deepEqual(
    ex.weeks.map((week) => week.sets[0].targetReps),
    [7, 8, 9, 10, 3],
  );

  m.interJumpPercent = 5;
  const next = nextMesocycle(m, settings);
  const pullup = next.days[0].exercises[0];
  assert.equal(pullup.base10rm, 85);
  assert.equal(pullup.repStart, 7);
  assert.equal(pullup.repEnd, 10);
  const curl = next.days[0].exercises[1];
  assert.equal(curl.base10rm, 90);
  assert.equal(curl.repStart, 14);
  assert.equal(curl.repEnd, 17);
});

test("default rep ranges derive from the configured RIR target", () => {
  // The anchors keep reps + RIR constant: with the default 3→0 target heavy
  // runs 7→10 reps, moderate 13→16, and light 24→27; a 4→1 ramp shifts
  // each range down by one rep (6→9, 12→15, 23→26).
  const cases: Array<[string, RIRRange, number, number]> = [
    ["Heavy", { start: 3, end: 0 }, 7, 10],
    ["Moderate", { start: 3, end: 0 }, 13, 16],
    ["Light", { start: 3, end: 0 }, 24, 27],
    ["Heavy", { start: 4, end: 1 }, 6, 9],
    ["Moderate", { start: 4, end: 1 }, 12, 15],
    ["Light", { start: 4, end: 1 }, 23, 26],
    // Aggressive targets raise starting reps, but heavy ranges stay inside
    // the Heavy inference band (repStart < 10).
    ["Heavy", { start: 0, end: 0 }, 9, 10],
    ["Heavy", { start: -1, end: -1 }, 9, 11],
    ["Moderate", { start: -1, end: -1 }, 17, 17],
  ];
  for (const [label, rir, wantStart, wantEnd] of cases) {
    const { start, end } = defaultRepRangeForRIR(label, rir);
    assert.equal(start, wantStart, `${label} ${rir.start}→${rir.end} start`);
    assert.equal(end, wantEnd, `${label} ${rir.start}→${rir.end} end`);
  }

  // Mesocycle creation derives starting reps from the RIR config; explicit
  // draft reps still win.
  const settings = normalizeSettings({});
  const state: State = {
    schemaVersion: 1,
    revision: 0,
    customExercises: [],
    templates: [],
    mesocycles: [],
    settings,
  };
  const library: Exercise[] = [
    {
      id: "flat-barbell-bench-press",
      name: "Flat Barbell Bench Press",
      muscle: "Chest",
      equipment: "Barbell",
      repStart: 7,
      repEnd: 10,
      base10rm: 185,
      weightIncrement: 2.5,
      isCompound: true,
    },
  ];
  const req: CreateMesocycleRequest = {
    name: "Derived",
    goal: "bulk",
    units: "lb",
    weeks: 5,
    deloadWeightCut: "none",
    days: [
      {
        name: "Monday",
        muscleGroups: [
          {
            muscle: "Chest",
            exerciseId: "flat-barbell-bench-press",
            exerciseName: "Flat Barbell Bench Press",
            sets: 2,
            base10rm: 185,
            weightIncrement: 2.5,
          },
        ],
      },
    ],
  };
  const m = createMesocycleFromDraft(req, state, library);
  assert.equal(m.days[0].exercises[0].repStart, 7);
  assert.equal(m.days[0].exercises[0].repEnd, 10);

  settings.compoundRir = { start: 4, end: 1 };
  settings.isolationRir = { start: 4, end: 1 };
  const m41 = createMesocycleFromDraft(req, state, library);
  assert.equal(m41.days[0].exercises[0].repStart, 6);
  assert.equal(m41.days[0].exercises[0].repEnd, 9);

  req.days[0].muscleGroups[0].repStart = 8;
  req.days[0].muscleGroups[0].repEnd = 11;
  const mExplicit = createMesocycleFromDraft(req, state, library);
  assert.equal(mExplicit.days[0].exercises[0].repStart, 8);
  assert.equal(mExplicit.days[0].exercises[0].repEnd, 11);

  // Explicit start without a usable end falls back to the derived end; a
  // start above the derived band extends three reps past the start.
  settings.compoundRir = { start: 3, end: 0 };
  settings.isolationRir = { start: 3, end: 0 };
  req.days[0].muscleGroups[0].repStart = 8;
  req.days[0].muscleGroups[0].repEnd = undefined;
  const mStartOnly = createMesocycleFromDraft(req, state, library);
  assert.equal(mStartOnly.days[0].exercises[0].repStart, 8);
  assert.equal(mStartOnly.days[0].exercises[0].repEnd, 10);
  req.days[0].muscleGroups[0].repStart = 12;
  const mHighStart = createMesocycleFromDraft(req, state, library);
  assert.equal(mHighStart.days[0].exercises[0].repStart, 12);
  assert.equal(mHighStart.days[0].exercises[0].repEnd, 15);

  // An orphan end below the derived start is replaced by the derived end;
  // a valid orphan end is kept.
  req.days[0].muscleGroups[0].repStart = undefined;
  req.days[0].muscleGroups[0].repEnd = 5;
  const mOrphanLow = createMesocycleFromDraft(req, state, library);
  assert.equal(mOrphanLow.days[0].exercises[0].repStart, 7);
  assert.equal(mOrphanLow.days[0].exercises[0].repEnd, 10);
  req.days[0].muscleGroups[0].repEnd = 12;
  const mOrphanHigh = createMesocycleFromDraft(req, state, library);
  assert.equal(mOrphanHigh.days[0].exercises[0].repStart, 7);
  assert.equal(mOrphanHigh.days[0].exercises[0].repEnd, 12);
});

test("mesocycle RIR ranges are snapshotted at creation and kept when omitted", () => {
  const settings = normalizeSettings({});
  const state: State = {
    schemaVersion: 1,
    revision: 0,
    customExercises: [],
    templates: [],
    mesocycles: [],
    settings,
  };
  const library: Exercise[] = [
    {
      id: "flat-barbell-bench-press",
      name: "Flat Barbell Bench Press",
      muscle: "Chest",
      equipment: "Barbell",
      repStart: 7,
      repEnd: 10,
      base10rm: 185,
      weightIncrement: 2.5,
      isCompound: true,
    },
    {
      id: "barbell-curl",
      name: "Barbell Curl Normal Grip",
      muscle: "Biceps",
      equipment: "Barbell",
      repStart: 13,
      repEnd: 16,
      base10rm: 70,
      weightIncrement: 2.5,
      isCompound: false,
    },
  ];
  const muscleGroups = [
    {
      muscle: "Chest",
      exerciseId: "flat-barbell-bench-press",
      exerciseName: "Flat Barbell Bench Press",
      sets: 2,
    },
    {
      muscle: "Biceps",
      exerciseId: "barbell-curl",
      exerciseName: "Barbell Curl Normal Grip",
      sets: 2,
    },
  ];
  const req: CreateMesocycleRequest = {
    name: "Override",
    goal: "bulk",
    units: "lb",
    weeks: 5,
    deloadWeightCut: "none",
    days: [{ name: "Monday", muscleGroups }],
  };

  // Without overrides the new mesocycle snapshots the global 3→0 settings.
  const plain = createMesocycleFromDraft(req, state, library);
  assert.deepEqual(plain.compoundRir, { start: 3, end: 0 });
  assert.deepEqual(plain.isolationRir, { start: 3, end: 0 });
  assert.equal(plain.days[0].exercises[0].rirStart, 3);
  assert.equal(plain.days[0].exercises[0].rirEnd, 0);
  assert.equal(plain.customRir, false);

  // Overrides drive the derived rep ranges and weekly targets instead:
  // the Heavy bench runs 9-11 at 1→-1 RIR and the Moderate curl 12-14 at
  // 4→2 RIR.
  const overridden = createMesocycleFromDraft(
    {
      ...req,
      compoundRir: { start: 1, end: -1 },
      isolationRir: { start: 4, end: 2 },
    },
    state,
    library,
  );
  assert.deepEqual(overridden.compoundRir, {
    start: 1,
    end: -1,
  });
  assert.deepEqual(overridden.isolationRir, {
    start: 4,
    end: 2,
  });
  assert.equal(overridden.customRir, true);
  const bench = overridden.days[0].exercises[0];
  const curl = overridden.days[0].exercises[1];
  assert.equal(bench.rirStart, 1);
  assert.equal(bench.rirEnd, -1);
  assert.equal(bench.repStart, 9);
  assert.equal(bench.repEnd, 11);
  assert.equal(curl.rirStart, 4);
  assert.equal(curl.rirEnd, 2);
  assert.equal(curl.repStart, 12);
  assert.equal(curl.repEnd, 14);

  // Hydrated weekly targets follow the overrides: 1→-1 across the four
  // training weeks, resetting to the start on the deload week.
  [1, 1, 0, -1].forEach((expected, i) => {
    assert.equal(
      bench.weeks[i].sets[0].targetRir,
      expected,
      `bench week ${i + 1}`,
    );
  });
  assert.equal(bench.weeks[4].sets[0].targetRir, 1);

  // The next mesocycle carries the overrides over.
  const next = nextMesocycle(overridden, settings);
  assert.deepEqual(next.compoundRir, { start: 1, end: -1 });
  assert.deepEqual(next.isolationRir, { start: 4, end: 2 });
  assert.equal(next.customRir, true);

  // Updating without overrides keeps the mesocycle's own snapshotted
  // ranges, since Settings edits must not retarget an existing mesocycle.
  const updated = updateMesocycleFromDraft(
    overridden,
    { ...req, days: mesocycleToDraftDays(overridden) },
    state,
    library,
  );
  assert.deepEqual(updated.compoundRir, {
    start: 1,
    end: -1,
  });
  assert.deepEqual(updated.isolationRir, {
    start: 4,
    end: 2,
  });
  assert.equal(updated.days[0].exercises[0].rirStart, 1);
  assert.equal(updated.customRir, true);
});

test("customRir flag tracks divergence on explicit range updates", () => {
  const settings = normalizeSettings({});
  const state: State = {
    schemaVersion: 1,
    revision: 0,
    customExercises: [],
    templates: [],
    mesocycles: [],
    settings,
  };
  const library: Exercise[] = [
    {
      id: "flat-barbell-bench-press",
      name: "Flat Barbell Bench Press",
      muscle: "Chest",
      equipment: "Barbell",
      repStart: 7,
      repEnd: 10,
      base10rm: 185,
      weightIncrement: 2.5,
      isCompound: true,
    },
  ];
  const req: CreateMesocycleRequest = {
    name: "Flagged",
    goal: "bulk",
    units: "lb",
    weeks: 5,
    deloadWeightCut: "none",
    days: [
      {
        name: "Monday",
        muscleGroups: [
          {
            muscle: "Chest",
            exerciseId: "flat-barbell-bench-press",
            exerciseName: "Flat Barbell Bench Press",
            sets: 2,
          },
        ],
      },
    ],
  };

  // A mesocycle created with the defaults is not custom.
  const plain = createMesocycleFromDraft(req, state, library);
  assert.equal(plain.customRir, false);

  // An explicit diverging assignment makes it custom...
  const custom = updateMesocycleFromDraft(
    plain,
    {
      ...req,
      days: mesocycleToDraftDays(plain),
      compoundRir: { start: 4, end: 1 },
      isolationRir: { start: 4, end: 1 },
    },
    state,
    library,
  );
  assert.equal(custom.customRir, true);
  assert.deepEqual(custom.compoundRir, {
    start: 4,
    end: 1,
  });

  // ...while an explicit assignment matching the defaults is not.
  const standard = updateMesocycleFromDraft(
    custom,
    {
      ...req,
      days: mesocycleToDraftDays(custom),
      compoundRir: { start: 3, end: 0 },
      isolationRir: { start: 3, end: 0 },
    },
    state,
    library,
  );
  assert.equal(standard.customRir, false);
  assert.deepEqual(standard.compoundRir, {
    start: 3,
    end: 0,
  });

  // Omitting the ranges keeps both the frozen range and the flag.
  const kept = updateMesocycleFromDraft(
    custom,
    { ...req, days: mesocycleToDraftDays(custom) },
    state,
    library,
  );
  assert.equal(kept.customRir, true);
  assert.deepEqual(kept.compoundRir, {
    start: 4,
    end: 1,
  });
});

test("settings edits do not retroactively change an existing mesocycle", () => {
  const settings = normalizeSettings({});
  const state: State = {
    schemaVersion: 1,
    revision: 0,
    customExercises: [],
    templates: [],
    mesocycles: [],
    settings,
  };
  const library: Exercise[] = [
    {
      id: "flat-barbell-bench-press",
      name: "Flat Barbell Bench Press",
      muscle: "Chest",
      equipment: "Barbell",
      repStart: 7,
      repEnd: 10,
      base10rm: 185,
      weightIncrement: 2.5,
      isCompound: true,
    },
    {
      id: "barbell-curl",
      name: "Barbell Curl Normal Grip",
      muscle: "Biceps",
      equipment: "Barbell",
      repStart: 13,
      repEnd: 16,
      base10rm: 70,
      weightIncrement: 2.5,
      isCompound: false,
    },
  ];
  const m = createMesocycleFromDraft(
    {
      name: "Frozen",
      goal: "bulk",
      units: "lb",
      weeks: 5,
      deloadWeightCut: "none",
      days: [
        {
          name: "Monday",
          muscleGroups: [
            {
              muscle: "Chest",
              exerciseId: "flat-barbell-bench-press",
              exerciseName: "Flat Barbell Bench Press",
              sets: 2,
            },
            {
              muscle: "Biceps",
              exerciseId: "barbell-curl",
              exerciseName: "Barbell Curl Normal Grip",
              sets: 2,
            },
          ],
        },
      ],
    },
    state,
    library,
  );
  // Capture the frozen targets before mutating settings. hydrateTargets
  // mutates the exercises in place, so copy the values out instead of
  // keeping references.
  const benchEx = m.days[0].exercises[0];
  const curlEx = m.days[0].exercises[1];
  const benchWeightsBefore = benchEx.weeks.map((w) => w.sets[0].targetWeight);
  const benchRepsBefore = benchEx.weeks.map((w) => w.sets[0].targetReps);
  const benchRirStartBefore = benchEx.rirStart;
  const benchRirEndBefore = benchEx.rirEnd;
  const benchLabelBefore = benchEx.intensityLabel;
  const curlRepsBefore = curlEx.weeks.map((w) => w.sets[0].targetReps);

  // Change every settings-derived default and re-hydrate.
  settings.compoundRir = { start: 4, end: 1 };
  settings.isolationRir = { start: 4, end: 1 };
  settings.maintenanceMuscles = ["Chest", "Biceps"];
  settings.addRepMaxJumpPercents = { heavy: 0.5, moderate: 0.5, light: 0.5 };
  hydrateTargets(m, settings);

  assert.deepEqual(m.compoundRir, { start: 3, end: 0 });
  // The custom flag was frozen at creation (ranges matched the defaults)
  // and is not re-evaluated against the changed settings.
  assert.equal(m.customRir, false);
  const bench = m.days[0].exercises[0];
  const curl = m.days[0].exercises[1];
  assert.equal(bench.rirStart, benchRirStartBefore);
  assert.equal(bench.rirEnd, benchRirEndBefore);
  assert.equal(
    bench.intensityLabel,
    benchLabelBefore,
    "maintenance muscles must not apply retroactively",
  );
  bench.weeks.forEach((week, wi) => {
    assert.equal(
      week.sets[0].targetWeight,
      benchWeightsBefore[wi],
      `bench week ${wi + 1} weight`,
    );
    assert.equal(
      week.sets[0].targetReps,
      benchRepsBefore[wi],
      `bench week ${wi + 1} reps`,
    );
  });
  assert.notEqual(curl.intensityLabel, "Maintenance");
  curl.weeks.forEach((week, wi) => {
    assert.equal(
      week.sets[0].targetReps,
      curlRepsBefore[wi],
      `curl week ${wi + 1} reps`,
    );
  });
});

test("reset helpers clear set logs, feedback, and mesocycle progress", () => {
  const m = structuredClone(fixture.hydrate.mesocycle) as Mesocycle;
  const settings = normalizeSettings(fixture.hydrate.settings as Settings);
  hydrateTargets(m, settings);
  m.days.forEach((day) => {
    day.exercises.forEach((ex) => {
      ex.weeks.forEach((week) => {
        week.feedback = { joint: 4, soreness: 4, pump: 4, effort: 4 };
        week.recommendedSets = 1;
        for (const set of week.sets) {
          set.done = true;
          set.weight = (set.targetWeight || 0) + 50;
          set.reps = (set.targetReps || 0) + 4;
          set.ignoreForProgression = true;
        }
      });
    });
  });

  const day = m.days[0];
  const ex = day.exercises[0];
  const other = day.exercises[1];
  const week1 = ex.weeks[0];
  const week2 = ex.weeks[1];
  const beforeWeek2Weight = week2.sets[0].weight;

  resetExerciseWeek(ex, 0);
  assert.equal(ex.weeks[0].feedback, undefined);
  assert.equal(ex.weeks[0].recommendedSets, 0);
  for (const set of week1.sets) {
    assert.equal(set.done, false);
    assert.equal(set.weight, set.targetWeight);
    assert.equal(set.reps, set.targetReps);
    assert.equal(set.ignoreForProgression, false);
  }
  assert.notEqual(week2.feedback, undefined);
  assert.equal(week2.sets[0].weight, beforeWeek2Weight);

  resetDayWeek(day, 1);
  for (const item of day.exercises) {
    assert.equal(item.weeks[1].feedback, undefined);
    assert.equal(item.weeks[1].recommendedSets, 0);
  }
  if (other) assert.notEqual(other.weeks[0].feedback, undefined);

  m.currentWeek = 3;
  m.currentDay = 1;
  m.status = "completed";
  resetMesocycle(m);
  assert.equal(m.currentWeek, 1);
  assert.equal(m.currentDay, 0);
  assert.equal(m.status, "active");
  for (const d of m.days) {
    for (const item of d.exercises) {
      for (const week of item.weeks) {
        assert.equal(week.feedback, undefined);
        assert.equal(week.recommendedSets, 0);
        for (const set of week.sets) {
          assert.equal(set.done, false);
          assert.equal(set.weight, set.targetWeight);
          assert.equal(set.reps, set.targetReps);
          assert.equal(set.ignoreForProgression, false);
        }
      }
    }
  }
});

test("builder drafts update existing mesocycles while preserving logs and feedback", () => {
  const m = structuredClone(fixture.hydrate.mesocycle) as Mesocycle;
  const settings = normalizeSettings(fixture.hydrate.settings as Settings);
  hydrateTargets(m, settings);
  const ex = m.days[0].exercises[0];
  const logged = ex.weeks[0].sets[0];
  logged.done = true;
  logged.weight = logged.targetWeight + 25;
  logged.reps = logged.targetReps - 1;
  ex.weeks[0].feedback = { joint: 2, soreness: 3, pump: 2, effort: 2 };

  const days = mesocycleToDraftDays(m);
  days[0].muscleGroups[0].base10rm = 500;
  days[0].muscleGroups[0].weightIncrement = 2.5;
  days[0].muscleGroups[0].sets = 3;
  const req: CreateMesocycleRequest = {
    name: "Edited Meso",
    goal: m.goal,
    units: m.units,
    weeks: m.weeks,
    startedAt: m.startedAt,
    sourceTemplate: m.sourceTemplate,
    deloadWeightCut: m.deloadWeightCut,
    days,
  };
  const state: State = {
    schemaVersion: 1,
    revision: 0,
    customExercises: [],
    templates: [],
    mesocycles: [m],
    settings,
  };
  const updated = updateMesocycleFromDraft(m, req, state, []);
  const updatedEx = updated.days[0].exercises[0];

  assert.equal(updated.name, "Edited Meso");
  assert.equal(updatedEx.base10rm, 500);
  assert.equal(updatedEx.weightIncrement, 2.5);
  assert.equal(updatedEx.sets, 3);
  assert.ok(updatedEx.weeks.every((week) => week.sets.length === 3));
  assert.equal(updatedEx.weeks[0].sets[0].weight, logged.weight);
  assert.equal(updatedEx.weeks[0].sets[0].reps, logged.reps);
  assert.equal(updatedEx.weeks[0].sets[0].done, true);
  assert.deepEqual(updatedEx.weeks[0].feedback, ex.weeks[0].feedback);
  assert.equal(
    updatedEx.weeks[0].sets[1].weight,
    updatedEx.weeks[0].sets[1].targetWeight,
  );
});

// Per exercise (never mesocycle-wide): disabling rep progression keeps the reps
// flat for the whole mesocycle and swaps the mesocycle's goal-derived intra jump
// for the Settings linear ramp, which defaults to 12.5%.
test("disabling rep progression per exercise ramps the load linearly instead", () => {
  const settings = normalizeSettings({});
  const fixed: MesoExercise = {
    id: "fixed",
    exerciseId: "",
    name: "Skullcrusher",
    muscle: "Triceps",
    equipment: "",
    repStart: 12,
    repEnd: 15,
    base10rm: 100,
    weightIncrement: 5,
    isCompound: false,
    sets: 2,
    disableRepProgression: true,
    weeks: [],
  };
  const plain: MesoExercise = { ...fixed, disableRepProgression: false };

  const wantWeights = [65, 70, 75, 80, 65];
  for (let week = 1; week <= 5; week++) {
    assert.equal(
      targetWeight(fixed, week, 5, settings, 7.5),
      wantWeights[week - 1],
      `week ${week} weight should follow the 12.5% linear ramp, not the 7.5% mesocycle jump`,
    );
    // The deload week still halves the fixed reps.
    assert.equal(
      targetReps(fixed, week, 5, settings, 7.5),
      week === 5 ? 6 : 12,
    );
  }
  // The same exercise without the option still progresses reps.
  assert.notEqual(targetReps(plain, 3, 5, settings, 7.5), 12);

  // The ramp comes from Settings: an exercise whose rep progression is still
  // on ignores it.
  assert.equal(exerciseRampPercent(plain, settings, 7.5), 7.5);
});

test("linear ramp percent defaults to 12.5 and is normalized", () => {
  for (const value of [0, -5, 250]) {
    assert.equal(
      exerciseRampPercent(
        { disableRepProgression: true },
        normalizeSettings({ linearRampPercent: value }),
        7.5,
      ),
      DEFAULT_LINEAR_RAMP_PERCENT,
    );
    assert.equal(
      normalizeLinearRampPercent(value),
      DEFAULT_LINEAR_RAMP_PERCENT,
    );
  }
  assert.equal(
    exerciseRampPercent(
      { disableRepProgression: true },
      normalizeSettings({ linearRampPercent: 20 }),
      7.5,
    ),
    20,
  );
  assert.equal(normalizeLinearRampPercent(12.567), 12.57);
});

test("the per-exercise override flows from builder drafts into a mesocycle", () => {
  const settings = normalizeSettings({});
  const state: State = {
    schemaVersion: 1,
    revision: 0,
    customExercises: [],
    templates: [],
    mesocycles: [],
    settings,
  };
  const req: CreateMesocycleRequest = {
    name: "Fixed reps",
    goal: "bulk",
    units: "lb",
    weeks: 5,
    days: [
      {
        id: "day_1",
        name: "Monday",
        label: "",
        muscleGroups: [
          {
            id: "mg_1",
            muscle: "Triceps",
            secondary: false,
            exerciseId: "barbell-skullcrusher",
            sets: 2,
            base10rm: 100,
            weightIncrement: 5,
            repStart: 12,
            repEnd: 15,
            disableRepProgression: true,
          },
        ],
      },
    ],
  };
  const m = createMesocycleFromDraft(req, state, []);
  const ex = m.days[0].exercises[0];
  assert.equal(ex.disableRepProgression, true);
  assert.deepEqual(
    (m.days[0].muscleGroups ?? []).map((g) => g.disableRepProgression),
    [true],
  );
  assert.deepEqual(
    ex.weeks.map((week) => week.sets[0].targetWeight),
    [65, 70, 75, 80, 65],
  );
  assert.deepEqual(
    ex.weeks.map((week) => week.sets[0].targetReps),
    [12, 12, 12, 12, 6],
  );

  // Unchecking the option in a later draft clears the override again.
  const days = mesocycleToDraftDays(m);
  days[0].muscleGroups[0].disableRepProgression = false;
  const updated = updateMesocycleFromDraft(m, { ...req, days }, state, []);
  const updatedEx = updated.days[0].exercises[0];
  assert.equal(updatedEx.disableRepProgression, undefined);
});

// The linear ramp is snapshotted onto the mesocycle at creation: editing
// Settings.linearRampPercent only affects mesocycles created after the change,
// and fixed-rep exercises keep their frozen reps between mesocycles too.
test("linear ramp percent is snapshotted per mesocycle", () => {
  const settings = normalizeSettings({});
  const state: State = {
    schemaVersion: 1,
    revision: 0,
    customExercises: [],
    templates: [],
    mesocycles: [],
    settings,
  };
  const req: CreateMesocycleRequest = {
    name: "Fixed reps",
    goal: "bulk",
    units: "lb",
    weeks: 5,
    days: [
      {
        id: "day_1",
        name: "Monday",
        label: "",
        muscleGroups: [
          {
            id: "mg_1",
            muscle: "Triceps",
            secondary: false,
            exerciseId: "barbell-skullcrusher",
            sets: 2,
            base10rm: 100,
            weightIncrement: 5,
            repStart: 12,
            repEnd: 15,
            disableRepProgression: true,
          },
        ],
      },
    ],
  };
  const m = createMesocycleFromDraft(req, state, []);
  assert.equal(m.linearRampPercent, DEFAULT_LINEAR_RAMP_PERCENT);

  // Editing the global setting does not retarget the in-flight mesocycle.
  const edited = normalizeSettings({ ...settings, linearRampPercent: 20 });
  const ex = m.days[0].exercises[0];
  assert.equal(
    targetWeight(ex, 2, 5, mesoSettings(m, edited), m.intraJumpPercent),
    70,
    "week 2 should still follow the snapshotted 12.5% ramp",
  );

  // The next mesocycle snapshots the edited setting instead, and keeps the
  // frozen reps while only the load carries progression.
  const next = nextMesocycle(m, edited);
  assert.equal(next.linearRampPercent, 20);
  const nextEx = next.days[0].exercises[0];
  assert.equal(nextEx.repStart, ex.repStart);
  assert.equal(nextEx.repEnd, ex.repEnd);
  assert.ok(nextEx.base10rm > ex.base10rm);
  assert.notEqual(
    targetWeight(
      nextEx,
      2,
      5,
      mesoSettings(next, edited),
      next.intraJumpPercent,
    ),
    70,
    "the next mesocycle should ramp on the edited 20% setting",
  );
});
