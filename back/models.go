// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

package main

import (
	"strings"
	"time"
)

// Exercise is an exercise definition (built-in or user-created).
type Exercise struct {
	ID               string   `json:"id"`
	Name             string   `json:"name"`
	Muscle           string   `json:"muscle"`
	SecondaryMuscles []string `json:"secondaryMuscles,omitempty"`
	Equipment        string   `json:"equipment"`
	VideoURL         string   `json:"videoUrl,omitempty"`
	Notes            string   `json:"notes,omitempty"`
	RepStart         int      `json:"repStart"`
	RepEnd           int      `json:"repEnd"`
	Base10RM         float64  `json:"base10rm"`
	WeightIncrement  float64  `json:"weightIncrement"`
	IsCompound       bool     `json:"isCompound"`
	Assisted         bool     `json:"assisted,omitempty"`
	Custom           bool     `json:"custom,omitempty"`
}

type Template struct {
	ID          string        `json:"id"`
	Name        string        `json:"name"`
	Category    string        `json:"category"`
	Sex         string        `json:"sex"`
	DaysPerWeek int           `json:"daysPerWeek"`
	Weeks       int           `json:"weeks"`
	Description string        `json:"description,omitempty"`
	BuiltIn     bool          `json:"builtIn,omitempty"`
	Workouts    []TemplateDay `json:"workouts"`
}

type TemplateDay struct {
	ID           string                `json:"id"`
	Name         string                `json:"name"`
	Label        string                `json:"label,omitempty"`
	MuscleGroups []TemplateMuscleGroup `json:"muscleGroups"`
}

type TemplateMuscleGroup struct {
	ID                 string  `json:"id"`
	Muscle             string  `json:"muscle"`
	Secondary          bool    `json:"secondary,omitempty"`
	ExerciseID         string  `json:"exerciseId,omitempty"`
	ExerciseName       string  `json:"exerciseName,omitempty"`
	Sets               int     `json:"sets"`
	RepStart           int     `json:"repStart,omitempty"`
	RepEnd             int     `json:"repEnd,omitempty"`
	Base10RM           float64 `json:"base10rm,omitempty"`
	WeightIncrement    float64 `json:"weightIncrement,omitempty"`
	IntensityTechnique string  `json:"intensityTechnique,omitempty"`
	Maintenance        bool    `json:"maintenance,omitempty"`
	Assisted           bool    `json:"assisted,omitempty"`
	// DisableRepProgression is the per-exercise progression override carried
	// from a template or draft into a mesocycle: fixed reps, with the Settings
	// linear ramp carrying the progression.
	DisableRepProgression bool `json:"disableRepProgression,omitempty"`
}

type Mesocycle struct {
	ID               string  `json:"id"`
	Name             string  `json:"name"`
	Goal             string  `json:"goal"`
	Units            string  `json:"units"`
	Weeks            int     `json:"weeks"`
	DaysPerWeek      int     `json:"daysPerWeek"`
	CurrentWeek      int     `json:"currentWeek"`
	CurrentDay       int     `json:"currentDay"`
	CreatedAt        string  `json:"createdAt"`
	StartedAt        string  `json:"startedAt"`
	Status           string  `json:"status"`
	SourceTemplate   string  `json:"sourceTemplate,omitempty"`
	IntraJumpPercent float64 `json:"intraJumpPercent"`
	InterJumpPercent float64 `json:"interJumpPercent"`
	DeloadWeightCut  string  `json:"deloadWeightCut"`
	// DisableSetProgression keeps set counts fixed for the whole mesocycle
	// while weight and rep progression continue.
	DisableSetProgression bool `json:"disableSetProgression,omitempty"`
	// CompoundRIR and IsolationRIR are the RIR ranges this mesocycle runs
	// with. They are snapshotted from Settings (or the creation request)
	// when the mesocycle is created, so later edits to Settings only apply
	// to new mesocycles.
	CompoundRIR  RIRRange `json:"compoundRir"`
	IsolationRIR RIRRange `json:"isolationRir"`
	// CustomRIR records whether the mesocycle's RIR ranges diverged from the
	// Settings defaults when they were assigned (at creation or an explicit
	// edit). It is a display hint for the builder's custom RIR toggle, not a
	// progression input: the ranges themselves are what the mesocycle runs.
	CustomRIR bool `json:"customRir"`
	// MaintenanceMuscles is a snapshot of Settings.MaintenanceMuscles taken
	// when the mesocycle is created. Later edits to Settings only apply to
	// new mesocycles.
	MaintenanceMuscles []string `json:"maintenanceMuscles"`
	// AddRepMaxJumpPercents is a snapshot of Settings.AddRepMaxJumpPercents
	// taken when the mesocycle is created. Later edits to Settings only
	// apply to new mesocycles.
	AddRepMaxJumpPercents map[string]float64 `json:"addRepMaxJumpPercents"`
	// LinearRampPercent is a snapshot of Settings.LinearRampPercent taken when
	// the mesocycle is created. Exercises with rep progression disabled ramp
	// on it instead of the goal-derived intra jump. Later edits to Settings
	// only apply to new mesocycles.
	LinearRampPercent float64   `json:"linearRampPercent"`
	Notes             string    `json:"notes,omitempty"`
	Days              []MesoDay `json:"days"`
}

type MesoDay struct {
	ID           string                `json:"id"`
	Name         string                `json:"name"`
	Label        string                `json:"label,omitempty"`
	MuscleGroups []TemplateMuscleGroup `json:"muscleGroups,omitempty"`
	Exercises    []MesoExercise        `json:"exercises"`
}

type MesoExercise struct {
	ID                 string   `json:"id"`
	ExerciseID         string   `json:"exerciseId"`
	Name               string   `json:"name"`
	Muscle             string   `json:"muscle"`
	SecondaryMuscles   []string `json:"secondaryMuscles,omitempty"`
	Equipment          string   `json:"equipment"`
	VideoURL           string   `json:"videoUrl,omitempty"`
	RepStart           int      `json:"repStart"`
	RepEnd             int      `json:"repEnd"`
	Base10RM           float64  `json:"base10rm"`
	WeightIncrement    float64  `json:"weightIncrement"`
	IsCompound         bool     `json:"isCompound"`
	RIRStart           int      `json:"rirStart,omitempty"`
	RIREnd             int      `json:"rirEnd,omitempty"`
	IntensityTechnique string   `json:"intensityTechnique,omitempty"`
	Maintenance        bool     `json:"maintenance,omitempty"`
	Assisted           bool     `json:"assisted,omitempty"`
	Sets               int      `json:"sets"`
	Notes              string   `json:"notes,omitempty"`
	// DisableRepProgression keeps this exercise's reps fixed for the whole
	// mesocycle. The load then carries the progression, so the weekly ramp uses
	// the Settings linear ramp percent instead of the mesocycle's goal-derived
	// intra jump percent. The flag is per-exercise only; there is no
	// mesocycle-wide switch.
	DisableRepProgression bool           `json:"disableRepProgression,omitempty"`
	IntensityLabel        string         `json:"intensityLabel,omitempty"`
	IntensityMultiplier   float64        `json:"intensityMultiplier,omitempty"`
	Weeks                 []ExerciseWeek `json:"weeks"`
}

type ExerciseWeek struct {
	Week                 int          `json:"week"`
	Sets                 []SetLog     `json:"sets"`
	Feedback             *Biofeedback `json:"feedback,omitempty"`
	RecommendedSets      int          `json:"recommendedSets,omitempty"`
	ApplyRecommendedSets bool         `json:"applyRecommendedSets,omitempty"`
	Notes                string       `json:"notes,omitempty"`
}

type SetLog struct {
	Weight               float64 `json:"weight"`
	Reps                 int     `json:"reps"`
	Done                 bool    `json:"done"`
	RIR                  int     `json:"rir,omitempty"`
	TargetWeight         float64 `json:"targetWeight"`
	TargetReps           int     `json:"targetReps"`
	TargetRIR            int     `json:"targetRir"`
	IsDropSet            bool    `json:"isDropSet,omitempty"`
	IsMyoRep             bool    `json:"isMyoRep,omitempty"`
	IgnoreForProgression bool    `json:"ignoreForProgression,omitempty"`
}

// Biofeedback captures joint pain, soreness, pump, and effort feedback.
type Biofeedback struct {
	Joint    int `json:"joint"`    // 1 none, 2 low, 3 moderate, 4 a lot
	Soreness int `json:"soreness"` // 1 never, 2 healed a while ago, 3 healed just in time, 4 still sore
	Pump     int `json:"pump"`     // 1 low, 2 moderate, 3 amazing, 4 too much
	Effort   int `json:"effort"`   // 1 not enough, 2 just right, 3 pushed limit, 4 unable to complete
}

type RIRRange struct {
	Start int `json:"start"`
	End   int `json:"end"`
}

type Settings struct {
	Units              string             `json:"units"`
	Goal               string             `json:"goal"`
	IntraJumpPercents  map[string]float64 `json:"intraJumpPercents"`
	InterJumpPercents  map[string]float64 `json:"interJumpPercents"`
	MaintenanceMuscles []string           `json:"maintenanceMuscles"`
	Theme              string             `json:"theme"`
	DisplayName        string             `json:"displayName,omitempty"`
	MesocycleWeeks     int                `json:"mesocycleWeeks"`
	DeloadWeightCut    string             `json:"deloadWeightCut"`
	// DisableSetProgression is the default for new mesocycles.
	DisableSetProgression bool               `json:"disableSetProgression"`
	AddRepMaxJumpPercents map[string]float64 `json:"addRepMaxJumpPercents"`
	// LinearRampPercent is the linear intra-mesocycle weight ramp applied to
	// exercises with rep progression disabled, in place of the goal-derived
	// intra jump (default 12.5%).
	LinearRampPercent float64  `json:"linearRampPercent"`
	CompoundRIR       RIRRange `json:"compoundRir"`
	IsolationRIR      RIRRange `json:"isolationRir"`
}

const currentSchemaVersion = 1

type State struct {
	SchemaVersion   int         `json:"schemaVersion"`
	Revision        int         `json:"revision"`
	CustomExercises []Exercise  `json:"customExercises"`
	Templates       []Template  `json:"templates"`
	Mesocycles      []Mesocycle `json:"mesocycles"`
	Settings        Settings    `json:"settings"`
}

func DefaultSettings() Settings {
	return Settings{
		Units: "lb",
		Goal:  "bulk",
		IntraJumpPercents: map[string]float64{
			"bulk":        7.5,
			"cut":         5,
			"maintenance": 0,
		},
		InterJumpPercents: map[string]float64{
			"bulk":        5,
			"cut":         2.5,
			"maintenance": 0,
		},
		MaintenanceMuscles:    []string{},
		Theme:                 "dark",
		MesocycleWeeks:        5,
		DeloadWeightCut:       "none",
		AddRepMaxJumpPercents: DefaultAddRepMaxJumpPercents(),
		LinearRampPercent:     DefaultLinearRampPercent,
		CompoundRIR:           RIRRange{Start: 3, End: 0},
		IsolationRIR:          RIRRange{Start: 3, End: 0},
	}
}

// DefaultAddRepMaxJumpPercents returns the default week-over-week target
// weight-jump cutoff per intensity level that gates planned rep increases.
func DefaultAddRepMaxJumpPercents() map[string]float64 {
	return map[string]float64{"heavy": 5, "moderate": 5, "light": 5}
}

func DefaultState() State {
	return State{
		SchemaVersion:   currentSchemaVersion,
		Revision:        0,
		CustomExercises: []Exercise{},
		Templates:       []Template{},
		Mesocycles:      []Mesocycle{},
		Settings:        DefaultSettings(),
	}
}

func (s Settings) IsMaintenanceMuscle(muscle string) bool {
	for _, m := range s.MaintenanceMuscles {
		if strings.EqualFold(strings.TrimSpace(m), strings.TrimSpace(muscle)) {
			return true
		}
	}
	return false
}

func nowISO() string { return time.Now().UTC().Format(time.RFC3339) }

func normalizeStartDate(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return nowISO()
	}
	if t, err := time.Parse(time.RFC3339Nano, value); err == nil {
		return t.UTC().Format(time.RFC3339)
	}
	if t, err := time.Parse("2006-01-02", value); err == nil {
		return t.UTC().Format(time.RFC3339)
	}
	return nowISO()
}

func ex(id, name, muscle, equipment string, base10RM float64, compound bool, secondary ...string) Exercise {
	// Catalog rep ranges reflect the default 3→0 RIR target. New
	// mesocycles derive their starting reps from the configured RIR range
	// (see defaultRepRangeForRIR); these values mainly serve as the
	// intensity-tier hint and the displayed typical range.
	repStart, repEnd := 13, 16
	if compound {
		repStart, repEnd = 7, 10
	}
	return Exercise{
		ID:               id,
		Name:             name,
		Muscle:           muscle,
		SecondaryMuscles: secondary,
		Equipment:        equipment,
		VideoURL:         builtinVideoURLs[id],
		RepStart:         repStart,
		RepEnd:           repEnd,
		Base10RM:         base10RM,
		WeightIncrement:  5,
		IsCompound:       compound,
	}
}

// assistedEx builds a catalog entry for machines where the logged weight is
// assistance that counts down as the lifter gets stronger (e.g. assisted
// pullups), mirroring the weight progression algorithm.
func assistedEx(id, name, muscle, equipment string, base10RM float64, compound bool, secondary ...string) Exercise {
	e := ex(id, name, muscle, equipment, base10RM, compound, secondary...)
	e.Assisted = true
	return e
}

// buildBuiltinExercises constructs the bundled exercise library once at startup.
//
// It contains every unique exercise from the RP Strength muscle-specific
// playlists
func buildBuiltinExercises() []Exercise {
	return []Exercise{
		// Chest
		ex("cable-flye", "Cable Flye", "Chest", "Cable", 30, false),
		ex("cable-bent-flye", "Cable Bent Flye", "Chest", "Cable", 30, false),
		ex("cable-underhand-flye", "Cable Underhand Flye", "Chest", "Cable", 30, false),
		ex("bench-press-cambered-bar", "Cambered Bar Bench Press", "Chest", "Barbell", 155, true, "Shoulders", "Triceps"),
		ex("deficit-pushup", "Deficit Pushup", "Chest", "Bodyweight", 180, true, "Shoulders", "Triceps"),
		ex("flat-dumbbell-bench-press", "Flat Dumbbell Bench Press", "Chest", "Dumbbell", 70, true, "Shoulders", "Triceps"),
		ex("dumbbell-fly-flat", "Flat Dumbbell Flye", "Chest", "Dumbbell", 40, false),
		ex("flat-dumbbell-press-flye", "Flat Dumbbell Press Flye", "Chest", "Dumbbell", 25, false),
		ex("flat-hammer-machine-press", "Flat Hammer Machine Press", "Chest", "Machine", 100, true, "Shoulders", "Triceps"),
		ex("hammer-machine-chest-press", "Hammer Machine Chest Press", "Chest", "Machine", 100, true, "Shoulders", "Triceps"),
		ex("high-incline-dumbbell-press", "High Incline Dumbbell Press", "Chest", "Dumbbell", 70, true, "Shoulders", "Triceps"),
		ex("incline-dumbbell-flye", "Incline Dumbbell Flye", "Chest", "Dumbbell", 25, false),
		ex("incline-dumbbell-bench-press", "Incline Dumbbell Press", "Chest", "Dumbbell", 70, true, "Shoulders", "Triceps"),
		ex("incline-dumbbell-press-flye", "Incline Dumbbell Press Flye", "Chest", "Dumbbell", 25, false),
		ex("incline-machine-chest-press", "Incline Machine Chest Press", "Chest", "Machine", 100, true, "Shoulders", "Triceps"),
		ex("incline-medium-grip-bench-press", "Incline Medium Grip Bench Press", "Chest", "Barbell", 135, true, "Shoulders", "Triceps"),
		ex("incline-narrow-grip-bench-press", "Incline Narrow Grip Bench Press", "Chest", "Barbell", 135, true, "Shoulders", "Triceps"),
		ex("incline-wide-grip-bench-press", "Incline Wide Grip Bench Press", "Chest", "Barbell", 135, true, "Shoulders", "Triceps"),
		ex("dumbbell-press-low-incline", "Low Incline Dumbbell Press", "Chest", "Dumbbell", 65, true, "Shoulders", "Triceps"),
		ex("machine-chest-press", "Machine Chest Press", "Chest", "Machine", 100, true, "Shoulders", "Triceps"),
		ex("machine-fly", "Machine Flye", "Chest", "Machine", 100, false),
		ex("flat-barbell-bench-press", "Medium Grip Bench Press", "Chest", "Barbell", 185, true, "Triceps", "Shoulders"),
		ex("narrow-pushup", "Narrow Pushup", "Chest", "Bodyweight", 180, true, "Shoulders", "Triceps"),
		ex("close-grip-bench", "Narrow Grip Bench Press", "Chest", "Barbell", 135, true, "Shoulders", "Triceps"),
		ex("pec-deck-flye", "Pec Deck Flye", "Chest", "Machine", 80, false),
		ex("pushup", "Pushup", "Chest", "Bodyweight", 180, true, "Shoulders", "Triceps"),
		ex("smith-machine-bench-press", "Smith Machine Bench Press", "Chest", "Smith Machine", 135, true, "Shoulders", "Triceps"),
		ex("smith-machine-incline-press", "Smith Machine Incline Press", "Chest", "Smith Machine", 135, true, "Shoulders", "Triceps"),
		ex("smith-machine-narrow-grip-bench-press", "Smith Machine Narrow Grip Bench Press", "Chest", "Smith Machine", 135, true, "Shoulders", "Triceps"),
		ex("smith-machine-narrow-grip-incline-press", "Smith Machine Narrow Grip Incline Press", "Chest", "Smith Machine", 135, true, "Shoulders", "Triceps"),
		ex("smith-machine-bench-press-wide", "Smith Machine Wide Grip Bench Press", "Chest", "Smith Machine", 165, true, "Triceps"),
		ex("smith-machine-wide-grip-incline-press", "Smith Machine Wide Grip Incline Press", "Chest", "Smith Machine", 135, true, "Shoulders", "Triceps"),
		ex("wide-grip-bench-press", "Wide Grip Bench Press", "Chest", "Barbell", 135, true, "Shoulders", "Triceps"),

		// Back
		assistedEx("assisted-normal-grip-pullup", "Assisted Normal Grip Pullup", "Back", "Machine", 120, true, "Biceps"),
		assistedEx("assisted-parallel-pullup", "Assisted Parallel Pullup", "Back", "Machine", 120, true, "Biceps"),
		assistedEx("assisted-underhand-pullup", "Assisted Underhand Pullup", "Back", "Machine", 120, true, "Biceps"),
		assistedEx("assisted-wide-grip-pullup", "Assisted Wide Grip Pullup", "Back", "Machine", 120, true, "Biceps"),
		ex("barbell-row", "Barbell Bent Over Row", "Back", "Barbell", 145, true, "Biceps", "Traps"),
		ex("barbell-row-to-chest", "Barbell Row to Chest", "Back", "Barbell", 135, true, "Biceps", "Traps"),
		ex("cambered-bar-row", "Cambered Bar Row", "Back", "Barbell", 135, true, "Biceps", "Traps"),
		ex("chest-supported-row", "Chest Supported Row", "Back", "Machine", 120, true, "Biceps", "Traps"),
		ex("dumbbell-pullover", "Dumbbell Pullover", "Back", "Dumbbell", 25, false, "Biceps"),
		ex("hammer-high-row", "Hammer High Row", "Back", "Machine", 120, true, "Biceps", "Traps"),
		ex("hammer-low-row", "Hammer Low Row", "Back", "Machine", 120, true, "Biceps", "Traps"),
		ex("incline-dumbbell-row", "Incline Dumbbell Row", "Back", "Dumbbell", 50, true, "Biceps", "Traps"),
		ex("inverted-row", "Inverted Row", "Back", "Bodyweight", 180, true, "Biceps", "Traps"),
		ex("machine-chest-supported-row", "Machine Chest Supported Row", "Back", "Machine", 120, true, "Biceps", "Traps"),
		ex("machine-pullover", "Machine Pullover", "Back", "Machine", 80, false, "Biceps"),
		ex("normal-grip-pulldown", "Normal Grip Pulldown", "Back", "Cable", 120, true, "Biceps"),
		ex("pull-up", "Normal Grip Pullup", "Back", "Bodyweight", 180, true, "Biceps"),
		ex("parallel-pulldown", "Parallel Pulldown", "Back", "Cable", 120, true, "Biceps"),
		ex("parallel-grip-pullup", "Parallel Grip Pullup", "Back", "Bodyweight", 180, true, "Biceps"),
		ex("seal-row", "Seal Row", "Back", "Barbell", 135, true, "Biceps", "Traps"),
		ex("seated-cable-row", "Seated Cable Row", "Back", "Cable", 140, true, "Biceps", "Traps"),
		ex("two-arm-dumbbell-row", "Two Arm Dumbbell Row", "Back", "Dumbbell", 50, true, "Biceps", "Traps"),
		ex("single-arm-supported-dumbbell-row", "Single Arm Supported Dumbbell Row", "Back", "Dumbbell", 50, true, "Biceps", "Traps"),
		ex("smith-machine-row", "Smith Machine Row", "Back", "Smith Machine", 135, true, "Biceps", "Traps"),
		ex("straight-arm-pulldown", "Straight Arm Pulldown", "Back", "Cable", 80, false, "Biceps"),
		ex("t-bar-row", "T Bar Row", "Back", "Barbell", 135, true, "Biceps", "Traps"),
		ex("underhand-ez-bar-row", "Underhand EZ Bar Row", "Back", "Barbell", 135, true, "Biceps", "Traps"),
		ex("underhand-pulldown", "Underhand Pulldown", "Back", "Cable", 120, true, "Biceps"),
		ex("lat-pulldown", "Wide Grip Pulldown", "Back", "Cable", 130, true, "Biceps"),
		ex("wide-grip-pullup", "Wide Grip Pullup", "Back", "Bodyweight", 180, true, "Biceps"),
		ex("underhand-pullup", "Underhand Pullup", "Back", "Bodyweight", 180, true, "Biceps"),
		ex("barbell-flexion-row", "Barbell Flexion Row", "Back", "Barbell", 135, true, "Biceps", "Traps"),

		// Shoulders
		ex("barbell-upright-row", "Barbell Upright Row", "Shoulders", "Barbell", 135, true, "Traps", "Biceps"),
		ex("cable-cross-body-lateral-raise", "Cable Cross Body Lateral Raise", "Shoulders", "Cable", 30, false),
		ex("cable-upright-row", "Cable Upright Row", "Shoulders", "Cable", 100, true, "Traps", "Biceps"),
		ex("dumbbell-upright-row", "Dumbbell Upright Row", "Shoulders", "Dumbbell", 45, true, "Traps", "Biceps"),
		ex("dumbbell-lateral-raise", "Lateral Raise", "Shoulders", "Dumbbell", 20, false),
		ex("cable-lateral-raise", "Leaning Cable Lateral Raise", "Shoulders", "Cable", 15, false),
		ex("machine-lateral-raise", "Machine Lateral Raise", "Shoulders", "Machine", 80, false),
		ex("smith-machine-upright-row", "Smith Machine Upright Row", "Shoulders", "Smith Machine", 95, true, "Traps", "Biceps"),
		ex("thumbs-down-lateral-raise", "Thumbs Down Lateral Raise", "Shoulders", "Dumbbell", 20, false),
		ex("top-hold-lateral-raise", "Top Hold Lateral Raise", "Shoulders", "Dumbbell", 20, false),
		ex("rear-delt-fly", "Bent Lateral Raise", "Shoulders", "Dumbbell", 25, false, "Back"),
		ex("cable-cross-body-bent-lateral-raise", "Cable Cross Body Bent Lateral Raise", "Shoulders", "Cable", 30, false),
		ex("cable-rope-facepull", "Cable Rope Facepull", "Shoulders", "Cable", 30, false, "Back"),
		ex("cable-single-arm-rear-delt-raise", "Cable Single Arm Rear Delt Raise", "Shoulders", "Cable", 30, false),
		ex("dumbbell-facepull", "Dumbbell Facepull", "Shoulders", "Dumbbell", 25, false, "Back"),
		ex("incline-dumbbell-facepull", "Incline Dumbbell Facepull", "Shoulders", "Dumbbell", 25, false, "Back"),
		ex("incline-dumbbell-lateral-raise", "Incline Dumbbell Lateral Raise", "Shoulders", "Dumbbell", 25, false),
		ex("kneeling-cable-facepull", "Kneeling Cable Facepull", "Shoulders", "Cable", 30, false, "Back"),
		ex("machine-reverse-flye", "Machine Reverse Flye", "Shoulders", "Machine", 80, false),
		ex("barbell-facepull", "Barbell Facepull", "Shoulders", "Barbell", 60, false, "Back"),
		ex("barbell-front-raise", "Barbell Front Raise", "Shoulders", "Barbell", 45, false),
		ex("cable-underhand-front-raise", "Cable Underhand Front Raise", "Shoulders", "Cable", 30, false),
		ex("dumbbell-front-raise", "Dumbbell Front Raise", "Shoulders", "Dumbbell", 25, false),
		ex("ez-bar-underhand-front-raise", "EZ Bar Underhand Front Raise", "Shoulders", "Barbell", 60, false),
		ex("machine-shoulder-press", "Machine Shoulder Press", "Shoulders", "Machine", 95, true, "Triceps"),
		ex("seated-barbell-overhead-press", "Seated Barbell Shoulder Press", "Shoulders", "Barbell", 100, true, "Triceps"),
		ex("seated-dumbbell-shoulder-press", "Seated Dumbbell Shoulder Press", "Shoulders", "Dumbbell", 45, true, "Triceps"),
		ex("smith-machine-shoulder-press", "Smith Machine Seated Shoulder Press", "Shoulders", "Smith Machine", 95, true, "Triceps"),
		ex("standing-barbell-shoulder-press", "Standing Barbell Shoulder Press", "Shoulders", "Barbell", 135, true, "Triceps"),
		ex("standing-dumbbell-shoulder-press", "Standing Dumbbell Shoulder Press", "Shoulders", "Dumbbell", 45, true, "Triceps"),

		// Triceps
		ex("barbell-triceps-overhead-extension", "Barbell Triceps Overhead Extension", "Triceps", "Barbell", 60, false),
		assistedEx("assisted-dip", "Assisted Dip", "Triceps", "Machine", 150, true, "Chest", "Shoulders"),
		ex("barbell-skullcrusher", "Barbell Skullcrusher", "Triceps", "Barbell", 52.5, false),
		ex("overhead-triceps-extension", "Cable Overhead Triceps Extension", "Triceps", "Cable", 50, false),
		ex("cable-single-arm-pushdown", "Cable Single Arm Pushdown", "Triceps", "Cable", 30, false),
		ex("pushdown", "Cable Triceps Pushdown", "Triceps", "Cable", 77.5, false),
		ex("dip", "Dip", "Triceps", "Bodyweight", 180, true, "Chest", "Shoulders"),
		ex("dumbbell-skullcrusher", "Dumbbell Skullcrusher", "Triceps", "Dumbbell", 25, false),
		ex("ez-bar-overhead-triceps-extension", "EZ Bar Overhead Triceps Extension", "Triceps", "Barbell", 60, false),
		ex("inverted-skullcrusher", "Inverted Skullcrusher", "Triceps", "Bodyweight", 0, false),
		ex("machine-triceps-extension", "Machine Triceps Extension", "Triceps", "Machine", 80, false),
		ex("machine-triceps-pushdown", "Machine Triceps Pushdown", "Triceps", "Machine", 80, false),
		ex("rope-overhead-triceps-extension", "Rope Overhead Triceps Extension", "Triceps", "Cable", 30, false),
		ex("rope-pushdown", "Rope Pushdown", "Triceps", "Cable", 30, false),
		ex("seated-ez-bar-overhead-triceps-extension", "Seated EZ Bar Overhead Triceps Extension", "Triceps", "Barbell", 60, false),
		ex("jm-press", "JM Press", "Triceps", "Barbell", 95, true, "Chest", "Shoulders"),
		ex("seated-barbell-overhead-triceps-extension", "Seated Barbell Overhead Triceps Extension", "Triceps", "Barbell", 60, false),

		// Biceps
		ex("alternating-dumbbell-curl", "Alternating Dumbbell Curl", "Biceps", "Dumbbell", 25, false),
		ex("barbell-curl-narrow-grip", "Barbell Curl Narrow Grip", "Biceps", "Barbell", 60, false),
		ex("barbell-curl", "Barbell Curl Normal Grip", "Biceps", "Barbell", 70, false),
		ex("cable-ez-bar-curl-wide-grip", "Cable EZ Bar Curl Wide Grip", "Biceps", "Cable", 35, false),
		ex("cable-ez-bar-curl", "Cable EZ Bar Curl", "Biceps", "Cable", 35, false),
		ex("dumbbell-single-arm-preacher-curl", "Dumbbell Single Arm Preacher Curl", "Biceps", "Dumbbell", 25, false),
		ex("dumbbell-spider-curl", "Dumbbell Spider Curl", "Biceps", "Dumbbell", 25, false),
		ex("dumbbell-twist-curl", "Dumbbell Twist Curl", "Biceps", "Dumbbell", 25, false),
		ex("ez-bar-curl-narrow-grip", "EZ Bar Curl Narrow Grip", "Biceps", "Barbell", 60, false),
		ex("ez-bar-curl-wide-grip", "EZ Bar Curl Wide Grip", "Biceps", "Barbell", 60, false),
		ex("ez-bar-preacher-curl", "EZ Bar Preacher Curl", "Biceps", "Barbell", 60, false),
		ex("ez-bar-spider-curl", "EZ Bar Spider Curl", "Biceps", "Barbell", 60, false),
		ex("hammer-curl", "Hammer Curl", "Biceps", "Dumbbell", 30, false, "Forearms"),
		ex("incline-dumbbell-curl", "Incline Dumbbell Curl", "Biceps", "Dumbbell", 35, false),
		ex("preacher-curl", "Machine Preacher Curl", "Biceps", "Machine", 32.5, false),
		ex("rope-twist-curl", "Rope Twist Curl", "Biceps", "Cable", 30, false),

		// Quads
		ex("smith-machine-squat", "Feet Forward Smith Squat", "Quads", "Smith Machine", 140, true, "Glutes"),
		ex("front-squat-cross-grip", "Front Squat Cross Grip", "Quads", "Barbell", 135, true, "Glutes"),
		ex("front-squat", "Front Squat", "Quads", "Barbell", 135, true, "Glutes"),
		ex("hack-squat", "Hack Squat", "Quads", "Machine", 230, true, "Glutes"),
		ex("barbell-back-squat", "High Bar Squat", "Quads", "Barbell", 185, true, "Glutes"),
		ex("leg-extension", "Leg Extension", "Quads", "Machine", 210, false),
		ex("leg-press", "Leg Press", "Quads", "Machine", 320, true, "Glutes"),
		ex("narrow-stance-squat", "Narrow Stance Squat", "Quads", "Barbell", 185, true, "Glutes"),
		ex("high-bar-half-squat", "High Bar Half Squat", "Quads", "Barbell", 185, true, "Glutes"),
		ex("high-bar-parallel-squat", "High Bar Parallel Squat", "Quads", "Barbell", 185, true, "Glutes"),
		ex("high-bar-quarter-squat", "High Bar Quarter Squat", "Quads", "Barbell", 185, true, "Glutes"),
		ex("high-bar-third-squat", "High Bar Third Squat", "Quads", "Barbell", 185, true, "Glutes"),
		ex("barbell-split-squat", "Barbell Split Squat", "Quads", "Barbell", 65, true, "Glutes"),
		ex("belt-squat", "Belt Squat", "Quads", "Machine", 150, true, "Glutes"),

		// Glutes
		ex("hip-thrust", "Barbell Hip Thrust", "Glutes", "Barbell", 225, true, "Quads"),
		ex("barbell-walking-lunge", "Barbell Walking Lunge", "Glutes", "Barbell", 50, true, "Quads"),
		ex("cable-pull-through", "Cable Pull Through", "Glutes", "Cable", 120, false, "Hamstrings"),
		ex("deadlift", "Deadlift", "Glutes", "Barbell", 185, true, "Hamstrings", "Back", "Traps"),
		ex("deficit-25s-deadlift", "Deficit 25s Deadlift", "Glutes", "Barbell", 185, true, "Hamstrings", "Back", "Traps"),
		ex("deficit-deadlift", "Deficit Deadlift", "Glutes", "Barbell", 185, true, "Hamstrings", "Back", "Traps"),
		ex("dumbbell-walking-lunge", "Dumbbell Walking Lunge", "Glutes", "Dumbbell", 50, true, "Quads"),
		ex("machine-glute-kickback", "Machine Glute Kickback", "Glutes", "Machine", 80, false),
		ex("machine-hip-thrust", "Machine Hip Thrust", "Glutes", "Machine", 150, true, "Quads"),
		ex("reverse-lunge", "Reverse Lunge", "Glutes", "Bodyweight", 180, true, "Quads"),
		ex("single-leg-hip-thrust", "Single Leg Hip Thrust", "Glutes", "Bodyweight", 180, true, "Quads"),
		ex("split-squat", "Split Squat", "Glutes", "Bodyweight", 180, true, "Quads"),
		ex("sumo-deadlift", "Sumo Deadlift", "Glutes", "Barbell", 185, true, "Hamstrings", "Back", "Traps"),
		ex("sumo-deficit-deadlift", "Sumo Deficit Deadlift", "Glutes", "Barbell", 185, true, "Hamstrings", "Back", "Traps"),
		ex("sumo-squat", "Sumo Squat", "Glutes", "Barbell", 185, true, "Quads"),
		ex("trap-bar-deadlift", "Trap Bar Deadlift", "Glutes", "Barbell", 185, true, "Hamstrings", "Back", "Traps"),
		ex("db-reverse-lunge", "DB Reverse Lunge", "Glutes", "Dumbbell", 50, true, "Quads"),
		ex("bulgarian-split-squat", "DB Split Squat", "Glutes", "Dumbbell", 50, true, "Quads"),
		ex("single-leg-db-hip-thrust", "Single Leg DB Hip Thrust", "Glutes", "Dumbbell", 50, true, "Quads"),
		ex("deadlift-from-8-inch-blocks", "Deadlift from 8 Inch Blocks", "Glutes", "Barbell", 185, true, "Hamstrings", "Back", "Traps"),
		ex("deadlift-from-12-inch-blocks", "Deadlift from 12 Inch Blocks", "Glutes", "Barbell", 185, true, "Hamstrings", "Back", "Traps"),
		ex("deadlift-from-4-inch-blocks", "Deadlift from 4 Inch Blocks", "Glutes", "Barbell", 185, true, "Hamstrings", "Back", "Traps"),
		ex("wide-stance-belt-squat", "Wide Stance Belt Squat", "Glutes", "Machine", 150, true, "Quads"),

		// Hamstrings
		ex("45-degree-back-raise", "45 Degree Back Raise", "Hamstrings", "Bodyweight", 0, false),
		ex("dumbbell-stiff-legged-deadlift", "Dumbbell Stiff Legged Deadlift", "Hamstrings", "Dumbbell", 50, true, "Glutes", "Back", "Traps"),
		ex("glute-ham-raise", "Glute Ham Raise", "Hamstrings", "Bodyweight", 0, false),
		ex("high-bar-good-morning", "High Bar Good Morning", "Hamstrings", "Barbell", 135, true, "Glutes", "Back"),
		ex("low-bar-good-morning", "Low Bar Good Morning", "Hamstrings", "Barbell", 135, true, "Glutes", "Back"),
		ex("lying-leg-curl", "Lying Leg Curl", "Hamstrings", "Machine", 100, false),
		ex("seated-leg-curl", "Seated Leg Curl", "Hamstrings", "Machine", 120, false),
		ex("single-leg-leg-curl", "Single Leg Leg Curl", "Hamstrings", "Machine", 80, false),
		ex("rdl", "Stiff Legged Deadlift", "Hamstrings", "Barbell", 185, true, "Glutes", "Back", "Traps"),
		ex("stiff-legged-deadlift-from-12-inch-blocks", "Stiff-Legged Deadlift from 12 Inch Blocks", "Hamstrings", "Barbell", 185, true, "Glutes", "Back", "Traps"),
		ex("stiff-legged-deadlift-from-4-inch-blocks", "Stiff Legged Deadlift from 4 Inch Blocks", "Hamstrings", "Barbell", 185, true, "Glutes", "Back", "Traps"),
		ex("stiff-legged-deadlift-from-8-inch-blocks", "Stiff Legged Deadlift from 8 Inch Blocks", "Hamstrings", "Barbell", 185, true, "Glutes", "Back", "Traps"),

		// Calves
		ex("calf-machine", "Calf Machine", "Calves", "Machine", 320, false),
		ex("leg-press-calves", "Leg Press Calves", "Calves", "Machine", 80, false),
		ex("single-leg-stair-calves", "Single Leg Stair Calves", "Calves", "Bodyweight", 0, false),
		ex("smith-machine-calves", "Smith Machine Calves", "Calves", "Smith Machine", 60, false),
		ex("standing-bodyweight-calf-raises", "Stair Calves", "Calves", "Bodyweight", 130, false),

		// Traps
		ex("barbell-bent-shrug", "Barbell Bent Shrug", "Traps", "Barbell", 60, false),
		ex("barbell-shrug", "Barbell Shrug", "Traps", "Barbell", 60, false),
		ex("cable-bent-shrug", "Cable Bent Shrug", "Traps", "Cable", 30, false),
		ex("cable-shrug", "Cable Shrug", "Traps", "Cable", 120, false),
		ex("cable-side-shrug", "Cable Side Shrug", "Traps", "Cable", 30, false),
		ex("cable-single-arm-side-shrug", "Cable Single Arm Side Shrug", "Traps", "Cable", 30, false),
		ex("dumbbell-bent-shrug", "Dumbbell Bent Shrug", "Traps", "Dumbbell", 25, false),
		ex("dumbbell-lean-shrug", "Dumbbell Lean Shrug", "Traps", "Dumbbell", 25, false),
		ex("dumbbell-shrug", "Dumbbell Shrug", "Traps", "Dumbbell", 80, false),
		ex("seated-dumbbell-shrug", "Seated Dumbbell Shrug", "Traps", "Dumbbell", 25, false),

		// Forearms
		ex("cable-wrist-curl", "Cable Wrist Curl", "Forearms", "Cable", 30, false),
		ex("dumbbell-bench-wrist-curl", "Dumbbell Bench Wrist Curl", "Forearms", "Dumbbell", 25, false),
		ex("dumbbell-wrist-curl", "Dumbbell Standing Wrist Curl", "Forearms", "Dumbbell", 32.5, false),
		ex("barbell-wrist-curl", "Barbell Standing Wrist Curl", "Forearms", "Barbell", 80, false),

		// Abs
		ex("hanging-knee-raise", "Hanging Knee Raise", "Abs", "Bodyweight", 0, false),
		ex("hanging-leg-raise", "Hanging Straight Leg Raise", "Abs", "Bodyweight", 0, false),
		ex("machine-ab-push", "Machine Crunch", "Abs", "Machine", 100, false),
		ex("modified-candlestick", "Modified Candlestick", "Abs", "Bodyweight", 0, false),
		ex("reaching-situp", "Reaching Situp", "Abs", "Bodyweight", 0, false),
		ex("cable-crunch", "Rope Crunch", "Abs", "Cable", 110, false),
		ex("slant-board-situp", "Slant Board Situp", "Abs", "Bodyweight", 0, false),
		ex("v-up", "V-Up", "Abs", "Bodyweight", 0, false),
		ex("front-plank-with-limb-raises", "Front Plank with Limb Raises", "Abs", "Bodyweight", 0, false),
		ex("front-plank", "Front Plank", "Abs", "Bodyweight", 0, false),
		ex("hollow-body-hold", "Hollow Body Hold", "Abs", "Bodyweight", 0, false),
		ex("side-plank-with-limb-raises", "Side Plank with Limb Raises", "Abs", "Bodyweight", 0, false),
		ex("side-plank", "Side Plank", "Abs", "Bodyweight", 0, false),
	}
}

var builtinVideoURLs = map[string]string{
	// Chest
	"cable-flye":                              "https://www.youtube.com/watch?v=4mfLHnFL0Uw",
	"cable-bent-flye":                         "https://www.youtube.com/watch?v=Cj6P91eFXkM",
	"cable-underhand-flye":                    "https://www.youtube.com/watch?v=e_8HLu59-to",
	"bench-press-cambered-bar":                "https://www.youtube.com/watch?v=_9VlfuYYC7w",
	"deficit-pushup":                          "https://www.youtube.com/watch?v=gmNlqsE3Onc",
	"flat-dumbbell-bench-press":               "https://www.youtube.com/watch?v=YQ2s_Y7g5Qk",
	"dumbbell-fly-flat":                       "https://www.youtube.com/watch?v=JFm8KbhjibM",
	"flat-dumbbell-press-flye":                "https://www.youtube.com/watch?v=BhlL-esnitU",
	"flat-hammer-machine-press":               "https://www.youtube.com/watch?v=aV1U_mK3XOs",
	"hammer-machine-chest-press":              "https://www.youtube.com/watch?v=0Wa9CfRXUkA",
	"high-incline-dumbbell-press":             "https://www.youtube.com/watch?v=GFYrRBoov3w",
	"incline-dumbbell-flye":                   "https://www.youtube.com/watch?v=8oR5hBwbIBc",
	"incline-dumbbell-bench-press":            "https://www.youtube.com/watch?v=5CECBjd7HLQ",
	"incline-dumbbell-press-flye":             "https://www.youtube.com/watch?v=lTfiohnjbyM",
	"incline-machine-chest-press":             "https://www.youtube.com/watch?v=TrTSvn5-MTk",
	"incline-medium-grip-bench-press":         "https://www.youtube.com/watch?v=lJ2o89kcnxY",
	"incline-narrow-grip-bench-press":         "https://www.youtube.com/watch?v=Zfi0KcIJi6c",
	"incline-wide-grip-bench-press":           "https://www.youtube.com/watch?v=FxQ0XEoFYQk",
	"dumbbell-press-low-incline":              "https://www.youtube.com/watch?v=B09ZkYsnKko",
	"machine-chest-press":                     "https://www.youtube.com/watch?v=NwzUje3z0qY",
	"machine-fly":                             "https://www.youtube.com/watch?v=FDay9wFe5uE",
	"flat-barbell-bench-press":                "https://www.youtube.com/watch?v=gMgvBspQ9lk",
	"narrow-pushup":                           "https://www.youtube.com/watch?v=Lz1aFtuNvEQ",
	"close-grip-bench":                        "https://www.youtube.com/watch?v=FiQUzPtS90E",
	"pec-deck-flye":                           "https://www.youtube.com/watch?v=O-OBCfyh9Fw",
	"pushup":                                  "https://www.youtube.com/watch?v=mm6_WcoCVTA",
	"smith-machine-bench-press":               "https://www.youtube.com/watch?v=O5viuEPDXKY",
	"smith-machine-incline-press":             "https://www.youtube.com/watch?v=8urE8Z8AMQ4",
	"smith-machine-narrow-grip-bench-press":   "https://www.youtube.com/watch?v=qf_FTh3QyYs",
	"smith-machine-narrow-grip-incline-press": "https://www.youtube.com/watch?v=PYijbpxFAv8",
	"smith-machine-bench-press-wide":          "https://www.youtube.com/watch?v=AK0ycfB_kYo",
	"smith-machine-wide-grip-incline-press":   "https://www.youtube.com/watch?v=SHL81neluiI",
	"wide-grip-bench-press":                   "https://www.youtube.com/watch?v=EeE3f4VWFDo",

	// Back
	"assisted-normal-grip-pullup":       "https://www.youtube.com/watch?v=8ygapPMYK1I",
	"assisted-parallel-pullup":          "https://www.youtube.com/watch?v=GdsRZAeeDUc",
	"assisted-underhand-pullup":         "https://www.youtube.com/watch?v=L4ChTwrXTjc",
	"assisted-wide-grip-pullup":         "https://www.youtube.com/watch?v=0tiC6RUZL8Y",
	"barbell-row":                       "https://www.youtube.com/watch?v=6FZHJGzMFEc",
	"barbell-row-to-chest":              "https://www.youtube.com/watch?v=UPGuwx7GQ9s",
	"cambered-bar-row":                  "https://www.youtube.com/watch?v=jiowkUMomlw",
	"chest-supported-row":               "https://www.youtube.com/watch?v=0UBRfiO4zDs",
	"dumbbell-pullover":                 "https://www.youtube.com/watch?v=jQjWlIwG4sI",
	"hammer-high-row":                   "https://www.youtube.com/watch?v=gg5hwJuv6KI",
	"hammer-low-row":                    "https://www.youtube.com/watch?v=opjbouBmUWg",
	"incline-dumbbell-row":              "https://www.youtube.com/watch?v=tZUYS7X50so",
	"inverted-row":                      "https://www.youtube.com/watch?v=KOaCM1HMwU0",
	"machine-chest-supported-row":       "https://www.youtube.com/watch?v=_FrrYQxA6kc",
	"machine-pullover":                  "https://www.youtube.com/watch?v=oxpAl14EYyc",
	"normal-grip-pulldown":              "https://www.youtube.com/watch?v=EUIri47Epcg",
	"pull-up":                           "https://www.youtube.com/watch?v=iWpoegdfgtc",
	"parallel-pulldown":                 "https://www.youtube.com/watch?v=--utaPT7XYQ",
	"parallel-grip-pullup":              "https://www.youtube.com/watch?v=XWt6FQAK5wM",
	"seal-row":                          "https://www.youtube.com/watch?v=4H2ItXwUTp8",
	"seated-cable-row":                  "https://www.youtube.com/watch?v=UCXxvVItLoM",
	"two-arm-dumbbell-row":              "https://www.youtube.com/watch?v=5PoEksoJNaw",
	"single-arm-supported-dumbbell-row": "https://www.youtube.com/watch?v=DMo3HJoawrU",
	"smith-machine-row":                 "https://www.youtube.com/watch?v=3QcJggd_L24",
	"straight-arm-pulldown":             "https://www.youtube.com/watch?v=G9uNaXGTJ4w",
	"t-bar-row":                         "https://www.youtube.com/watch?v=yPis7nlbqdY",
	"underhand-ez-bar-row":              "https://www.youtube.com/watch?v=H260SUUyJBM",
	"underhand-pulldown":                "https://www.youtube.com/watch?v=VprlTxpB1rk",
	"lat-pulldown":                      "https://www.youtube.com/watch?v=YCKPD4BSD2E",
	"wide-grip-pullup":                  "https://www.youtube.com/watch?v=GRgWPT9XSQQ",
	"underhand-pullup":                  "https://www.youtube.com/watch?v=9JC1EwqezGY",
	"barbell-flexion-row":               "https://www.youtube.com/watch?v=Lt3d1UKq7RQ",

	// Shoulders
	"barbell-upright-row":                 "https://www.youtube.com/watch?v=um3VVzqunPU",
	"cable-cross-body-lateral-raise":      "https://www.youtube.com/watch?v=2OMbdPF7mz4",
	"cable-upright-row":                   "https://www.youtube.com/watch?v=qr3ziolhjvQ",
	"dumbbell-upright-row":                "https://www.youtube.com/watch?v=Ub6QruNKfbY",
	"dumbbell-lateral-raise":              "https://www.youtube.com/watch?v=OuG1smZTsQQ",
	"cable-lateral-raise":                 "https://www.youtube.com/watch?v=lq7eLC30b9w",
	"machine-lateral-raise":               "https://www.youtube.com/watch?v=0o07iGKUarI",
	"smith-machine-upright-row":           "https://www.youtube.com/watch?v=QIpa-9dtkgA",
	"thumbs-down-lateral-raise":           "https://www.youtube.com/watch?v=D1f7d1OcobY",
	"top-hold-lateral-raise":              "https://www.youtube.com/watch?v=SKf8wHlIFX0",
	"rear-delt-fly":                       "https://www.youtube.com/watch?v=34gVHrkaiz0",
	"cable-cross-body-bent-lateral-raise": "https://www.youtube.com/watch?v=f0g5NkYiWUY",
	"cable-rope-facepull":                 "https://www.youtube.com/watch?v=-MODnZdnmAQ",
	"cable-single-arm-rear-delt-raise":    "https://www.youtube.com/watch?v=qz1OLup4W_M",
	"dumbbell-facepull":                   "https://www.youtube.com/watch?v=nzTY7j9ocR8",
	"incline-dumbbell-facepull":           "https://www.youtube.com/watch?v=90cE3rCLtmo",
	"incline-dumbbell-lateral-raise":      "https://www.youtube.com/watch?v=z3PRz2aVA10",
	"kneeling-cable-facepull":             "https://www.youtube.com/watch?v=8CGMuud1ANw",
	"machine-reverse-flye":                "https://www.youtube.com/watch?v=5YK4bgzXDp0",
	"barbell-facepull":                    "https://www.youtube.com/watch?v=hPWYuhJMUhU",
	"barbell-front-raise":                 "https://www.youtube.com/watch?v=_ikCPws1mbE",
	"cable-underhand-front-raise":         "https://www.youtube.com/watch?v=yIoAcMD3jcE",
	"dumbbell-front-raise":                "https://www.youtube.com/watch?v=hRJ6tR5-if0",
	"ez-bar-underhand-front-raise":        "https://www.youtube.com/watch?v=87pZAbYjXc4",
	"machine-shoulder-press":              "https://www.youtube.com/watch?v=WvLMauqrnK8",
	"seated-barbell-overhead-press":       "https://www.youtube.com/watch?v=IuzRCN6eG6Y",
	"seated-dumbbell-shoulder-press":      "https://www.youtube.com/watch?v=HzIiNhHhhtA",
	"smith-machine-shoulder-press":        "https://www.youtube.com/watch?v=OLqZDUUD2b0",
	"standing-barbell-shoulder-press":     "https://www.youtube.com/watch?v=G2qpTG1Eh40",
	"standing-dumbbell-shoulder-press":    "https://www.youtube.com/watch?v=Raemd3qWgJc",

	// Triceps
	"barbell-triceps-overhead-extension":        "https://www.youtube.com/watch?v=q5X9thiKofE",
	"assisted-dip":                              "https://www.youtube.com/watch?v=yZ83t4mrPrI",
	"barbell-skullcrusher":                      "https://www.youtube.com/watch?v=l3rHYPtMUo8",
	"overhead-triceps-extension":                "https://www.youtube.com/watch?v=1u18yJELsh0",
	"cable-single-arm-pushdown":                 "https://www.youtube.com/watch?v=Cp_bShvMY4c",
	"pushdown":                                  "https://www.youtube.com/watch?v=6Fzep104f0s",
	"dip":                                       "https://www.youtube.com/watch?v=4LA1kF7yCGo",
	"dumbbell-skullcrusher":                     "https://www.youtube.com/watch?v=jPjhQ2hsAds",
	"ez-bar-overhead-triceps-extension":         "https://www.youtube.com/watch?v=IdZ7HXnatko",
	"inverted-skullcrusher":                     "https://www.youtube.com/watch?v=1lrjpLuXH4w",
	"machine-triceps-extension":                 "https://www.youtube.com/watch?v=Bx8ga1BLHLE",
	"machine-triceps-pushdown":                  "https://www.youtube.com/watch?v=OChuGyCSC7U",
	"rope-overhead-triceps-extension":           "https://www.youtube.com/watch?v=kqidUIf1eJE",
	"rope-pushdown":                             "https://www.youtube.com/watch?v=-xa-6cQaZKY",
	"seated-ez-bar-overhead-triceps-extension":  "https://www.youtube.com/watch?v=gcRZqG8t44c",
	"jm-press":                                  "https://www.youtube.com/watch?v=Tih5iHyELsE",
	"seated-barbell-overhead-triceps-extension": "https://www.youtube.com/watch?v=ktU2H0DDmwk",

	// Biceps
	"alternating-dumbbell-curl":         "https://www.youtube.com/watch?v=iixND1P2lik",
	"barbell-curl-narrow-grip":          "https://www.youtube.com/watch?v=pUS6HBQjRmc",
	"barbell-curl":                      "https://www.youtube.com/watch?v=JnLFSFurrqQ",
	"cable-ez-bar-curl-wide-grip":       "https://www.youtube.com/watch?v=yuozln3CC94",
	"cable-ez-bar-curl":                 "https://www.youtube.com/watch?v=opFVuRi_3b8",
	"dumbbell-single-arm-preacher-curl": "https://www.youtube.com/watch?v=fuK3nFvwgXk",
	"dumbbell-spider-curl":              "https://www.youtube.com/watch?v=ke2shAeQ0O8",
	"dumbbell-twist-curl":               "https://www.youtube.com/watch?v=tRXw8HQ7-oA",
	"ez-bar-curl-narrow-grip":           "https://www.youtube.com/watch?v=cdmnvo3augg",
	"ez-bar-curl-wide-grip":             "https://www.youtube.com/watch?v=EK747VC37yE",
	"ez-bar-preacher-curl":              "https://www.youtube.com/watch?v=sxA__DoLsgo",
	"ez-bar-spider-curl":                "https://www.youtube.com/watch?v=WG3vdcq__I0",
	"hammer-curl":                       "https://www.youtube.com/watch?v=XOEL4MgekYE",
	"incline-dumbbell-curl":             "https://www.youtube.com/watch?v=aTYlqC_JacQ",
	"preacher-curl":                     "https://www.youtube.com/watch?v=Ja6ZlIDONac",
	"rope-twist-curl":                   "https://www.youtube.com/watch?v=2CDKTFFp5fA",

	// Quads
	"smith-machine-squat":     "https://www.youtube.com/watch?v=-eO_VydErV0",
	"front-squat-cross-grip":  "https://www.youtube.com/watch?v=0DQvn2qsOG4",
	"front-squat":             "https://www.youtube.com/watch?v=HHxNbhP16UE",
	"hack-squat":              "https://www.youtube.com/watch?v=rYgNArpwE7E",
	"barbell-back-squat":      "https://www.youtube.com/watch?v=i7J5h7BJ07g",
	"leg-extension":           "https://www.youtube.com/watch?v=m0FOpMEgero",
	"leg-press":               "https://www.youtube.com/watch?v=yZmx_Ac3880",
	"narrow-stance-squat":     "https://www.youtube.com/watch?v=1IIPcUCKxcE",
	"high-bar-half-squat":     "https://www.youtube.com/watch?v=dDHLBiswGNA",
	"high-bar-parallel-squat": "https://www.youtube.com/watch?v=8w94JRax4yg",
	"high-bar-quarter-squat":  "https://www.youtube.com/watch?v=q3mO8UssOWQ",
	"high-bar-third-squat":    "https://www.youtube.com/watch?v=ZNZfURzjrnM",
	"barbell-split-squat":     "https://www.youtube.com/watch?v=VfsPxffCAd0",
	"belt-squat":              "https://www.youtube.com/watch?v=L__-j2v_LPM",

	// Glutes
	"hip-thrust":                   "https://www.youtube.com/watch?v=EF7jXP17DPE",
	"barbell-walking-lunge":        "https://www.youtube.com/watch?v=_meXEWq5MOQ",
	"cable-pull-through":           "https://www.youtube.com/watch?v=pv8e6OSyETE",
	"deadlift":                     "https://www.youtube.com/watch?v=AweC3UaM14o",
	"deficit-25s-deadlift":         "https://www.youtube.com/watch?v=kvWcDHH62j0",
	"deficit-deadlift":             "https://www.youtube.com/watch?v=X-uKkAukJVA",
	"dumbbell-walking-lunge":       "https://www.youtube.com/watch?v=eFWCn5iEbTU",
	"machine-glute-kickback":       "https://www.youtube.com/watch?v=NLDBFtSNhqg",
	"machine-hip-thrust":           "https://www.youtube.com/watch?v=ZSPmIyX9RZs",
	"reverse-lunge":                "https://www.youtube.com/watch?v=TQfhY5oJ_Sc",
	"single-leg-hip-thrust":        "https://www.youtube.com/watch?v=lzDgRRuBdqY",
	"split-squat":                  "https://www.youtube.com/watch?v=jNihW0WDIL4",
	"sumo-deadlift":                "https://www.youtube.com/watch?v=pfSMst14EFk",
	"sumo-deficit-deadlift":        "https://www.youtube.com/watch?v=bnYekgCKfv0",
	"sumo-squat":                   "https://www.youtube.com/watch?v=4eDJa5MnAmY",
	"trap-bar-deadlift":            "https://www.youtube.com/watch?v=v709aJKv-gM",
	"db-reverse-lunge":             "https://www.youtube.com/watch?v=D-c2CWwEweo",
	"bulgarian-split-squat":        "https://www.youtube.com/watch?v=pjAewD4LxXs",
	"single-leg-db-hip-thrust":     "https://www.youtube.com/watch?v=CSXVj047Ss4",
	"deadlift-from-8-inch-blocks":  "https://www.youtube.com/watch?v=0Dq4XibjBWU",
	"deadlift-from-12-inch-blocks": "https://www.youtube.com/watch?v=Db5iv-hi1ik",
	"deadlift-from-4-inch-blocks":  "https://www.youtube.com/watch?v=-cf8izxkSCM",
	"wide-stance-belt-squat":       "https://www.youtube.com/watch?v=LU2GYsqkgAQ",

	// Hamstrings
	"45-degree-back-raise":                      "https://www.youtube.com/watch?v=5_ejbGfdAQE",
	"dumbbell-stiff-legged-deadlift":            "https://www.youtube.com/watch?v=cYKYGwcg0U8",
	"glute-ham-raise":                           "https://www.youtube.com/watch?v=SBGYSfoqyfU",
	"high-bar-good-morning":                     "https://www.youtube.com/watch?v=dEJ0FTm-CEk",
	"low-bar-good-morning":                      "https://www.youtube.com/watch?v=mnxn-7SO9Ks",
	"lying-leg-curl":                            "https://www.youtube.com/watch?v=n5WDXD_mpVY",
	"seated-leg-curl":                           "https://www.youtube.com/watch?v=Orxowest56U",
	"single-leg-leg-curl":                       "https://www.youtube.com/watch?v=N6FVnaasdq0",
	"rdl":                                       "https://www.youtube.com/watch?v=CN_7cz3P-1U",
	"stiff-legged-deadlift-from-12-inch-blocks": "https://www.youtube.com/watch?v=nYi-rVXnRD0",
	"stiff-legged-deadlift-from-4-inch-blocks":  "https://www.youtube.com/watch?v=P-RWTcby_G4",
	"stiff-legged-deadlift-from-8-inch-blocks":  "https://www.youtube.com/watch?v=nQQ30A-R25M",

	// Calves
	"calf-machine":                    "https://www.youtube.com/watch?v=N3awlEyTY98",
	"leg-press-calves":                "https://www.youtube.com/watch?v=KxEYX_cuesM",
	"single-leg-stair-calves":         "https://www.youtube.com/watch?v=_gEx2ijsmNM",
	"smith-machine-calves":            "https://www.youtube.com/watch?v=hh5516HCu4k",
	"standing-bodyweight-calf-raises": "https://www.youtube.com/watch?v=__qfDhdByMY",

	// Traps
	"barbell-bent-shrug":          "https://www.youtube.com/watch?v=d9daNDIXtK8",
	"barbell-shrug":               "https://www.youtube.com/watch?v=M_MjF5Nm_h4",
	"cable-bent-shrug":            "https://www.youtube.com/watch?v=nOn_Bz0zrwQ",
	"cable-shrug":                 "https://www.youtube.com/watch?v=YykmcX2b-LY",
	"cable-side-shrug":            "https://www.youtube.com/watch?v=2zaT3WAgZi0",
	"cable-single-arm-side-shrug": "https://www.youtube.com/watch?v=BeIcUXQ3RDc",
	"dumbbell-bent-shrug":         "https://www.youtube.com/watch?v=5z7ZtboxbBY",
	"dumbbell-lean-shrug":         "https://www.youtube.com/watch?v=GH_l85Ky3vA",
	"dumbbell-shrug":              "https://www.youtube.com/watch?v=_t3lrPI6Ns4",
	"seated-dumbbell-shrug":       "https://www.youtube.com/watch?v=zgToz5FiI-E",

	// Forearms
	"cable-wrist-curl":          "https://www.youtube.com/watch?v=WVAaKJvToe0",
	"dumbbell-bench-wrist-curl": "https://www.youtube.com/watch?v=2wPpcJBe03o",
	"dumbbell-wrist-curl":       "https://www.youtube.com/watch?v=iQ4JjOK73PE",
	"barbell-wrist-curl":        "https://www.youtube.com/watch?v=lfQR7oVS8eo",

	// Abs
	"hanging-knee-raise":           "https://www.youtube.com/watch?v=RD_A-Z15ER4",
	"hanging-leg-raise":            "https://www.youtube.com/watch?v=7FwGZ8qY5OU",
	"machine-ab-push":              "https://www.youtube.com/watch?v=-OUSBPnHvsQ",
	"modified-candlestick":         "https://www.youtube.com/watch?v=T_X5rb3G5lk",
	"reaching-situp":               "https://www.youtube.com/watch?v=pXg8qppif7I",
	"cable-crunch":                 "https://www.youtube.com/watch?v=6GMKPQVERzw",
	"slant-board-situp":            "https://www.youtube.com/watch?v=DAnTf16NcT0",
	"v-up":                         "https://www.youtube.com/watch?v=BIOM5eSsJ_8",
	"front-plank-with-limb-raises": "https://www.youtube.com/watch?v=DrRSNSidnQc",
	"front-plank":                  "https://www.youtube.com/watch?v=Ff4_A3y7JR0",
	"hollow-body-hold":             "https://www.youtube.com/watch?v=eJh4JmC80Q8",
	"side-plank-with-limb-raises":  "https://www.youtube.com/watch?v=rNDhOJjF8TI",
	"side-plank":                   "https://www.youtube.com/watch?v=KzEakx0Oja8",
}

var (
	builtinExercises    = buildBuiltinExercises()
	builtinExerciseByID = func() map[string]Exercise {
		m := make(map[string]Exercise, len(builtinExercises))
		for _, e := range builtinExercises {
			m[e.ID] = e
		}
		return m
	}()
	builtinExerciseByName = func() map[string]Exercise {
		m := make(map[string]Exercise, len(builtinExercises))
		for _, e := range builtinExercises {
			m[strings.ToLower(e.Name)] = e
		}
		return m
	}()
)

func BuiltinExercises() []Exercise { return builtinExercises }

var MuscleGroups = []string{"Chest", "Back", "Triceps", "Biceps", "Shoulders", "Quads", "Glutes", "Hamstrings", "Calves", "Traps", "Forearms", "Abs"}

var DayNames = []string{"Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"}

func mg(muscle string, secondary bool, exerciseID string, sets int) TemplateMuscleGroup {
	group := TemplateMuscleGroup{Muscle: muscle, Secondary: secondary, ExerciseID: exerciseID, Sets: sets}
	if ex, ok := builtinExerciseByID[exerciseID]; ok {
		group.ExerciseName = ex.Name
	}
	return group
}

// mgm is like mg but flags the exercise as maintenance work: its weight and
// RIR targets stay fixed for the whole mesocycle instead of ramping.
func mgm(muscle string, exerciseID string, sets int) TemplateMuscleGroup {
	group := TemplateMuscleGroup{Muscle: muscle, ExerciseID: exerciseID, Sets: sets, Maintenance: true}
	if ex, ok := builtinExerciseByID[exerciseID]; ok {
		group.ExerciseName = ex.Name
	}
	return group
}

func dayNamesForCount(count int) []string {
	if count == 4 {
		return []string{"Monday", "Tuesday", "Thursday", "Friday"}
	}
	return DayNames
}

func makeDays(count int, groupsPerDay func(day int) []TemplateMuscleGroup, labels []string) []TemplateDay {
	days := make([]TemplateDay, 0, count)
	names := dayNamesForCount(count)
	for i := 0; i < count; i++ {
		name := names[i%len(names)]
		label := ""
		if i < len(labels) {
			label = labels[i]
		}
		days = append(days, TemplateDay{
			ID:           "day-" + strings.ToLower(name),
			Name:         name,
			Label:        label,
			MuscleGroups: groupsPerDay(i),
		})
	}
	return days
}

// buildBuiltinTemplates constructs bundled workout templates once.
func buildBuiltinTemplates() []Template {
	pushA := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Chest", false, "flat-barbell-bench-press", 2),
			mg("Triceps", false, "pushdown", 2),
			mg("Chest", false, "incline-machine-chest-press", 2),
			mg("Shoulders", false, "seated-barbell-overhead-press", 2),
			mg("Chest", false, "cable-flye", 2),
		}
	}
	pushB := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Chest", false, "incline-dumbbell-bench-press", 2),
			mg("Chest", false, "dumbbell-fly-flat", 2),
			mg("Chest", false, "pushup", 2),
			mg("Shoulders", false, "dumbbell-lateral-raise", 2),
			mg("Triceps", false, "overhead-triceps-extension", 2),
		}
	}
	pullA := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Back", false, "pull-up", 2),
			mg("Back", false, "straight-arm-pulldown", 2),
			mg("Back", false, "machine-chest-supported-row", 2),
			mg("Biceps", false, "cable-ez-bar-curl", 2),
			mg("Forearms", false, "dumbbell-wrist-curl", 2),
		}
	}
	pullB := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Back", false, "barbell-row", 2),
			mg("Biceps", false, "barbell-curl", 2),
			mg("Back", false, "lat-pulldown", 2),
			mg("Traps", false, "dumbbell-shrug", 2),
			mg("Forearms", false, "barbell-wrist-curl", 2),
		}
	}
	// Leg days mirror the 4-day PPL's legs with abs added: after the calves
	// on day A, before them on day B.
	legsA := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Hamstrings", false, "rdl", 2),
			mg("Glutes", false, "bulgarian-split-squat", 2),
			mg("Quads", false, "leg-press", 2),
			mg("Calves", false, "calf-machine", 2),
			mg("Abs", false, "cable-crunch", 2),
		}
	}
	legsB := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Quads", false, "barbell-back-squat", 2),
			mg("Glutes", false, "hip-thrust", 2),
			mg("Hamstrings", false, "seated-leg-curl", 2),
			mg("Abs", false, "hanging-leg-raise", 2),
			mg("Calves", false, "standing-bodyweight-calf-raises", 2),
		}
	}
	fullBody2A := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Chest", false, "flat-barbell-bench-press", 2),
			mg("Triceps", false, "pushdown", 2),
			mg("Shoulders", false, "seated-barbell-overhead-press", 2),
			mg("Back", false, "lat-pulldown", 2),
			mg("Hamstrings", false, "rdl", 2),
			mg("Quads", false, "leg-press", 2),
		}
	}
	fullBody2B := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Quads", false, "barbell-back-squat", 2),
			mg("Hamstrings", false, "seated-leg-curl", 2),
			mg("Calves", false, "calf-machine", 2),
			mg("Back", false, "barbell-row", 2),
			mg("Biceps", false, "barbell-curl", 2),
			mg("Chest", false, "incline-dumbbell-bench-press", 2),
		}
	}
	ppl4PushA := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Chest", false, "flat-barbell-bench-press", 2),
			mg("Triceps", false, "pushdown", 2),
			mg("Shoulders", false, "seated-barbell-overhead-press", 2),
		}
	}
	ppl4PullA := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Back", false, "pull-up", 2),
			mg("Biceps", false, "barbell-curl", 2),
			mg("Forearms", false, "dumbbell-wrist-curl", 2),
		}
	}
	ppl4LegsA := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Hamstrings", false, "rdl", 2),
			mg("Glutes", false, "bulgarian-split-squat", 2),
			mg("Quads", false, "leg-press", 2),
			mg("Calves", false, "calf-machine", 2),
		}
	}
	ppl4PushB := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Chest", false, "incline-dumbbell-bench-press", 2),
			mg("Shoulders", false, "dumbbell-lateral-raise", 2),
			mg("Triceps", false, "overhead-triceps-extension", 2),
		}
	}
	ppl4PullB := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Back", false, "barbell-row", 2),
			mg("Biceps", false, "incline-dumbbell-curl", 2),
			mg("Forearms", false, "barbell-wrist-curl", 2),
		}
	}
	ppl4LegsB := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Quads", false, "barbell-back-squat", 2),
			mg("Glutes", false, "hip-thrust", 2),
			mg("Hamstrings", false, "seated-leg-curl", 2),
			mg("Calves", false, "standing-bodyweight-calf-raises", 2),
		}
	}
	// Four training days, six workouts: push + pull paired on Monday and
	// Thursday, legs alone on Tuesday and Friday.
	ppl4 := []TemplateDay{
		{ID: "day-monday-push", Name: "Monday", Label: "Push A", MuscleGroups: ppl4PushA()},
		{ID: "day-monday-pull", Name: "Monday", Label: "Pull A", MuscleGroups: ppl4PullA()},
		{ID: "day-tuesday-legs", Name: "Tuesday", Label: "Legs A", MuscleGroups: ppl4LegsA()},
		{ID: "day-thursday-pull", Name: "Thursday", Label: "Pull B", MuscleGroups: ppl4PullB()},
		{ID: "day-thursday-push", Name: "Thursday", Label: "Push B", MuscleGroups: ppl4PushB()},
		{ID: "day-friday-legs", Name: "Friday", Label: "Legs B", MuscleGroups: ppl4LegsB()},
	}
	// The Upper / Lower 4-Day keeps four sessions but mirrors the 4-day PPL:
	// each upper day borrows the push and pull exercises from the matching
	// PPL A/B day in PPL order — Upper A goes push-then-pull, Upper B
	// pull-then-push like Thursday — with forearms omitted, and each lower
	// day is the PPL's corresponding leg day (abs omitted).
	ulUpperA := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Chest", false, "flat-barbell-bench-press", 2),
			mg("Triceps", false, "pushdown", 2),
			mg("Shoulders", false, "seated-barbell-overhead-press", 2),
			mg("Back", false, "pull-up", 2),
			mg("Biceps", false, "barbell-curl", 2),
		}
	}
	ulUpperB := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Back", false, "barbell-row", 2),
			mg("Biceps", false, "incline-dumbbell-curl", 2),
			mg("Chest", false, "incline-dumbbell-bench-press", 2),
			mg("Shoulders", false, "dumbbell-lateral-raise", 2),
			mg("Triceps", false, "overhead-triceps-extension", 2),
		}
	}
	upperLower4 := func(i int) []TemplateMuscleGroup {
		return []func() []TemplateMuscleGroup{ulUpperA, ppl4LegsA, ulUpperB, ppl4LegsB}[i%4]()
	}
	// Two fixed training days: Monday and Thursday.
	fullBody2 := []TemplateDay{
		{ID: "day-monday", Name: "Monday", Label: "Full Body A", MuscleGroups: fullBody2A()},
		{ID: "day-thursday", Name: "Thursday", Label: "Full Body B", MuscleGroups: fullBody2B()},
	}
	ppl6 := func(i int) []TemplateMuscleGroup {
		return []func() []TemplateMuscleGroup{pushA, pullA, legsA, pushB, pullB, legsB}[i%6]()
	}
	// Upper Body Emphasis 4-Day splits the week into push/pull days built from
	// the 6-day PPL sessions (flyes, shrugs, and straight-arm pulldowns
	// removed); each day ends with one lower-body exercise held at maintenance.
	uePushA := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Chest", false, "flat-barbell-bench-press", 2),
			mg("Triceps", false, "pushdown", 2),
			mg("Chest", false, "incline-machine-chest-press", 2),
			mg("Shoulders", false, "seated-barbell-overhead-press", 2),
			mgm("Calves", "calf-machine", 2),
		}
	}
	uePullA := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Back", false, "pull-up", 2),
			mg("Back", false, "machine-chest-supported-row", 2),
			mg("Biceps", false, "cable-ez-bar-curl", 2),
			mg("Forearms", false, "dumbbell-wrist-curl", 2),
			mgm("Glutes", "dumbbell-walking-lunge", 2),
		}
	}
	uePushB := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Chest", false, "incline-dumbbell-bench-press", 2),
			mg("Chest", false, "pushup", 2),
			mg("Shoulders", false, "dumbbell-lateral-raise", 2),
			mg("Triceps", false, "overhead-triceps-extension", 2),
			mgm("Quads", "barbell-back-squat", 2),
		}
	}
	uePullB := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Back", false, "barbell-row", 2),
			mg("Biceps", false, "barbell-curl", 2),
			mg("Back", false, "lat-pulldown", 2),
			mg("Forearms", false, "barbell-wrist-curl", 2),
			mgm("Hamstrings", "rdl", 2),
		}
	}
	upperEmphasis4 := func(i int) []TemplateMuscleGroup {
		return []func() []TemplateMuscleGroup{uePushA, uePullA, uePushB, uePullB}[i%4]()
	}
	// Lower Body Emphasis 4-Day mirrors the Upper Body Emphasis 4-Day: push/pull
	// days led by lower-body work, with the upper-body exercises held at
	// maintenance.
	lePullA := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Glutes", false, "deadlift", 2),
			mg("Glutes", false, "machine-glute-kickback", 2),
			mg("Hamstrings", false, "seated-leg-curl", 2),
			mg("Calves", false, "calf-machine", 2),
		}
	}
	lePushA := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Quads", false, "leg-press", 2),
			mg("Quads", false, "leg-extension", 2),
			mg("Glutes", false, "bulgarian-split-squat", 2),
			mgm("Chest", "flat-barbell-bench-press", 2),
		}
	}
	lePullB := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Hamstrings", false, "rdl", 2),
			mg("Calves", false, "calf-machine", 2),
			mgm("Back", "barbell-row", 2),
			mgm("Biceps", "barbell-curl", 2),
		}
	}
	lePushB := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Quads", false, "barbell-back-squat", 2),
			mg("Glutes", false, "hip-thrust", 2),
			mg("Glutes", false, "dumbbell-walking-lunge", 2),
			mgm("Shoulders", "machine-shoulder-press", 2),
		}
	}
	lowerEmphasis4 := func(i int) []TemplateMuscleGroup {
		return []func() []TemplateMuscleGroup{lePullA, lePushA, lePullB, lePushB}[i%4]()
	}
	tpl := func(id, name, category, sex string, days int, desc string, builder func(int) []TemplateMuscleGroup, labels []string) Template {
		if len(labels) == 0 {
			labels = make([]string, days)
			for i := range labels {
				labels[i] = name
			}
		}
		return Template{
			ID:          id,
			Name:        name,
			Category:    category,
			Sex:         sex,
			DaysPerWeek: days,
			Weeks:       5,
			Description: desc,
			BuiltIn:     true,
			Workouts:    makeDays(days, builder, labels),
		}
	}
	tplFixed := func(id, name, category, sex string, desc string, workouts []TemplateDay) Template {
		return Template{
			ID:          id,
			Name:        name,
			Category:    category,
			Sex:         sex,
			DaysPerWeek: countTrainingDays(workouts, func(d TemplateDay) string { return d.Name }),
			Weeks:       5,
			Description: desc,
			BuiltIn:     true,
			Workouts:    workouts,
		}
	}
	return []Template{
		tpl("upper-lower-4", "Upper / Lower 4-Day", "Upper / Lower", "All", 4, "Balanced four-day upper/lower split mirroring the 4-day push/pull/legs template.", upperLower4, []string{"Upper A", "Lower A", "Upper B", "Lower B"}),
		tpl("ppl-6", "Push / Pull / Legs 6-Day", "Push / Pull / Legs", "All", 6, "High-frequency six-day push/pull/legs split.", ppl6, []string{"Push A", "Pull A", "Legs A", "Push B", "Pull B", "Legs B"}),
		tplFixed("full-body-2", "Full Body 2-Day", "Full Body", "All", "Two-day full-body split on Monday and Thursday.", fullBody2),
		tplFixed("ppl-4", "Push / Pull / Legs 4-Day", "Push / Pull / Legs", "All", "Four-day split pairing push and pull on Monday and Thursday, with legs on Tuesday and Friday.", ppl4),
		tpl("upper-body-emphasis-4-male", "Upper Body Emphasis 4-Day", "Upper Body", "Male", 4, "Four-day push/pull split focused on the upper body, with lower-body work held at maintenance.", upperEmphasis4, []string{"Push A", "Pull A", "Push B", "Pull B"}),
		tpl("lower-body-emphasis-4-female", "Lower Body Emphasis 4-Day", "Lower Body", "Female", 4, "Four-day push/pull split focused on the lower body, with upper-body work held at maintenance.", lowerEmphasis4, []string{"Pull A", "Push A", "Pull B", "Push B"}),
	}
}

var builtinTemplates = buildBuiltinTemplates()

func BuiltinTemplates() []Template { return builtinTemplates }
