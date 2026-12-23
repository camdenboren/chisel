// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

package main

import "testing"

func TestNormalizeStateContentValidation(t *testing.T) {
	valid := DefaultState()
	valid.CustomExercises = []Exercise{{
		ID: "cex_1", Name: "  Cable Pullover  ", Muscle: " Back ",
	}}
	valid.Templates = []Template{{
		ID: "tpl_1", Name: "  Saved  ", Workouts: []TemplateDay{{ID: "day_1", Name: "Monday"}},
	}}
	if err := normalizeStateContent(&valid); err != nil {
		t.Fatalf("valid content rejected: %v", err)
	}
	if got := valid.CustomExercises[0].Name; got != "Cable Pullover" {
		t.Fatalf("trimmed exercise name = %q", got)
	}
	if got := valid.CustomExercises[0].WeightIncrement; got != 5 {
		t.Fatalf("exercise default increment = %v, want 5", got)
	}
	if got := valid.Templates[0].Name; got != "Saved" {
		t.Fatalf("trimmed template name = %q", got)
	}
	if got := valid.Templates[0].DaysPerWeek; got != 1 {
		t.Fatalf("template default daysPerWeek = %d, want 1", got)
	}
	if got := valid.Templates[0].Weeks; got != 4 {
		t.Fatalf("template default weeks = %d, want 4", got)
	}

	cases := []struct {
		name   string
		mutate func(*State)
	}{
		{"blank exercise name", func(s *State) {
			s.CustomExercises = []Exercise{{ID: "cex_1", Name: " ", Muscle: "Chest"}}
		}},
		{"blank exercise muscle", func(s *State) {
			s.CustomExercises = []Exercise{{ID: "cex_1", Name: "Press", Muscle: " "}}
		}},
		{"invalid video scheme", func(s *State) {
			s.CustomExercises = []Exercise{{ID: "cex_1", Name: "Press", Muscle: "Chest", VideoURL: "javascript:alert(1)"}}
		}},
		{"blank template name", func(s *State) {
			s.Templates = []Template{{ID: "tpl_1", Name: "  "}}
		}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			state := DefaultState()
			tc.mutate(&state)
			if err := normalizeStateContent(&state); err == nil {
				t.Fatalf("expected validation error")
			}
		})
	}
}

func TestNormalizeStateSetsSchemaVersion(t *testing.T) {
	state := DefaultState()
	state.SchemaVersion = 0
	state.Revision = 7
	normalizeState(&state)
	if state.SchemaVersion != currentSchemaVersion {
		t.Fatalf("schema version = %d, want %d", state.SchemaVersion, currentSchemaVersion)
	}
	if state.Revision != 7 {
		t.Fatalf("revision = %d, want 7", state.Revision)
	}
}
