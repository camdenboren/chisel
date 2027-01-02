// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

package main

import (
	"encoding/json"
	"math"
	"os"
	"reflect"
	"testing"
)

type vectorSetWant struct {
	TargetWeight float64 `json:"targetWeight"`
	TargetReps   int     `json:"targetReps"`
	TargetRIR    int     `json:"targetRir"`
	Weight       float64 `json:"weight"`
	Reps         int     `json:"reps"`
}

type vectorWeekWant struct {
	Week            int             `json:"week"`
	RecommendedSets int             `json:"recommendedSets"`
	Sets            []vectorSetWant `json:"sets"`
}

type vectorExerciseWant struct {
	ID                  string           `json:"id"`
	IntensityLabel      string           `json:"intensityLabel"`
	IntensityMultiplier float64          `json:"intensityMultiplier"`
	RIRStart            int              `json:"rirStart"`
	RIREnd              int              `json:"rirEnd"`
	Weeks               []vectorWeekWant `json:"weeks"`
}

type vectorHydrateWant struct {
	Exercises []vectorExerciseWant `json:"exercises"`
}

type vectorTargetWant struct {
	Label           string    `json:"label"`
	BaseMultiplier  float64   `json:"baseMultiplier"`
	WeeklyIncrement float64   `json:"weeklyIncrement"`
	Weights         []float64 `json:"weights"`
	Reps            []int     `json:"reps"`
	RIRs            []int     `json:"rirs"`
}

type vectorTargetCase struct {
	Name             string           `json:"name"`
	Exercise         MesoExercise     `json:"exercise"`
	Settings         Settings         `json:"settings"`
	Weeks            int              `json:"weeks"`
	IntraJumpPercent float64          `json:"intraJumpPercent"`
	Want             vectorTargetWant `json:"want"`
}

type vectorCalculateCase struct {
	Sets     int    `json:"sets"`
	Feedback [4]int `json:"feedback"`
	Want     int    `json:"want"`
}

type vectorEstimateCase struct {
	OldReps   int     `json:"oldReps"`
	OldWeight float64 `json:"oldWeight"`
	NewWeight float64 `json:"newWeight"`
	Want      int     `json:"want"`
}

type vectorNextExerciseWant struct {
	ID                  string  `json:"id"`
	Base10RM            float64 `json:"base10rm"`
	RepStart            int     `json:"repStart"`
	RepEnd              int     `json:"repEnd"`
	Sets                int     `json:"sets"`
	IntensityLabel      string  `json:"intensityLabel"`
	IntensityMultiplier float64 `json:"intensityMultiplier"`
}

type vectorNextWant struct {
	Exercises []vectorNextExerciseWant `json:"exercises"`
}

type vectorFixture struct {
	CalculateSets        []vectorCalculateCase `json:"calculateSets"`
	EstimateRepsAtWeight []vectorEstimateCase  `json:"estimateRepsAtWeight"`
	Targets              []vectorTargetCase    `json:"targets"`
	Hydrate              struct {
		Settings  Settings          `json:"settings"`
		Mesocycle Mesocycle         `json:"mesocycle"`
		Want      vectorHydrateWant `json:"want"`
	} `json:"hydrate"`
	Next struct {
		Settings  Settings       `json:"settings"`
		Mesocycle Mesocycle      `json:"mesocycle"`
		Want      vectorNextWant `json:"want"`
	} `json:"next"`
}

func loadVectorFixture(t *testing.T) vectorFixture {
	t.Helper()
	b, err := os.ReadFile("testdata/progression-vectors.json")
	if err != nil {
		t.Fatalf("read progression vectors: %v", err)
	}
	var fixture vectorFixture
	if err := json.Unmarshal(b, &fixture); err != nil {
		t.Fatalf("decode progression vectors: %v", err)
	}
	return fixture
}

func summarizeHydrateVectors(m Mesocycle) vectorHydrateWant {
	out := vectorHydrateWant{Exercises: []vectorExerciseWant{}}
	for _, day := range m.Days {
		for _, ex := range day.Exercises {
			ew := vectorExerciseWant{
				ID:                  ex.ID,
				IntensityLabel:      ex.IntensityLabel,
				IntensityMultiplier: ex.IntensityMultiplier,
				RIRStart:            ex.RIRStart,
				RIREnd:              ex.RIREnd,
				Weeks:               []vectorWeekWant{},
			}
			for _, w := range ex.Weeks {
				ww := vectorWeekWant{Week: w.Week, RecommendedSets: w.RecommendedSets, Sets: []vectorSetWant{}}
				for _, s := range w.Sets {
					ww.Sets = append(ww.Sets, vectorSetWant{
						TargetWeight: s.TargetWeight,
						TargetReps:   s.TargetReps,
						TargetRIR:    s.TargetRIR,
						Weight:       s.Weight,
						Reps:         s.Reps,
					})
				}
				ew.Weeks = append(ew.Weeks, ww)
			}
			out.Exercises = append(out.Exercises, ew)
		}
	}
	return out
}

func summarizeNextVectors(m Mesocycle) vectorNextWant {
	out := vectorNextWant{Exercises: []vectorNextExerciseWant{}}
	for _, day := range m.Days {
		for _, ex := range day.Exercises {
			out.Exercises = append(out.Exercises, vectorNextExerciseWant{
				ID:                  ex.ID,
				Base10RM:            ex.Base10RM,
				RepStart:            ex.RepStart,
				RepEnd:              ex.RepEnd,
				Sets:                ex.Sets,
				IntensityLabel:      ex.IntensityLabel,
				IntensityMultiplier: ex.IntensityMultiplier,
			})
		}
	}
	return out
}

func assertJSONEqual(t *testing.T, got, want any) {
	t.Helper()
	gb, err := json.Marshal(got)
	if err != nil {
		t.Fatalf("marshal got: %v", err)
	}
	wb, err := json.Marshal(want)
	if err != nil {
		t.Fatalf("marshal want: %v", err)
	}
	if string(gb) != string(wb) {
		t.Fatalf("mismatch\n got: %s\nwant: %s", gb, wb)
	}
}

func TestProgressionVectors(t *testing.T) {
	fixture := loadVectorFixture(t)

	t.Run("calculateSets", func(t *testing.T) {
		for _, tc := range fixture.CalculateSets {
			if got := CalculateSets(tc.Sets, tc.Feedback); got != tc.Want {
				t.Fatalf("CalculateSets(%d, %v) = %d, want %d", tc.Sets, tc.Feedback, got, tc.Want)
			}
		}
	})

	t.Run("estimateRepsAtWeight", func(t *testing.T) {
		for _, tc := range fixture.EstimateRepsAtWeight {
			if got := estimateRepsAtWeight(tc.OldReps, tc.OldWeight, tc.NewWeight); got != tc.Want {
				t.Fatalf("estimateRepsAtWeight(%d, %v, %v) = %d, want %d", tc.OldReps, tc.OldWeight, tc.NewWeight, got, tc.Want)
			}
		}
	})

	t.Run("targets", func(t *testing.T) {
		for _, tc := range fixture.Targets {
			t.Run(tc.Name, func(t *testing.T) {
				// Exercises with rep progression disabled ramp on the Settings
				// linear percent, so the expected increment follows that ramp too.
				label, base, inc := InferIntensity(tc.Exercise, tc.Weeks, exerciseRampPercent(tc.Exercise, tc.Settings, tc.IntraJumpPercent))
				got := vectorTargetWant{
					Label:           label,
					BaseMultiplier:  base,
					WeeklyIncrement: inc,
				}
				for week := 1; week <= tc.Weeks; week++ {
					got.Weights = append(got.Weights, TargetWeight(tc.Exercise, week, tc.Weeks, tc.Settings, tc.IntraJumpPercent))
					got.Reps = append(got.Reps, TargetReps(tc.Exercise, week, tc.Weeks, tc.Settings, tc.IntraJumpPercent))
					got.RIRs = append(got.RIRs, TargetRIR(tc.Exercise, week, tc.Weeks, tc.Settings))
				}
				if len(got.Weights) != len(tc.Want.Weights) {
					t.Fatalf("weight count = %d, want %d", len(got.Weights), len(tc.Want.Weights))
				}
				for i := range got.Weights {
					if math.Abs(got.Weights[i]-tc.Want.Weights[i]) > 1e-9 {
						t.Fatalf("week %d weight = %v, want %v", i+1, got.Weights[i], tc.Want.Weights[i])
					}
				}
				got.Weights, tc.Want.Weights = nil, nil
				got.BaseMultiplier = math.Round(got.BaseMultiplier*1e9) / 1e9
				tc.Want.BaseMultiplier = math.Round(tc.Want.BaseMultiplier*1e9) / 1e9
				got.WeeklyIncrement = math.Round(got.WeeklyIncrement*1e9) / 1e9
				tc.Want.WeeklyIncrement = math.Round(tc.Want.WeeklyIncrement*1e9) / 1e9
				if !reflect.DeepEqual(got, tc.Want) {
					t.Fatalf("got %+v, want %+v", got, tc.Want)
				}
			})
		}
	})

	t.Run("hydrateTargets", func(t *testing.T) {
		m := fixture.Hydrate.Mesocycle
		HydrateTargets(&m, fixture.Hydrate.Settings)
		assertJSONEqual(t, summarizeHydrateVectors(m), fixture.Hydrate.Want)
	})

	t.Run("nextMesocycle", func(t *testing.T) {
		m := fixture.Next.Mesocycle
		HydrateTargets(&m, fixture.Next.Settings)
		next := NextMesocycle(m, fixture.Next.Settings)
		assertJSONEqual(t, summarizeNextVectors(next), fixture.Next.Want)
	})
}
