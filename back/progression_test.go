// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

package main

import (
	"testing"
)

func TestCalculateSets(t *testing.T) {
	tests := []struct {
		name     string
		sets     int
		feedback [4]int
		want     int
	}{
		{"perfect feedback adds two sets", 3, [4]int{1, 1, 1, 1}, 5},
		{"one 4 removes one set", 3, [4]int{4, 2, 2, 1}, 2},
		{"two 4s remove two sets", 3, [4]int{4, 4, 2, 2}, 1},
		{"never below one set", 1, [4]int{4, 4, 4, 4}, 1},
		{"no 4 with two 3s keeps sets", 3, [4]int{3, 3, 2, 1}, 3},
		{"two 2s and no 3 still adds one", 2, [4]int{2, 2, 1, 1}, 3},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := CalculateSets(tc.sets, tc.feedback); got != tc.want {
				t.Fatalf("CalculateSets(%d, %v) = %d, want %d", tc.sets, tc.feedback, got, tc.want)
			}
		})
	}
}

func TestInferIntensityAndWeeklyTargets(t *testing.T) {
	rdl := builtinExerciseByID["rdl"]
	ex := MesoExercise{Muscle: rdl.Muscle, RepStart: rdl.RepStart, RepEnd: rdl.RepEnd, Base10RM: rdl.Base10RM, WeightIncrement: rdl.WeightIncrement, IsCompound: rdl.IsCompound}
	const weeks = 5 // 4 training weeks + deload
	label, base, inc := InferIntensity(ex, weeks, 7.5)
	if label != "Heavy" || base != 0.95 {
		t.Fatalf("RDL intensity = %s/%v, want Heavy/0.95", label, base)
	}
	if inc <= 0 {
		t.Fatalf("expected positive weekly increment")
	}
	if got := TargetWeight(ex, 1, weeks, DefaultSettings(), 7.5); got != 175 {
		t.Fatalf("RDL week 1 weight = %v, want 175", got)
	}
	if got := TargetWeight(ex, 4, weeks, DefaultSettings(), 7.5); got != 190 {
		t.Fatalf("RDL week 4 weight = %v, want 190", got)
	}
	if got := TargetWeight(ex, 4, weeks, DefaultSettings(), 5); got != 185 {
		t.Fatalf("RDL week 4 weight at 5%% ramp = %v, want 185", got)
	}
	if got := TargetWeight(ex, 4, weeks, DefaultSettings(), 0); got != 175 {
		t.Fatalf("RDL week 4 weight at 0%% ramp = %v, want 175", got)
	}
	if got := TargetWeight(ex, 5, weeks, DefaultSettings(), 7.5); got != 175 {
		t.Fatalf("RDL deload weight = %v, want 175", got)
	}
	// Heavy cutoff is 5%, and each weekly weight jump (~2.7-2.9%) stays under
	// it, so reps progress every training week. The catalog default 7-10 range
	// matches the default 3→0 RIR target.
	wantReps := []int{7, 8, 9, 10, 3}
	for i, want := range wantReps {
		if got := TargetReps(ex, i+1, weeks, DefaultSettings(), 7.5); got != want {
			t.Fatalf("RDL week %d reps = %d, want %d", i+1, got, want)
		}
	}

	skull := builtinExerciseByID["barbell-skullcrusher"]
	skullEx := MesoExercise{Muscle: skull.Muscle, RepStart: skull.RepStart, RepEnd: skull.RepEnd, Base10RM: skull.Base10RM, WeightIncrement: skull.WeightIncrement, IsCompound: skull.IsCompound}
	label, base, _ = InferIntensity(skullEx, weeks, 7.5)
	if label != "Moderate" || base != 0.65 {
		t.Fatalf("skullcrusher intensity = %s/%v, want Moderate/0.65", label, base)
	}
	lightEx := MesoExercise{RepStart: 20}
	label, base, _ = InferIntensity(lightEx, weeks, 7.5)
	if label != "Light" || base != 0.45 {
		t.Fatalf("20+ rep intensity = %s/%v, want Light/0.45", label, base)
	}
	wantSkull := []int{13, 14, 15, 15, 6}
	for i, want := range wantSkull {
		if got := TargetReps(skullEx, i+1, weeks, DefaultSettings(), 7.5); got != want {
			t.Fatalf("skullcrusher week %d reps = %d, want %d", i+1, got, want)
		}
	}
}

func TestHydrateTargetsAndMaintenance(t *testing.T) {
	state := DefaultState()
	state.Settings.MaintenanceMuscles = []string{"Biceps"}
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:  "Test",
		Goal:  "bulk",
		Units: "lb",
		Weeks: 4,
		Days: []DraftDay{{
			Name: "Monday",
			MuscleGroups: []DraftMuscleGroup{
				{Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2},
				{Muscle: "Biceps", ExerciseID: "preacher-curl", Sets: 2},
			},
		}},
	}, state)
	if len(m.Days[0].Exercises) != 2 {
		t.Fatalf("expected 2 exercises, got %d", len(m.Days[0].Exercises))
	}
	chest := m.Days[0].Exercises[0]
	biceps := m.Days[0].Exercises[1]
	if len(chest.Weeks) != 4 || len(chest.Weeks[3].Sets) != 2 {
		t.Fatalf("weeks/sets not hydrated: %+v", chest.Weeks)
	}
	if chest.Weeks[0].Sets[0].TargetWeight == chest.Weeks[2].Sets[0].TargetWeight {
		t.Fatalf("chest weight should progress across training weeks")
	}
	if chest.Weeks[3].Sets[0].TargetWeight != chest.Weeks[0].Sets[0].TargetWeight {
		t.Fatalf("chest deload weight should return to week 1")
	}
	if biceps.IntensityLabel != "Maintenance" {
		t.Fatalf("biceps label = %s, want Maintenance", biceps.IntensityLabel)
	}
	if biceps.Weeks[0].Sets[0].TargetWeight != biceps.Weeks[3].Sets[0].TargetWeight {
		t.Fatalf("maintenance muscle weight must stay constant")
	}
	if biceps.Weeks[0].Sets[0].TargetReps != biceps.Weeks[2].Sets[0].TargetReps {
		t.Fatalf("maintenance muscle reps must stay constant during training weeks")
	}
	if biceps.Weeks[3].Sets[0].TargetReps != biceps.Weeks[0].Sets[0].TargetReps/2 {
		t.Fatalf("maintenance muscle deload reps must be half of week 1")
	}
}

func TestNextMesocycleProgression(t *testing.T) {
	state := DefaultState()
	state.Settings.MaintenanceMuscles = []string{"Calves"}
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:  "Base",
		Goal:  "bulk",
		Units: "lb",
		Weeks: 5,
		Days: []DraftDay{{
			Name: "Monday",
			MuscleGroups: []DraftMuscleGroup{
				{Muscle: "Hamstrings", ExerciseID: "rdl", Sets: 2},
				{Muscle: "Triceps", ExerciseID: "barbell-skullcrusher", Sets: 2},
				{Muscle: "Calves", ExerciseID: "calf-machine", Sets: 2},
			},
		}},
	}, state)
	// Minimal pump + soreness (< 4) => add a set next mesocycle.
	m.Days[0].Exercises[0].Weeks[3].Feedback = &Biofeedback{Joint: 1, Soreness: 1, Pump: 1, Effort: 1}
	m.Days[0].Exercises[1].Weeks[3].Feedback = &Biofeedback{Joint: 4, Soreness: 4, Pump: 3, Effort: 4}
	next := NextMesocycle(m, state.Settings)
	rdl := next.Days[0].Exercises[0]
	if rdl.Sets <= m.Days[0].Exercises[0].Sets {
		t.Fatalf("minimal pump+soreness should increase sets: %d -> %d", m.Days[0].Exercises[0].Sets, rdl.Sets)
	}
	if rdl.Base10RM <= m.Days[0].Exercises[0].Base10RM {
		t.Fatalf("compound base 10RM should increase: %v -> %v", m.Days[0].Exercises[0].Base10RM, rdl.Base10RM)
	}
	skull := next.Days[0].Exercises[1]
	if skull.RepStart != m.Days[0].Exercises[1].RepStart || skull.RepEnd != m.Days[0].Exercises[1].RepEnd {
		t.Fatalf("isolation weight increase should keep reps: %d-%d -> %d-%d", m.Days[0].Exercises[1].RepStart, m.Days[0].Exercises[1].RepEnd, skull.RepStart, skull.RepEnd)
	}
	if skull.Base10RM <= m.Days[0].Exercises[1].Base10RM {
		t.Fatalf("isolation base 10RM should increase: %v -> %v", m.Days[0].Exercises[1].Base10RM, skull.Base10RM)
	}
	if skull.Sets >= m.Days[0].Exercises[1].Sets {
		t.Fatalf("bad feedback should not add sets: %d -> %d", m.Days[0].Exercises[1].Sets, skull.Sets)
	}
	calf := next.Days[0].Exercises[2]
	if calf.Base10RM != m.Days[0].Exercises[2].Base10RM || calf.Sets != m.Days[0].Exercises[2].Sets {
		t.Fatalf("maintenance muscle must not change: %+v -> %+v", m.Days[0].Exercises[2], calf)
	}

	// Maintenance goal jump 0 keeps weights unchanged.
	state.Settings.Goal = "maintenance"
	state.Settings.MaintenanceMuscles = []string{}
	m2 := CreateMesocycleFromDraft(CreateMesocycleRequest{Name: "Maint", Goal: "maintenance", Weeks: 4, Days: []DraftDay{{Name: "Monday", MuscleGroups: []DraftMuscleGroup{{Muscle: "Hamstrings", ExerciseID: "rdl", Sets: 2}}}}}, state)
	next2 := NextMesocycle(m2, state.Settings)
	if next2.Days[0].Exercises[0].Base10RM != m2.Days[0].Exercises[0].Base10RM {
		t.Fatalf("maintenance goal should not increase weight")
	}
}

func TestAssistedReverseProgression(t *testing.T) {
	state := DefaultState()
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name: "Assisted", Goal: "bulk", Units: "lb", Weeks: 5,
		DeloadWeightCut: "full",
		Days: []DraftDay{{Name: "Monday", MuscleGroups: []DraftMuscleGroup{
			// No explicit draft flag: the built-in definition carries it.
			{Muscle: "Back", ExerciseID: "assisted-normal-grip-pullup", Sets: 2, Base10RM: 90, WeightIncrement: 2.5},
			{Muscle: "Biceps", ExerciseID: "preacher-curl", Sets: 2, Base10RM: 90, WeightIncrement: 10, Assisted: true},
		}}},
	}, state)
	ex := m.Days[0].Exercises[0]
	if !ex.Assisted {
		t.Fatalf("draft assisted flag should carry into the mesocycle exercise")
	}
	// Assistance counts down from the base by the same weekly ramp a normal
	// lift would add, and the deload *doubles* assistance instead of halving.
	wantWeights := []float64{90, 87.5, 85, 82.5, 180}
	for i, want := range wantWeights {
		if got := ex.Weeks[i].Sets[0].TargetWeight; got != want {
			t.Fatalf("assisted week %d target weight = %v, want %v", i+1, got, want)
		}
	}
	// Weekly reductions stay under the 5% cutoff, so planned reps advance.
	wantReps := []int{7, 8, 9, 10, 3}
	for i, want := range wantReps {
		if got := ex.Weeks[i].Sets[0].TargetReps; got != want {
			t.Fatalf("assisted week %d target reps = %d, want %d", i+1, got, want)
		}
	}

	// Inter-mesocycle mirror: Heavy sheds assistance; Moderate adds reps when
	// the percentage cut rounds flat.
	m.InterJumpPercent = 5
	next := NextMesocycle(m, state.Settings)
	pullup := next.Days[0].Exercises[0]
	if pullup.Base10RM != 85 {
		t.Fatalf("assisted heavy base should drop 90 -> 85, got %v", pullup.Base10RM)
	}
	if pullup.RepStart != 7 || pullup.RepEnd != 10 {
		t.Fatalf("assisted heavy should keep reps: %d-%d", pullup.RepStart, pullup.RepEnd)
	}
	curl := next.Days[0].Exercises[1]
	if curl.Base10RM != 90 {
		t.Fatalf("assisted moderate with flat rounding should keep weight, got %v", curl.Base10RM)
	}
	if curl.RepStart != 14 || curl.RepEnd != 17 {
		t.Fatalf("assisted moderate should add reps: %d-%d, want 14-17", curl.RepStart, curl.RepEnd)
	}
}

func TestTargetRIRFailureIsDistinctFromZero(t *testing.T) {
	state := DefaultState()
	state.Settings.CompoundRIR = RIRRange{Start: 3, End: -1}
	ex := MesoExercise{IsCompound: true}
	want := []int{3, 2, 1, -1}
	for i := range 4 {
		if got := TargetRIR(ex, i+1, 5, state.Settings); got != want[i] {
			t.Fatalf("week %d RIR = %d, want %d", i+1, got, want[i])
		}
	}
}

func TestDefaultRepRangeForRIR(t *testing.T) {
	// The anchors keep reps + RIR constant: with the default 3→0 target heavy
	// runs 7→10 reps, moderate 13→16, and light 24→27; a 4→1 ramp shifts
	// each range down by one rep (6→9, 12→15, 23→26).
	cases := []struct {
		label     string
		rir       RIRRange
		wantStart int
		wantEnd   int
	}{
		{"Heavy", RIRRange{Start: 3, End: 0}, 7, 10},
		{"Moderate", RIRRange{Start: 3, End: 0}, 13, 16},
		{"Light", RIRRange{Start: 3, End: 0}, 24, 27},
		{"Heavy", RIRRange{Start: 4, End: 1}, 6, 9},
		{"Moderate", RIRRange{Start: 4, End: 1}, 12, 15},
		{"Light", RIRRange{Start: 4, End: 1}, 23, 26},
		// Aggressive targets raise starting reps, but heavy ranges stay inside
		// the Heavy inference band (repStart < 10).
		{"Heavy", RIRRange{Start: 0, End: 0}, 9, 10},
		{"Heavy", RIRRange{Start: -1, End: -1}, 9, 11},
		{"Moderate", RIRRange{Start: -1, End: -1}, 17, 17},
	}
	for _, tc := range cases {
		start, end := defaultRepRangeForRIR(tc.label, tc.rir)
		if start != tc.wantStart || end != tc.wantEnd {
			t.Fatalf("%s %d→%d RIR = %d-%d, want %d-%d",
				tc.label, tc.rir.Start, tc.rir.End, start, end, tc.wantStart, tc.wantEnd)
		}
	}
}

func TestCreateMesocycleDerivesStartingRepsFromRIR(t *testing.T) {
	draft := func(reps ...int) CreateMesocycleRequest {
		mg := DraftMuscleGroup{Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2}
		if len(reps) > 0 {
			mg.RepStart = reps[0]
			if len(reps) > 1 {
				mg.RepEnd = reps[1]
			}
		}
		return CreateMesocycleRequest{
			Name: "Derived", Weeks: 5,
			Days: []DraftDay{{Name: "Monday", MuscleGroups: []DraftMuscleGroup{mg}}},
		}
	}

	// Default 3→0 RIR: the compound starts heavy at 7-10 reps.
	state := DefaultState()
	m := CreateMesocycleFromDraft(draft(), state)
	bench := m.Days[0].Exercises[0]
	if bench.RepStart != 7 || bench.RepEnd != 10 {
		t.Fatalf("bench derived reps = %d-%d, want 7-10", bench.RepStart, bench.RepEnd)
	}
	if bench.IntensityLabel != "Heavy" {
		t.Fatalf("bench intensity = %q, want Heavy", bench.IntensityLabel)
	}

	// The older 4→1 tuning reproduces the historical 6-9 default.
	state.Settings.CompoundRIR = RIRRange{Start: 4, End: 1}
	state.Settings.IsolationRIR = RIRRange{Start: 4, End: 1}
	m = CreateMesocycleFromDraft(draft(), state)
	bench = m.Days[0].Exercises[0]
	if bench.RepStart != 6 || bench.RepEnd != 9 {
		t.Fatalf("bench derived reps at 4→1 RIR = %d-%d, want 6-9", bench.RepStart, bench.RepEnd)
	}

	// Explicit draft reps still win over derivation.
	m = CreateMesocycleFromDraft(draft(8, 11), state)
	bench = m.Days[0].Exercises[0]
	if bench.RepStart != 8 || bench.RepEnd != 11 {
		t.Fatalf("bench explicit reps = %d-%d, want 8-11", bench.RepStart, bench.RepEnd)
	}

	// Explicit start without a usable end falls back to the derived end; a
	// start above the derived band extends three reps past the start.
	state.Settings.CompoundRIR = RIRRange{Start: 3, End: 0}
	state.Settings.IsolationRIR = RIRRange{Start: 3, End: 0}
	m = CreateMesocycleFromDraft(draft(8), state)
	bench = m.Days[0].Exercises[0]
	if bench.RepStart != 8 || bench.RepEnd != 10 {
		t.Fatalf("bench start-only reps = %d-%d, want 8-10", bench.RepStart, bench.RepEnd)
	}
	m = CreateMesocycleFromDraft(draft(12), state)
	bench = m.Days[0].Exercises[0]
	if bench.RepStart != 12 || bench.RepEnd != 15 {
		t.Fatalf("bench start above derived band = %d-%d, want 12-15", bench.RepStart, bench.RepEnd)
	}

	// An orphan end below the derived start is replaced by the derived end;
	// a valid orphan end is kept.
	m = CreateMesocycleFromDraft(draft(0, 5), state)
	bench = m.Days[0].Exercises[0]
	if bench.RepStart != 7 || bench.RepEnd != 10 {
		t.Fatalf("bench orphan low end = %d-%d, want 7-10", bench.RepStart, bench.RepEnd)
	}
	m = CreateMesocycleFromDraft(draft(0, 12), state)
	bench = m.Days[0].Exercises[0]
	if bench.RepStart != 7 || bench.RepEnd != 12 {
		t.Fatalf("bench orphan high end = %d-%d, want 7-12", bench.RepStart, bench.RepEnd)
	}
}

func TestCreateMesocycleRIROverrides(t *testing.T) {
	state := DefaultState()
	compound := RIRRange{Start: 1, End: -1}
	isolation := RIRRange{Start: 4, End: 2}
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name: "Override", Weeks: 5,
		CompoundRIR:  &compound,
		IsolationRIR: &isolation,
		Days: []DraftDay{{Name: "Monday", MuscleGroups: []DraftMuscleGroup{
			{Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2},
			{Muscle: "Biceps", ExerciseID: "barbell-curl", Sets: 2},
		}}},
	}, state)

	if m.CompoundRIR != (RIRRange{Start: 1, End: -1}) {
		t.Fatalf("compound override = %+v, want 1→-1", m.CompoundRIR)
	}
	if m.IsolationRIR != (RIRRange{Start: 4, End: 2}) {
		t.Fatalf("isolation override = %+v, want 4→2", m.IsolationRIR)
	}
	// The overrides diverge from the 3→0 settings defaults, so the mesocycle
	// is flagged custom at creation.
	if !m.CustomRIR {
		t.Fatalf("custom flag = %v, want true for diverging overrides", m.CustomRIR)
	}

	bench := m.Days[0].Exercises[0]
	curl := m.Days[0].Exercises[1]

	// Overrides drive the per-exercise RIR targets and the derived rep ranges
	// instead of the global 3→0 settings: the Heavy bench runs 9-11 at 1→-1
	// RIR, and the Moderate curl runs 12-14 at 4→2 RIR.
	if bench.RIRStart != 1 || bench.RIREnd != -1 {
		t.Fatalf("bench RIR = %d→%d, want 1→-1", bench.RIRStart, bench.RIREnd)
	}
	if bench.RepStart != 9 || bench.RepEnd != 11 {
		t.Fatalf("bench derived reps = %d-%d, want 9-11", bench.RepStart, bench.RepEnd)
	}
	if curl.RIRStart != 4 || curl.RIREnd != 2 {
		t.Fatalf("curl RIR = %d→%d, want 4→2", curl.RIRStart, curl.RIREnd)
	}
	if curl.RepStart != 12 || curl.RepEnd != 14 {
		t.Fatalf("curl derived reps = %d-%d, want 12-14", curl.RepStart, curl.RepEnd)
	}

	// Hydrated weekly targets follow the overrides: 1→-1 across the four
	// training weeks, resetting to the start on the deload week.
	want := []int{1, 1, 0, -1}
	for i := range 4 {
		got := m.Days[0].Exercises[0].Weeks[i].Sets[0].TargetRIR
		if got != want[i] {
			t.Fatalf("bench week %d target RIR = %d, want %d", i+1, got, want[i])
		}
	}
	if got := m.Days[0].Exercises[0].Weeks[4].Sets[0].TargetRIR; got != 1 {
		t.Fatalf("bench deload target RIR = %d, want 1", got)
	}

	// Without overrides the new mesocycle snapshots the global 3→0 settings.
	plain := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name: "Plain", Weeks: 5,
		Days: []DraftDay{{Name: "Monday", MuscleGroups: []DraftMuscleGroup{
			{Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2},
		}}},
	}, state)
	if plain.CompoundRIR != (RIRRange{Start: 3, End: 0}) {
		t.Fatalf("plain compound RIR = %+v, want snapshotted 3→0", plain.CompoundRIR)
	}
	if plain.IsolationRIR != (RIRRange{Start: 3, End: 0}) {
		t.Fatalf("plain isolation RIR = %+v, want snapshotted 3→0", plain.IsolationRIR)
	}
	if plain.CustomRIR {
		t.Fatalf("plain custom flag = %v, want false (ranges match settings defaults)", plain.CustomRIR)
	}
	bench = plain.Days[0].Exercises[0]
	if bench.RIRStart != 3 || bench.RIREnd != 0 {
		t.Fatalf("plain bench RIR = %d→%d, want 3→0 from settings", bench.RIRStart, bench.RIREnd)
	}

	// The next mesocycle carries the overrides over.
	next := NextMesocycle(m, state.Settings)
	if next.CompoundRIR != (RIRRange{Start: 1, End: -1}) {
		t.Fatalf("next compound override = %+v, want carried-over 1→-1", next.CompoundRIR)
	}
	if next.IsolationRIR != (RIRRange{Start: 4, End: 2}) {
		t.Fatalf("next isolation override = %+v, want carried-over 4→2", next.IsolationRIR)
	}
	if !next.CustomRIR {
		t.Fatalf("next custom flag = %v, want true (carried-over ranges diverge from defaults)", next.CustomRIR)
	}
}

// Settings edits must never retroactively change an existing mesocycle: it
// runs on the values it snapshotted at creation, even when HydrateTargets is
// called again with changed settings.
func TestSettingsEditsDoNotAffectExistingMesocycles(t *testing.T) {
	state := DefaultState()
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name: "Frozen", Weeks: 5,
		Days: []DraftDay{{Name: "Monday", MuscleGroups: []DraftMuscleGroup{
			{Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2},
			{Muscle: "Biceps", ExerciseID: "barbell-curl", Sets: 2},
		}}},
	}, state)
	// Capture the frozen targets before mutating settings (Weeks slices are
	// mutated in place by HydrateTargets, so copy the values out).
	benchWeightsBefore := make([]float64, len(m.Days[0].Exercises[0].Weeks))
	benchRepsBefore := make([]int, len(m.Days[0].Exercises[0].Weeks))
	for i, w := range m.Days[0].Exercises[0].Weeks {
		benchWeightsBefore[i] = w.Sets[0].TargetWeight
		benchRepsBefore[i] = w.Sets[0].TargetReps
	}
	curlRepsBefore := make([]int, len(m.Days[0].Exercises[1].Weeks))
	for i, w := range m.Days[0].Exercises[1].Weeks {
		curlRepsBefore[i] = w.Sets[0].TargetReps
	}
	benchBefore := m.Days[0].Exercises[0]

	// Change every settings-derived default.
	state.Settings.CompoundRIR = RIRRange{Start: 4, End: 1}
	state.Settings.IsolationRIR = RIRRange{Start: 4, End: 1}
	state.Settings.MaintenanceMuscles = []string{"Chest", "Biceps"}
	state.Settings.AddRepMaxJumpPercents = map[string]float64{"heavy": 0.5, "moderate": 0.5, "light": 0.5}
	HydrateTargets(&m, state.Settings)

	if m.CompoundRIR != (RIRRange{Start: 3, End: 0}) {
		t.Fatalf("compound RIR = %+v, want frozen 3→0", m.CompoundRIR)
	}
	if m.CustomRIR {
		t.Fatalf("custom flag = %v, want false and frozen (created with defaults)", m.CustomRIR)
	}
	bench := m.Days[0].Exercises[0]
	curl := m.Days[0].Exercises[1]
	if bench.RIRStart != benchBefore.RIRStart || bench.RIREnd != benchBefore.RIREnd {
		t.Fatalf("bench RIR = %d→%d, want frozen %d→%d", bench.RIRStart, bench.RIREnd, benchBefore.RIRStart, benchBefore.RIREnd)
	}
	if bench.IntensityLabel != benchBefore.IntensityLabel {
		t.Fatalf("bench label = %s, want %s (maintenance muscles must not apply retroactively)", bench.IntensityLabel, benchBefore.IntensityLabel)
	}
	for wi := range bench.Weeks {
		if bench.Weeks[wi].Sets[0].TargetWeight != benchWeightsBefore[wi] {
			t.Fatalf("bench week %d weight = %v, want frozen %v", wi+1, bench.Weeks[wi].Sets[0].TargetWeight, benchWeightsBefore[wi])
		}
		if bench.Weeks[wi].Sets[0].TargetReps != benchRepsBefore[wi] {
			t.Fatalf("bench week %d reps = %d, want frozen %d", wi+1, bench.Weeks[wi].Sets[0].TargetReps, benchRepsBefore[wi])
		}
	}
	if curl.IntensityLabel == "Maintenance" {
		t.Fatalf("curl became maintenance after a settings edit")
	}
	for wi := range curl.Weeks {
		if curl.Weeks[wi].Sets[0].TargetReps != curlRepsBefore[wi] {
			t.Fatalf("curl week %d reps = %d, want frozen %d", wi+1, curl.Weeks[wi].Sets[0].TargetReps, curlRepsBefore[wi])
		}
	}
}

// The custom flag records whether a mesocycle's RIR ranges diverged from the
// Settings defaults when they were assigned, and never changes on later
// hydration.
func TestCustomRIRFlagTracksAssignmentTimeDivergence(t *testing.T) {
	state := DefaultState()
	days := []DraftDay{{Name: "Monday", MuscleGroups: []DraftMuscleGroup{
		{Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2},
	}}}

	// An explicit override that happens to match the settings defaults is
	// not custom.
	sameAsDefault := RIRRange{Start: 3, End: 0}
	same := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name: "Same", Weeks: 5, CompoundRIR: &sameAsDefault, Days: days,
	}, state)
	if same.CustomRIR {
		t.Fatalf("custom flag = %v, want false (override matches defaults)", same.CustomRIR)
	}

	// A diverging override is custom at creation, and stays custom even when
	// the settings defaults later match the mesocycle's ranges.
	diverging := RIRRange{Start: 4, End: 1}
	c := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name: "Custom", Weeks: 5, CompoundRIR: &diverging, Days: days,
	}, state)
	if !c.CustomRIR {
		t.Fatalf("custom flag = %v, want true (override diverges from defaults)", c.CustomRIR)
	}
	state.Settings.CompoundRIR = diverging
	state.Settings.IsolationRIR = diverging
	HydrateTargets(&c, state.Settings)
	if !c.CustomRIR {
		t.Fatalf("custom flag = %v, want true (frozen at assignment time)", c.CustomRIR)
	}

}

func TestTargetRIRCompoundVsIsolation(t *testing.T) {
	state := DefaultState()
	state.Settings.CompoundRIR = RIRRange{Start: 4, End: 1}
	state.Settings.IsolationRIR = RIRRange{Start: 3, End: 0}
	compound := MesoExercise{IsCompound: true}
	isolation := MesoExercise{IsCompound: false}
	wantCompound := []int{4, 3, 2, 1}
	wantIsolation := []int{3, 2, 1, 0}
	for i := range 4 {
		if got := TargetRIR(compound, i+1, 5, state.Settings); got != wantCompound[i] {
			t.Fatalf("compound week %d RIR = %d, want %d", i+1, got, wantCompound[i])
		}
		if got := TargetRIR(isolation, i+1, 5, state.Settings); got != wantIsolation[i] {
			t.Fatalf("isolation week %d RIR = %d, want %d", i+1, got, wantIsolation[i])
		}
	}
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:  "RIR",
		Weeks: 5,
		Days: []DraftDay{{
			Name: "Monday",
			MuscleGroups: []DraftMuscleGroup{
				{Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2},
				{Muscle: "Triceps", ExerciseID: "barbell-skullcrusher", Sets: 2},
			},
		}},
	}, state)
	if got := m.Days[0].Exercises[0].Weeks[3].Sets[0].TargetRIR; got != 1 {
		t.Fatalf("compound final target RIR = %d, want 1", got)
	}
	if got := m.Days[0].Exercises[1].Weeks[3].Sets[0].TargetRIR; got != 0 {
		t.Fatalf("isolation final target RIR = %d, want 0", got)
	}
}

func TestDraftWeightIncrementAndFourDaySchedule(t *testing.T) {
	state := DefaultState()
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:  "Four Day",
		Weeks: 4,
		Days: []DraftDay{
			{MuscleGroups: []DraftMuscleGroup{{Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2, Base10RM: 200, WeightIncrement: 5}}},
			{},
			{},
			{},
		},
	}, state)
	wantDays := []string{"Monday", "Tuesday", "Thursday", "Friday"}
	for i, want := range wantDays {
		if m.Days[i].Name != want {
			t.Fatalf("day %d name = %q, want %q", i, m.Days[i].Name, want)
		}
	}
	if got := m.Days[0].Exercises[0].WeightIncrement; got != 5 {
		t.Fatalf("exercise weight increment = %v, want 5", got)
	}
	if got := m.Days[0].Exercises[0].Base10RM; got != 200 {
		t.Fatalf("exercise base 10RM = %v, want 200", got)
	}
}

func TestDeloadTargetsAndWeightCut(t *testing.T) {
	state := DefaultState()
	makeMeso := func(cut string) Mesocycle {
		return CreateMesocycleFromDraft(CreateMesocycleRequest{
			Name:            "Deload",
			Weeks:           5,
			DeloadWeightCut: cut,
			Days: []DraftDay{
				{Name: "Monday", MuscleGroups: []DraftMuscleGroup{{Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 3}}},
				{Name: "Thursday", MuscleGroups: []DraftMuscleGroup{{Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 3}}},
			},
		}, state)
	}

	m := makeMeso("none")
	ex := m.Days[0].Exercises[0]
	deload := ex.Weeks[4]
	if len(deload.Sets) != len(ex.Weeks[0].Sets) {
		t.Fatalf("deload sets = %d, want week 1 sets %d", len(deload.Sets), len(ex.Weeks[0].Sets))
	}
	if got := deload.Sets[0].TargetReps; got != ex.Weeks[0].Sets[0].TargetReps/2 {
		t.Fatalf("deload reps = %d, want half of week 1 reps %d", got, ex.Weeks[0].Sets[0].TargetReps)
	}
	if got := deload.Sets[0].TargetWeight; got != ex.Weeks[0].Sets[0].TargetWeight {
		t.Fatalf("deload weight = %v, want week 1 weight %v", got, ex.Weeks[0].Sets[0].TargetWeight)
	}

	// Deload feedback should not affect set recommendations or next-mesocycle feedback.
	deload.Feedback = &Biofeedback{Joint: 1, Soreness: 1, Pump: 1, Effort: 1}
	HydrateTargets(&m, state.Settings)
	if deload.RecommendedSets != 0 {
		t.Fatalf("deload recommended sets = %d, want 0", deload.RecommendedSets)
	}
	if latestFeedback(ex) != nil {
		t.Fatalf("latestFeedback should ignore the deload week")
	}

	full := makeMeso("full")
	fullEx := full.Days[0].Exercises[0]
	baseWeight := fullEx.Weeks[0].Sets[0].TargetWeight
	wantHalf := roundToIncrement(baseWeight/2, fullEx.WeightIncrement)
	for di := range full.Days {
		if got := full.Days[di].Exercises[0].Weeks[4].Sets[0].TargetWeight; got != wantHalf {
			t.Fatalf("full cut day %d deload weight = %v, want %v", di, got, wantHalf)
		}
	}

	secondHalf := makeMeso("second-half")
	day0 := secondHalf.Days[0].Exercises[0].Weeks[4].Sets[0].TargetWeight
	day1 := secondHalf.Days[1].Exercises[0].Weeks[4].Sets[0].TargetWeight
	if day0 != baseWeight {
		t.Fatalf("second-half cut first day weight = %v, want %v", day0, baseWeight)
	}
	if day1 != wantHalf {
		t.Fatalf("second-half cut last day weight = %v, want %v", day1, wantHalf)
	}
}

func TestRepsAutoregulateFromPreviousWeek(t *testing.T) {
	state := DefaultState()
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:  "Reps",
		Weeks: 5,
		Days: []DraftDay{{
			Name: "Monday",
			MuscleGroups: []DraftMuscleGroup{{
				Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2,
			}},
		}},
	}, state)
	ex := &m.Days[0].Exercises[0]
	ex.Weeks[0].Sets[0].Reps = 10 // manual override above target
	HydrateTargets(&m, state.Settings)
	// Heavy cutoff 5% lets planned reps advance every week (7,8,9,10); the
	// manual +3 in week 1 carries through the planned deltas.
	wantTargets := []int{7, 11, 12, 13, 5}
	wantReps := []int{10, 11, 12, 13, 5}
	wantSecondTargets := []int{6, 7, 8, 9, 3}
	for wi := range wantTargets {
		if got := ex.Weeks[wi].Sets[0].TargetReps; got != wantTargets[wi] {
			t.Fatalf("week %d target reps = %d, want %d", wi+1, got, wantTargets[wi])
		}
		if got := ex.Weeks[wi].Sets[0].Reps; got != wantReps[wi] {
			t.Fatalf("week %d reps = %d, want %d", wi+1, got, wantReps[wi])
		}
		if got := ex.Weeks[wi].Sets[1].TargetReps; got != wantSecondTargets[wi] {
			t.Fatalf("week %d second set target reps = %d, want %d", wi+1, got, wantSecondTargets[wi])
		}
	}
}

func TestPerSetRepTargets(t *testing.T) {
	state := DefaultState()
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:  "Set Reps",
		Weeks: 4,
		Days: []DraftDay{{
			Name: "Monday",
			MuscleGroups: []DraftMuscleGroup{
				{Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 3},
				{Muscle: "Triceps", ExerciseID: "barbell-skullcrusher", Sets: 3},
				{Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 4, RepStart: 20, RepEnd: 25},
			},
		}},
	}, state)
	cases := []struct {
		name string
		want []int
	}{
		{"heavy", []int{7, 6, 5}},
		{"moderate", []int{13, 11, 9}},
		{"light", []int{20, 17, 14, 11}},
	}
	for i, tc := range cases {
		sets := m.Days[0].Exercises[i].Weeks[0].Sets
		if len(sets) != len(tc.want) {
			t.Fatalf("%s sets = %d, want %d", tc.name, len(sets), len(tc.want))
		}
		for si, want := range tc.want {
			if got := sets[si].TargetReps; got != want {
				t.Fatalf("%s set %d target reps = %d, want %d", tc.name, si+1, got, want)
			}
			if got := sets[si].Reps; got != want {
				t.Fatalf("%s set %d reps = %d, want %d", tc.name, si+1, got, want)
			}
		}
	}
}

func TestIgnoreForProgressionKeepsFuturePlanned(t *testing.T) {
	state := DefaultState()
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:  "Current Set Only",
		Weeks: 5,
		Days: []DraftDay{{
			Name: "Monday",
			MuscleGroups: []DraftMuscleGroup{{
				Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2,
			}},
		}},
	}, state)
	ex := &m.Days[0].Exercises[0]
	ex.Weeks[0].Sets[0].Reps = 10
	ex.Weeks[0].Sets[0].IgnoreForProgression = true
	HydrateTargets(&m, state.Settings)
	if got := ex.Weeks[0].Sets[0].Reps; got != 10 {
		t.Fatalf("current set reps = %d, want 10", got)
	}
	if got := ex.Weeks[1].Sets[0].TargetReps; got != 8 {
		t.Fatalf("week 2 target reps = %d, want planned 8", got)
	}
}

func TestSecondSetAutoregulatesFromPreviousWeek(t *testing.T) {
	state := DefaultState()
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:  "Second Set Reps",
		Weeks: 5,
		Days: []DraftDay{{
			Name: "Monday",
			MuscleGroups: []DraftMuscleGroup{{
				Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2,
			}},
		}},
	}, state)
	ex := &m.Days[0].Exercises[0]
	ex.Weeks[2].Sets[1].Reps = 6 // week 3 second set: target 7, entered 6
	HydrateTargets(&m, state.Settings)
	if got := ex.Weeks[2].Sets[1].Reps; got != 6 {
		t.Fatalf("manual second-set override = %d, want 6", got)
	}
	if got := ex.Weeks[3].Sets[1].TargetReps; got != 7 {
		t.Fatalf("week 4 second-set target = %d, want 7", got)
	}
	if got := ex.Weeks[3].Sets[1].Reps; got != 7 {
		t.Fatalf("week 4 second-set reps = %d, want 7", got)
	}
}

func TestManualRepsPropagateToDeload(t *testing.T) {
	state := DefaultState()
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:  "Deload Reps",
		Weeks: 5,
		Days: []DraftDay{{
			Name: "Monday",
			MuscleGroups: []DraftMuscleGroup{{
				Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2,
			}},
		}},
	}, state)
	ex := &m.Days[0].Exercises[0]
	if got := ex.Weeks[4].Sets[0].TargetReps; got != 3 {
		t.Fatalf("initial deload target reps = %d, want 3", got)
	}
	ex.Weeks[2].Sets[0].Reps = 10 // week 3 target is 9, +1 manual
	HydrateTargets(&m, state.Settings)
	if got := ex.Weeks[4].Sets[0].TargetReps; got != 4 {
		t.Fatalf("deload target reps after manual change = %d, want 4", got)
	}
	if got := ex.Weeks[4].Sets[0].Reps; got != 4 {
		t.Fatalf("deload reps after manual change = %d, want 4", got)
	}
}

func TestDeloadHalvesEachStartingSetIndependently(t *testing.T) {
	state := DefaultState()
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:  "Deload Per Set",
		Weeks: 5,
		Days: []DraftDay{{
			Name: "Monday",
			MuscleGroups: []DraftMuscleGroup{{
				Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2,
			}},
		}},
	}, state)
	ex := &m.Days[0].Exercises[0]
	ex.RepStart = 9
	ex.RepEnd = 12
	HydrateTargets(&m, state.Settings)
	if got0, got1 := ex.Weeks[0].Sets[0].TargetReps, ex.Weeks[0].Sets[1].TargetReps; got0 != 9 || got1 != 8 {
		t.Fatalf("week 1 reps = %d,%d, want 9,8", got0, got1)
	}
	if got0, got1 := ex.Weeks[4].Sets[0].TargetReps, ex.Weeks[4].Sets[1].TargetReps; got0 != 4 || got1 != 4 {
		t.Fatalf("deload reps = %d,%d, want 4,4", got0, got1)
	}
}

func TestAddRepOnlyWhenWeightJumpIsSmall(t *testing.T) {
	state := DefaultState()
	// Bench: 135 -> 137.5 is a 1.85% jump, so add a rep.
	bench := MesoExercise{RepStart: 6, RepEnd: 9, Base10RM: 142, WeightIncrement: 2.5}
	if got := TargetWeight(bench, 1, 5, state.Settings, 7.5); got != 135 {
		t.Fatalf("bench week 1 weight = %v, want 135", got)
	}
	if got := TargetWeight(bench, 2, 5, state.Settings, 7.5); got != 137.5 {
		t.Fatalf("bench week 2 weight = %v, want 137.5", got)
	}
	if got := TargetReps(bench, 2, 5, state.Settings, 7.5); got != 7 {
		t.Fatalf("bench week 2 reps = %d, want 7", got)
	}

	// Curl: 45 -> 47.5 is a 5.56% jump, so keep reps and add weight only.
	curl := MesoExercise{RepStart: 6, RepEnd: 9, Base10RM: 48, WeightIncrement: 2.5}
	if got := TargetWeight(curl, 1, 5, state.Settings, 7.5); got != 45 {
		t.Fatalf("curl week 1 weight = %v, want 45", got)
	}
	if got := TargetWeight(curl, 2, 5, state.Settings, 7.5); got != 47.5 {
		t.Fatalf("curl week 2 weight = %v, want 47.5", got)
	}
	if got := TargetReps(curl, 2, 5, state.Settings, 7.5); got != 6 {
		t.Fatalf("curl week 2 reps = %d, want 6", got)
	}
	// Week 3's weight is flat at 47.5 (0% jump), so it adds the rep then.
	if got := TargetReps(curl, 3, 5, state.Settings, 7.5); got != 7 {
		t.Fatalf("curl week 3 reps = %d, want 7", got)
	}

	// The per-intensity cutoffs are configurable.
	state.Settings.AddRepMaxJumpPercents["heavy"] = 1
	if got := TargetReps(bench, 2, 5, state.Settings, 7.5); got != 6 {
		t.Fatalf("bench week 2 reps at 1%% heavy cutoff = %d, want 6", got)
	}
}

func TestConfigurableJumpPercents(t *testing.T) {
	state := DefaultState()
	state.Settings.IntraJumpPercents["bulk"] = 5
	state.Settings.InterJumpPercents["bulk"] = 10
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:  "Jumps",
		Goal:  "bulk",
		Weeks: 4,
		Days: []DraftDay{{
			Name: "Monday",
			MuscleGroups: []DraftMuscleGroup{{
				Muscle: "Chest", ExerciseID: "flat-barbell-bench-press",
				Sets: 2, Base10RM: 200, WeightIncrement: 5,
			}},
		}},
	}, state)
	if m.IntraJumpPercent != 5 || m.InterJumpPercent != 10 {
		t.Fatalf("mesocycle jumps = %v/%v, want 5/10", m.IntraJumpPercent, m.InterJumpPercent)
	}
	ex := m.Days[0].Exercises[0]
	if got := ex.Weeks[0].Sets[0].TargetWeight; got != 190 {
		t.Fatalf("week 1 weight = %v, want 190", got)
	}
	// 3 training weeks: week 3 is the last training week and reaches +5%.
	if got := ex.Weeks[2].Sets[0].TargetWeight; got != 200 {
		t.Fatalf("week 3 weight = %v, want 200", got)
	}
	next := NextMesocycle(m, state.Settings)
	if got := next.Days[0].Exercises[0].Base10RM; got != 220 {
		t.Fatalf("next base 10RM = %v, want 220", got)
	}
}

func TestProgressionIgnoresCompoundFlag(t *testing.T) {
	state := DefaultState()
	makeNext := func(exerciseID string, compound bool) MesoExercise {
		m := CreateMesocycleFromDraft(CreateMesocycleRequest{
			Name:  "Tier Only",
			Goal:  "bulk",
			Weeks: 4,
			Days: []DraftDay{{
				Name: "Monday",
				MuscleGroups: []DraftMuscleGroup{{
					Muscle: "Biceps", ExerciseID: exerciseID, Sets: 2,
					RepStart: 12, RepEnd: 15, Base10RM: 32.5, WeightIncrement: 5,
				}},
			}},
		}, state)
		m.Days[0].Exercises[0].IsCompound = compound
		next := NextMesocycle(m, state.Settings)
		return next.Days[0].Exercises[0]
	}
	compound := makeNext("flat-barbell-bench-press", true)
	isolation := makeNext("barbell-curl", false)
	if compound.Base10RM != isolation.Base10RM || compound.RepStart != isolation.RepStart || compound.RepEnd != isolation.RepEnd {
		t.Fatalf("progression differs by compound flag: compound %+v isolation %+v", compound, isolation)
	}
	if compound.Base10RM != 35 || compound.RepStart != 12 || compound.RepEnd != 15 {
		t.Fatalf("moderate progression = base %v reps %d-%d, want 35 / 12-15", compound.Base10RM, compound.RepStart, compound.RepEnd)
	}
}

func TestHydrateTargetsUpdatesIntensityWhenRepStartChanges(t *testing.T) {
	state := DefaultState()
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:  "Dynamic Intensity",
		Weeks: 4,
		Days: []DraftDay{{
			Name: "Monday",
			MuscleGroups: []DraftMuscleGroup{{
				Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2,
				Base10RM: 200, WeightIncrement: 5,
			}},
		}},
	}, state)
	ex := &m.Days[0].Exercises[0]
	if ex.IntensityLabel != "Heavy" || ex.Weeks[0].Sets[0].TargetWeight != 190 {
		t.Fatalf("initial intensity = %s/%v, want Heavy/190", ex.IntensityLabel, ex.Weeks[0].Sets[0].TargetWeight)
	}
	ex.RepStart = 12
	ex.RepEnd = 15
	HydrateTargets(&m, state.Settings)
	if ex.IntensityLabel != "Moderate" || ex.IntensityMultiplier != 0.65 {
		t.Fatalf("updated intensity = %s/%v, want Moderate/0.65", ex.IntensityLabel, ex.IntensityMultiplier)
	}
	if got := ex.Weeks[0].Sets[0].TargetWeight; got != 130 {
		t.Fatalf("updated target weight = %v, want 130", got)
	}
	if got := ex.Weeks[0].Sets[0].Weight; got != 130 {
		t.Fatalf("auto weight = %v, want 130", got)
	}
	if got := ex.Weeks[0].Sets[0].TargetReps; got != 12 {
		t.Fatalf("updated target reps = %d, want 12", got)
	}

	// Manual weight overrides are preserved when intensity changes.
	ex.Weeks[1].Sets[0].Weight = 155
	ex.RepStart = 20
	ex.RepEnd = 23
	HydrateTargets(&m, state.Settings)
	if ex.IntensityLabel != "Light" || ex.IntensityMultiplier != 0.45 {
		t.Fatalf("updated intensity = %s/%v, want Light/0.45", ex.IntensityLabel, ex.IntensityMultiplier)
	}
	if got := ex.Weeks[0].Sets[0].Weight; got != 90 {
		t.Fatalf("auto weight after light update = %v, want 90", got)
	}
	if got := ex.Weeks[1].Sets[0].Weight; got != 155 {
		t.Fatalf("manual weight override = %v, want 155", got)
	}
}

func TestCreateMesocycleStartDate(t *testing.T) {
	state := DefaultState()
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:      "Future",
		Weeks:     4,
		StartedAt: "2030-01-15T12:00:00Z",
		Days: []DraftDay{{
			Name: "Monday",
			MuscleGroups: []DraftMuscleGroup{
				{Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2},
			},
		}},
	}, state)
	if m.StartedAt != "2030-01-15T12:00:00Z" {
		t.Fatalf("startedAt = %q, want provided start date", m.StartedAt)
	}
}

func TestRecommendedSetsUseMuscleGroupFeedback(t *testing.T) {
	state := DefaultState()
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:  "Muscle group feedback",
		Weeks: 4,
		Days: []DraftDay{
			{Name: "Monday", MuscleGroups: []DraftMuscleGroup{
				{Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2},
			}},
			{Name: "Thursday", MuscleGroups: []DraftMuscleGroup{
				{Muscle: "Chest", ExerciseID: "cable-flye", Sets: 2},
			}},
		},
	}, state)
	bench := &m.Days[0].Exercises[0]
	fly := &m.Days[1].Exercises[0]

	// Workout A (Monday) week 1: low pump/effort, but the next Chest session has
	// not logged soreness/joint yet, so feedback is incomplete and must not
	// recommend a set adjustment. A's own soreness/joint also describe recovery
	// from before the mesocycle, not A itself.
	bench.Weeks[0].Feedback = &Biofeedback{Pump: 1, Effort: 1, Soreness: 4, Joint: 4}
	HydrateTargets(&m, state.Settings)
	if got := bench.Weeks[0].RecommendedSets; got != 0 {
		t.Fatalf("incomplete A week 1 feedback should not recommend sets, got %d want 0", got)
	}

	// Workout B (Thursday) week 1 reports delayed soreness/joint from workout A.
	// That recovery feedback completes A's four indicators and lowers A's next
	// set recommendation. B still lacks recovery feedback from its next session.
	fly.Weeks[0].Feedback = &Biofeedback{Pump: 2, Effort: 2, Soreness: 4, Joint: 4}
	HydrateTargets(&m, state.Settings)
	if got := bench.Weeks[0].RecommendedSets; got != 1 {
		t.Fatalf("A week 1 recommendedSets from A pump/effort + B soreness/joint = %d, want 1", got)
	}
	if got := fly.Weeks[0].RecommendedSets; got != 0 {
		t.Fatalf("incomplete B week 1 feedback should not recommend sets, got %d want 0", got)
	}
}

func TestDisableSetProgressionKeepsSetsFixed(t *testing.T) {
	state := DefaultState()
	days := []DraftDay{
		{Name: "Monday", MuscleGroups: []DraftMuscleGroup{
			{Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2},
		}},
		{Name: "Thursday", MuscleGroups: []DraftMuscleGroup{
			{Muscle: "Chest", ExerciseID: "cable-flye", Sets: 2},
		}},
	}
	trueVal, falseVal := true, false

	fixed := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:                  "Fixed sets",
		Weeks:                 4,
		DisableSetProgression: &trueVal,
		Days:                  days,
	}, state)
	normal := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:                  "Normal",
		Weeks:                 4,
		DisableSetProgression: &falseVal,
		Days:                  days,
	}, state)
	if !fixed.DisableSetProgression {
		t.Fatal("request flag should enable disableSetProgression")
	}
	if normal.DisableSetProgression {
		t.Fatal("explicit false request flag should stay false")
	}
	state.Settings.DisableSetProgression = true
	if !CreateMesocycleFromDraft(CreateMesocycleRequest{Name: "Default", Weeks: 4, Days: days}, state).DisableSetProgression {
		t.Fatal("settings default should apply when the request omits the flag")
	}
	state.Settings.DisableSetProgression = false

	// Complete muscle-group feedback on both mesocycles; only the enabled one
	// gets a set recommendation.
	for _, m := range []*Mesocycle{&fixed, &normal} {
		m.Days[0].Exercises[0].Weeks[0].Feedback = &Biofeedback{Pump: 2, Effort: 2, Soreness: 4, Joint: 4}
		m.Days[1].Exercises[0].Weeks[0].Feedback = &Biofeedback{Pump: 2, Effort: 2, Soreness: 4, Joint: 4}
		HydrateTargets(m, state.Settings)
	}
	if got := fixed.Days[0].Exercises[0].Weeks[0].RecommendedSets; got != 0 {
		t.Fatalf("disabled mesocycle should not recommend sets, got %d want 0", got)
	}
	if got := normal.Days[0].Exercises[0].Weeks[0].RecommendedSets; got != 1 {
		t.Fatalf("enabled mesocycle should recommend sets, got %d want 1", got)
	}
	// Weight progression still applies on the disabled mesocycle.
	fixedBench := fixed.Days[0].Exercises[0]
	if fixedBench.Weeks[0].Sets[0].TargetWeight == fixedBench.Weeks[2].Sets[0].TargetWeight {
		t.Fatal("disabled mesocycle should still progress target weight")
	}

	// The next mesocycle inherits the flag and keeps set counts fixed.
	next := NextMesocycle(fixed, state.Settings)
	if !next.DisableSetProgression {
		t.Fatal("next mesocycle should inherit disableSetProgression")
	}
	if got := next.Days[0].Exercises[0].Sets; got != fixed.Days[0].Exercises[0].Sets {
		t.Fatalf("next mesocycle sets = %d, want unchanged %d", got, fixed.Days[0].Exercises[0].Sets)
	}
}

func TestMuscleGroupFeedbackAveragesAndFindsNextSession(t *testing.T) {
	state := DefaultState()
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:  "Muscle group aggregation",
		Weeks: 4,
		Days: []DraftDay{
			{Name: "Monday", MuscleGroups: []DraftMuscleGroup{
				{Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2},
				{Muscle: "Chest", ExerciseID: "cable-flye", Sets: 2},
			}},
			{Name: "Thursday", MuscleGroups: []DraftMuscleGroup{
				{Muscle: "Chest", ExerciseID: "machine-fly", Sets: 2},
			}},
		},
	}, state)
	bench := &m.Days[0].Exercises[0]
	fly := &m.Days[0].Exercises[1]
	nextFly := &m.Days[1].Exercises[0]
	bench.Weeks[0].Feedback = &Biofeedback{Pump: 1, Effort: 1}
	fly.Weeks[0].Feedback = &Biofeedback{Pump: 3, Effort: 4}
	nextFly.Weeks[0].Feedback = &Biofeedback{Soreness: 4, Joint: 3}

	// Secondary muscles must not be used as proxies: a Triceps-primary exercise
	// with Chest secondary does not contribute to the Chest muscle group.
	closeGrip := MesoExercise{
		Muscle:           "Triceps",
		SecondaryMuscles: []string{"Chest"},
	}
	if !exerciseTargetsMuscle(closeGrip, "Triceps") {
		t.Fatalf("close grip bench should target Triceps as primary")
	}
	if exerciseTargetsMuscle(closeGrip, "Chest") {
		t.Fatalf("close grip bench must not target Chest as a proxy")
	}

	fb, ok := MuscleFeedbackForSession(&m, 0, 0, "Chest")
	if !ok {
		t.Fatalf("expected aggregated feedback")
	}
	if fb != [4]int{2, 3, 4, 3} {
		t.Fatalf("aggregated feedback = %v, want [2 3 4 3]", fb)
	}

	// Thursday week 1 only has recovery feedback, so it has no acute feedback of
	// its own and must not produce a recommendation.
	if _, ok = MuscleFeedbackForSession(&m, 1, 0, "Chest"); ok {
		t.Fatalf("recovery-only feedback should not count as acute session feedback")
	}
}

func TestIncompleteFeedbackNeverAdjustsSets(t *testing.T) {
	state := DefaultState()
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name:  "Incomplete feedback",
		Weeks: 2,
		Days: []DraftDay{{Name: "Monday", MuscleGroups: []DraftMuscleGroup{
			{Muscle: "Chest", ExerciseID: "flat-barbell-bench-press", Sets: 2},
		}}},
	}, state)
	bench := &m.Days[0].Exercises[0]
	bench.Weeks[0].Feedback = &Biofeedback{Pump: 1, Effort: 1, Soreness: 0, Joint: 0}
	HydrateTargets(&m, state.Settings)
	if got := bench.Weeks[0].RecommendedSets; got != 0 {
		t.Fatalf("incomplete muscle feedback recommendedSets = %d, want 0", got)
	}
	next := NextMesocycle(m, state.Settings)
	if got := next.Days[0].Exercises[0].Sets; got != bench.Sets {
		t.Fatalf("incomplete feedback changed next mesocycle sets = %d, want %d", got, bench.Sets)
	}
}

// Per exercise (never mesocycle-wide): disabling rep progression keeps the reps
// flat for the whole mesocycle and swaps the mesocycle's goal-derived intra jump
// for the Settings linear ramp, which defaults to 12.5%.
func TestDisableRepProgressionUsesLinearLoadRamp(t *testing.T) {
	state := DefaultState()
	settings := state.Settings
	fixed := MesoExercise{
		ID: "fixed", Name: "Skullcrusher", Muscle: "Triceps",
		RepStart: 12, RepEnd: 15, Base10RM: 100, WeightIncrement: 5,
		DisableRepProgression: true,
	}
	plain := fixed
	plain.DisableRepProgression = false

	wantWeights := []float64{65, 70, 75, 80, 65}
	for week := 1; week <= 5; week++ {
		if got := TargetWeight(fixed, week, 5, settings, 7.5); got != wantWeights[week-1] {
			t.Fatalf("week %d weight = %v, want %v (12.5%% linear ramp, not the 7.5%% mesocycle jump)", week, got, wantWeights[week-1])
		}
		wantReps := 12
		if week == 5 {
			wantReps = 6 // the deload still halves the fixed reps
		}
		if got := TargetReps(fixed, week, 5, settings, 7.5); got != wantReps {
			t.Fatalf("week %d reps = %d, want %d", week, got, wantReps)
		}
	}
	// The same exercise without the option still progresses reps.
	if got := TargetReps(plain, 3, 5, settings, 7.5); got == 12 {
		t.Fatalf("week 3 reps = 12 without the option; the flag should be what freezes them")
	}
	// The ramp comes from Settings: an exercise whose rep progression is
	// still on ignores it.
	if got := exerciseRampPercent(plain, settings, 7.5); got != 7.5 {
		t.Fatalf("ramp = %v, want the mesocycle's 7.5 while rep progression is on", got)
	}
}

func TestLinearRampPercentDefaultsAndNormalization(t *testing.T) {
	for _, value := range []float64{0, -5, 250} {
		settings := DefaultState().Settings
		settings.LinearRampPercent = value
		ex := MesoExercise{DisableRepProgression: true}
		if got := exerciseRampPercent(ex, settings, 7.5); got != DefaultLinearRampPercent {
			t.Fatalf("ramp for %v = %v, want the %v default", value, got, DefaultLinearRampPercent)
		}
		if got := normalizeLinearRampPercent(value); got != DefaultLinearRampPercent {
			t.Fatalf("normalized %v = %v, want the %v default", value, got, DefaultLinearRampPercent)
		}
	}
	settings := DefaultState().Settings
	settings.LinearRampPercent = 20
	ex := MesoExercise{DisableRepProgression: true}
	if got := exerciseRampPercent(ex, settings, 7.5); got != 20 {
		t.Fatalf("ramp = %v, want the configured 20", got)
	}
	if got := normalizeLinearRampPercent(12.567); got != 12.57 {
		t.Fatalf("normalized 12.567 = %v, want 12.57", got)
	}
}

// The builder's per-exercise override lands on the mesocycle exercise and its
// snapshot survives into the generated next mesocycle.
func TestDisableRepProgressionFlowsFromDraftToMesocycle(t *testing.T) {
	state := DefaultState()
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name: "Fixed reps", Goal: "bulk", Units: "lb", Weeks: 5,
		Days: []DraftDay{{Name: "Monday", MuscleGroups: []DraftMuscleGroup{
			{Muscle: "Triceps", ExerciseID: "barbell-skullcrusher", Sets: 2, Base10RM: 100, WeightIncrement: 5, RepStart: 12, RepEnd: 15, DisableRepProgression: true},
		}}},
	}, state)
	ex := m.Days[0].Exercises[0]
	if !ex.DisableRepProgression {
		t.Fatalf("draft override should carry into the mesocycle exercise")
	}
	if len(m.Days[0].MuscleGroups) != 1 || !m.Days[0].MuscleGroups[0].DisableRepProgression {
		t.Fatalf("draft muscle group should keep the override for the builder")
	}
	wantWeights := []float64{65, 70, 75, 80, 65}
	wantReps := []int{12, 12, 12, 12, 6}
	for i := range ex.Weeks {
		if got := ex.Weeks[i].Sets[0].TargetWeight; got != wantWeights[i] {
			t.Fatalf("week %d target weight = %v, want %v", i+1, got, wantWeights[i])
		}
		if got := ex.Weeks[i].Sets[0].TargetReps; got != wantReps[i] {
			t.Fatalf("week %d target reps = %d, want %d", i+1, got, wantReps[i])
		}
	}
	next := NextMesocycle(m, state.Settings)
	if !next.Days[0].Exercises[0].DisableRepProgression {
		t.Fatalf("next mesocycle should keep the per-exercise override")
	}
}

// The linear ramp is snapshotted onto the mesocycle at creation, so editing
// Settings.LinearRampPercent only affects mesocycles created after the change.
func TestLinearRampPercentIsSnapshottedAtCreation(t *testing.T) {
	state := DefaultState()
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name: "Fixed reps", Goal: "bulk", Units: "lb", Weeks: 5,
		Days: []DraftDay{{Name: "Monday", MuscleGroups: []DraftMuscleGroup{
			{Muscle: "Triceps", ExerciseID: "barbell-skullcrusher", Sets: 2, Base10RM: 100, WeightIncrement: 5, RepStart: 12, RepEnd: 15, DisableRepProgression: true},
		}}},
	}, state)
	if m.LinearRampPercent != DefaultLinearRampPercent {
		t.Fatalf("mesocycle ramp = %v, want the %v snapshot", m.LinearRampPercent, DefaultLinearRampPercent)
	}

	// Editing the global setting does not retarget the in-flight mesocycle.
	edited := state
	edited.Settings.LinearRampPercent = 20
	ex := m.Days[0].Exercises[0]
	if got := TargetWeight(ex, 2, 5, mesoSettings(&m, edited.Settings), m.IntraJumpPercent); got != 70 {
		t.Fatalf("week 2 weight = %v, want 70 from the snapshotted 12.5%% ramp", got)
	}

	// The next mesocycle snapshots the edited setting instead.
	next := NextMesocycle(m, edited.Settings)
	if next.LinearRampPercent != 20 {
		t.Fatalf("next mesocycle ramp = %v, want the edited 20", next.LinearRampPercent)
	}
	if got := TargetWeight(next.Days[0].Exercises[0], 2, 5, mesoSettings(&next, edited.Settings), next.IntraJumpPercent); got == 70 {
		t.Fatalf("next mesocycle week 2 weight = %v, want the edited 20%% ramp to differ from the 12.5%% default", got)
	}
}

// Fixed-rep exercises keep their frozen reps between mesocycles too: only the
// load carries inter-block progression.
func TestDisableRepProgressionKeepsRepsFrozenBetweenMesocycles(t *testing.T) {
	state := DefaultState()
	m := CreateMesocycleFromDraft(CreateMesocycleRequest{
		Name: "Fixed reps", Goal: "bulk", Units: "lb", Weeks: 5,
		Days: []DraftDay{{Name: "Monday", MuscleGroups: []DraftMuscleGroup{
			{Muscle: "Triceps", ExerciseID: "barbell-skullcrusher", Sets: 2, Base10RM: 100, WeightIncrement: 5, RepStart: 12, RepEnd: 15, DisableRepProgression: true},
		}}},
	}, state)
	ex := m.Days[0].Exercises[0]
	next := NextMesocycle(m, state.Settings)
	nextEx := next.Days[0].Exercises[0]
	if nextEx.RepStart != ex.RepStart || nextEx.RepEnd != ex.RepEnd {
		t.Fatalf("next mesocycle reps = %d-%d, want the frozen %d-%d", nextEx.RepStart, nextEx.RepEnd, ex.RepStart, ex.RepEnd)
	}
	if nextEx.Base10RM <= ex.Base10RM {
		t.Fatalf("next mesocycle base10rm = %v, want progression from %v", nextEx.Base10RM, ex.Base10RM)
	}
}
