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
}

type Mesocycle struct {
	ID               string    `json:"id"`
	Name             string    `json:"name"`
	Goal             string    `json:"goal"`
	Units            string    `json:"units"`
	Weeks            int       `json:"weeks"`
	DaysPerWeek      int       `json:"daysPerWeek"`
	CurrentWeek      int       `json:"currentWeek"`
	CurrentDay       int       `json:"currentDay"`
	CreatedAt        string    `json:"createdAt"`
	StartedAt        string    `json:"startedAt"`
	Status           string    `json:"status"`
	SourceTemplate   string    `json:"sourceTemplate,omitempty"`
	IntraJumpPercent float64   `json:"intraJumpPercent"`
	InterJumpPercent float64   `json:"interJumpPercent"`
	DeloadWeightCut  string    `json:"deloadWeightCut,omitempty"`
	Notes            string    `json:"notes,omitempty"`
	Days             []MesoDay `json:"days"`
}

type MesoDay struct {
	ID           string                `json:"id"`
	Name         string                `json:"name"`
	Label        string                `json:"label,omitempty"`
	MuscleGroups []TemplateMuscleGroup `json:"muscleGroups,omitempty"`
	Exercises    []MesoExercise        `json:"exercises"`
}

type MesoExercise struct {
	ID                  string         `json:"id"`
	ExerciseID          string         `json:"exerciseId"`
	Name                string         `json:"name"`
	Muscle              string         `json:"muscle"`
	SecondaryMuscles    []string       `json:"secondaryMuscles,omitempty"`
	Equipment           string         `json:"equipment"`
	VideoURL            string         `json:"videoUrl,omitempty"`
	RepStart            int            `json:"repStart"`
	RepEnd              int            `json:"repEnd"`
	Base10RM            float64        `json:"base10rm"`
	WeightIncrement     float64        `json:"weightIncrement"`
	IsCompound          bool           `json:"isCompound"`
	RIRStart            int            `json:"rirStart,omitempty"`
	RIREnd              int            `json:"rirEnd,omitempty"`
	IntensityTechnique  string         `json:"intensityTechnique,omitempty"`
	Maintenance         bool           `json:"maintenance,omitempty"`
	Sets                int            `json:"sets"`
	Notes               string         `json:"notes,omitempty"`
	IntensityLabel      string         `json:"intensityLabel,omitempty"`
	IntensityMultiplier float64        `json:"intensityMultiplier,omitempty"`
	Weeks               []ExerciseWeek `json:"weeks"`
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
	Start      int  `json:"start"`
	End        int  `json:"end"`
	Configured bool `json:"configured,omitempty"`
}

type Settings struct {
	Units                 string             `json:"units"`
	Goal                  string             `json:"goal"`
	IntraJumpPercents     map[string]float64 `json:"intraJumpPercents"`
	InterJumpPercents     map[string]float64 `json:"interJumpPercents"`
	MaintenanceMuscles    []string           `json:"maintenanceMuscles"`
	Theme                 string             `json:"theme"`
	DisplayName           string             `json:"displayName,omitempty"`
	MesocycleWeeks        int                `json:"mesocycleWeeks"`
	DeloadWeightCut       string             `json:"deloadWeightCut"`
	AddRepMaxJumpPercents map[string]float64 `json:"addRepMaxJumpPercents"`
	CompoundRIR           RIRRange           `json:"compoundRir"`
	IsolationRIR          RIRRange           `json:"isolationRir"`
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
		CompoundRIR:           RIRRange{Start: 3, End: 0, Configured: true},
		IsolationRIR:          RIRRange{Start: 3, End: 0, Configured: true},
	}
}

// DefaultAddRepMaxJumpPercents returns the default week-over-week target
// weight-jump cutoff per intensity level that gates planned rep increases.
func DefaultAddRepMaxJumpPercents() map[string]float64 {
	return map[string]float64{"heavy": 5, "moderate": 2.5, "light": 2.5}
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
	repStart, repEnd := 12, 15
	if compound {
		repStart, repEnd = 6, 9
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

// buildBuiltinExercises constructs the bundled exercise library once at startup.
func buildBuiltinExercises() []Exercise {
	return []Exercise{
		// Chest
		ex("flat-barbell-bench-press", "Flat Barbell Bench Press", "Chest", "Barbell", 185, true, "Triceps", "Shoulders"),
		ex("incline-dumbbell-bench-press", "Incline Dumbbell Bench Press", "Chest", "Dumbbell", 70, true, "Shoulders", "Triceps"),
		ex("dumbbell-fly-flat", "Dumbbell Fly (Flat)", "Chest", "Dumbbell", 40, false),
		ex("cable-flye", "Cable Flye", "Chest", "Cable", 30, false),
		ex("machine-fly", "Machine Fly", "Chest", "Machine", 100, false),
		ex("smith-machine-bench-press-wide", "Smith Machine Bench Press (Wide Grip)", "Chest", "Smith Machine", 165, true, "Triceps"),
		ex("dumbbell-press-low-incline", "Dumbbell Press (Low Incline)", "Chest", "Dumbbell", 65, true, "Shoulders", "Triceps"),
		ex("bench-press-cambered-bar", "Bench Press (Cambered Bar)", "Chest", "Barbell", 155, true, "Triceps"),
		ex("chest-dip", "Chest Dip", "Chest", "Bodyweight", 180, true, "Triceps"),
		// Back
		ex("barbell-row", "Barbell Row", "Back", "Barbell", 145, true, "Biceps", "Traps"),
		ex("lat-pulldown", "Lat Pulldown", "Back", "Cable", 130, true, "Biceps"),
		ex("seated-cable-row", "Seated Cable Row", "Back", "Cable", 140, true, "Biceps"),
		ex("chest-supported-row", "Chest Supported Row", "Back", "Machine", 120, true, "Biceps"),
		ex("cable-pull-through", "Cable Pull Through", "Glutes", "Cable", 120, false, "Hamstrings"),
		ex("smith-machine-good-morning", "Smith Machine Good Morning", "Hamstrings", "Smith Machine", 90, true, "Glutes", "Back"),
		ex("pull-up", "Pull-Up", "Back", "Bodyweight", 180, true, "Biceps"),
		// Shoulders
		ex("seated-barbell-overhead-press", "Seated Barbell Overhead Press", "Shoulders", "Barbell", 100, true, "Triceps"),
		ex("dumbbell-lateral-raise", "Dumbbell Lateral Raise", "Shoulders", "Dumbbell", 20, false),
		ex("cable-lateral-raise", "Cable Lateral Raise", "Shoulders", "Cable", 15, false),
		ex("rear-delt-fly", "Rear Delt Fly", "Shoulders", "Dumbbell", 25, false, "Back"),
		ex("barbell-front-raise", "Barbell Front Raise", "Shoulders", "Barbell", 45, false),
		ex("smith-machine-shoulder-press", "Smith Machine Shoulder Press", "Shoulders", "Smith Machine", 95, true, "Triceps"),
		// Triceps
		ex("barbell-skullcrusher", "Barbell Skullcrusher", "Triceps", "Barbell", 52.5, false),
		ex("pushdown", "Pushdown", "Triceps", "Cable", 77.5, false),
		ex("overhead-triceps-extension", "Overhead Triceps Extension", "Triceps", "Cable", 50, false),
		ex("close-grip-bench", "Close Grip Bench Press", "Triceps", "Barbell", 135, true, "Chest"),
		// Biceps
		ex("preacher-curl", "Preacher Curl", "Biceps", "Machine", 32.5, false),
		ex("incline-dumbbell-curl", "Incline Dumbbell Curl", "Biceps", "Dumbbell", 35, false),
		ex("bayesian-cable-curl", "Bayesian Cable Curl", "Biceps", "Cable", 42.5, false),
		ex("barbell-curl", "Barbell Curl", "Biceps", "Barbell", 70, false),
		ex("hammer-curl", "Hammer Curl", "Biceps", "Dumbbell", 30, false, "Forearms"),
		// Quads
		ex("barbell-back-squat", "Barbell Back Squat", "Quads", "Barbell", 185, true, "Glutes", "Hamstrings"),
		ex("smith-machine-squat", "Smith Machine Squat (Feet Forward)", "Quads", "Smith Machine", 140, true, "Glutes"),
		ex("leg-extension", "Leg Extension", "Quads", "Machine", 210, false),
		ex("leg-press", "Leg Press", "Quads", "Machine", 320, true, "Glutes"),
		ex("bulgarian-split-squat", "Bulgarian Split Squat", "Quads", "Dumbbell", 50, true, "Glutes"),
		ex("hack-squat", "Hack Squat", "Quads", "Machine", 230, true, "Glutes"),
		// Hamstrings
		ex("rdl", "RDL", "Hamstrings", "Barbell", 185, true, "Glutes", "Back"),
		ex("banded-nordic-curl", "Banded Nordic Curl", "Hamstrings", "Bodyweight", 270, false),
		ex("seated-leg-curl", "Seated Leg Curl", "Hamstrings", "Machine", 120, false),
		ex("lying-leg-curl", "Lying Leg Curl", "Hamstrings", "Machine", 100, false),
		// Glutes
		ex("machine-glute-kickback", "Machine Glute Kickback", "Glutes", "Machine", 80, false),
		ex("hip-thrust", "Hip Thrust", "Glutes", "Barbell", 225, true, "Hamstrings"),
		ex("romanian-split-squat", "Romanian Split Squat", "Glutes", "Dumbbell", 40, true, "Quads"),
		// Calves
		ex("standing-bodyweight-calf-raises", "Standing Calf Raises", "Calves", "Bodyweight", 130, false),
		ex("calf-machine", "Calf Machine", "Calves", "Machine", 320, false),
		ex("seated-calf-raise", "Seated Calf Raise", "Calves", "Machine", 140, false),
		// Traps
		ex("dumbbell-shrug", "Dumbbell Shrug", "Traps", "Dumbbell", 80, false),
		ex("cable-shrug", "Cable Shrug", "Traps", "Cable", 120, false),
		// Forearms
		ex("dumbbell-wrist-curl", "Dumbbell Wrist Curl", "Forearms", "Dumbbell", 32.5, false),
		ex("barbell-wrist-curl", "Barbell Wrist Curl", "Forearms", "Barbell", 80, false),
		// Abs
		ex("machine-ab-push", "Machine AB Push", "Abs", "Machine", 100, false),
		ex("cable-crunch", "Cable Crunch", "Abs", "Cable", 110, false),
		ex("hanging-leg-raise", "Hanging Leg Raise", "Abs", "Bodyweight", 0, false),
	}
}

var builtinVideoURLs = map[string]string{
	"flat-barbell-bench-press":        "https://www.youtube.com/watch?v=pvtmDcyG3Jk",
	"incline-dumbbell-bench-press":    "https://www.youtube.com/watch?v=0f6-uCUKqgA",
	"dumbbell-fly-flat":               "https://www.youtube.com/watch?v=JFm8KbhjibM",
	"cable-flye":                      "https://www.youtube.com/watch?v=4mfLHnFL0Uw",
	"machine-fly":                     "https://www.youtube.com/watch?v=FDay9wFe5uE",
	"smith-machine-bench-press-wide":  "https://www.youtube.com/watch?v=O5viuEPDXKY",
	"dumbbell-press-low-incline":      "https://www.youtube.com/watch?v=B09ZkYsnKko",
	"bench-press-cambered-bar":        "https://www.youtube.com/watch?v=_9VlfuYYC7w",
	"chest-dip":                       "https://www.youtube.com/watch?v=loQyhUhJrYE",
	"barbell-row":                     "https://www.youtube.com/watch?v=p9RihhjmJsw",
	"lat-pulldown":                    "https://www.youtube.com/watch?v=u2DuylkXlcU",
	"seated-cable-row":                "https://www.youtube.com/watch?v=UCXxvVItLoM",
	"chest-supported-row":             "https://www.youtube.com/watch?v=0UBRfiO4zDs",
	"cable-pull-through":              "https://www.youtube.com/watch?v=pv8e6OSyETE",
	"smith-machine-good-morning":      "https://www.youtube.com/watch?v=I9l9WRZ5SWE",
	"pull-up":                         "https://www.youtube.com/watch?v=l2vkCGP5Nnc",
	"seated-barbell-overhead-press":   "https://www.youtube.com/watch?v=IuzRCN6eG6Y",
	"dumbbell-lateral-raise":          "https://www.youtube.com/watch?v=4hTUCDUQaNA",
	"cable-lateral-raise":             "https://www.youtube.com/watch?v=z1PzKRcaSpw",
	"rear-delt-fly":                   "https://www.youtube.com/watch?v=453Pi7j5PHM",
	"barbell-front-raise":             "https://www.youtube.com/watch?v=_ikCPws1mbE",
	"smith-machine-shoulder-press":    "https://www.youtube.com/watch?v=OLqZDUUD2b0",
	"barbell-skullcrusher":            "https://www.youtube.com/watch?v=l3rHYPtMUo8",
	"pushdown":                        "https://www.youtube.com/watch?v=6Fzep104f0s",
	"overhead-triceps-extension":      "https://www.youtube.com/watch?v=IaJWPqP-Bjo",
	"close-grip-bench":                "https://www.youtube.com/watch?v=Cv5nS1AH_jE",
	"preacher-curl":                   "https://www.youtube.com/watch?v=Ja6ZlIDONac",
	"incline-dumbbell-curl":           "https://www.youtube.com/watch?v=aTYlqC_JacQ",
	"bayesian-cable-curl":             "https://www.youtube.com/watch?v=JrZLWIrEVak",
	"barbell-curl":                    "https://www.youtube.com/watch?v=JnLFSFurrqQ",
	"hammer-curl":                     "https://www.youtube.com/watch?v=oJ_58QgZN3k",
	"barbell-back-squat":              "https://www.youtube.com/watch?v=obnkFgnxQFo",
	"smith-machine-squat":             "https://www.youtube.com/watch?v=-eO_VydErV0",
	"leg-extension":                   "https://www.youtube.com/watch?v=m0FOpMEgero",
	"leg-press":                       "https://www.youtube.com/watch?v=j6Zx5nUKpAc",
	"bulgarian-split-squat":           "https://www.youtube.com/watch?v=_yfa389yWGM",
	"hack-squat":                      "https://www.youtube.com/watch?v=zFz53el850U",
	"rdl":                             "https://www.youtube.com/watch?v=DJfcuPGoGnU",
	"banded-nordic-curl":              "https://www.youtube.com/watch?v=Ok0uYjzIDCw",
	"seated-leg-curl":                 "https://www.youtube.com/watch?v=Qz_45HL9m1w",
	"lying-leg-curl":                  "https://www.youtube.com/watch?v=n5WDXD_mpVY",
	"machine-glute-kickback":          "https://www.youtube.com/watch?v=NLDBFtSNhqg",
	"hip-thrust":                      "https://www.youtube.com/watch?v=EF7jXP17DPE",
	"romanian-split-squat":            "https://www.youtube.com/watch?v=V85IOxAoWQA",
	"standing-bodyweight-calf-raises": "https://www.youtube.com/watch?v=__qfDhdByMY",
	"calf-machine":                    "https://www.youtube.com/watch?v=N3awlEyTY98",
	"seated-calf-raise":               "https://www.youtube.com/watch?v=MF5IyzMkYpQ",
	"dumbbell-shrug":                  "https://www.youtube.com/watch?v=_t3lrPI6Ns4",
	"cable-shrug":                     "https://www.youtube.com/watch?v=YykmcX2b-LY",
	"dumbbell-wrist-curl":             "https://www.youtube.com/watch?v=iQ4JjOK73PE",
	"barbell-wrist-curl":              "https://www.youtube.com/watch?v=lfQR7oVS8eo",
	"machine-ab-push":                 "https://www.youtube.com/watch?v=-OUSBPnHvsQ",
	"cable-crunch":                    "https://www.youtube.com/watch?v=OkMe0qH0zO4",
	"hanging-leg-raise":               "https://www.youtube.com/watch?v=K_iH22dBCSg",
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
	return TemplateMuscleGroup{Muscle: muscle, Secondary: secondary, ExerciseID: exerciseID, Sets: sets}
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
	upperA := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Chest", false, "flat-barbell-bench-press", 2),
			mg("Back", false, "barbell-row", 2),
			mg("Shoulders", false, "dumbbell-lateral-raise", 2),
			mg("Triceps", false, "pushdown", 2),
			mg("Biceps", false, "barbell-curl", 2),
		}
	}
	upperB := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Chest", false, "incline-dumbbell-bench-press", 2),
			mg("Back", false, "lat-pulldown", 2),
			mg("Shoulders", false, "seated-barbell-overhead-press", 2),
			mg("Triceps", false, "barbell-skullcrusher", 2),
			mg("Biceps", false, "hammer-curl", 2),
		}
	}
	lowerA := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Quads", false, "barbell-back-squat", 2),
			mg("Hamstrings", false, "rdl", 2),
			mg("Glutes", false, "hip-thrust", 2),
			mg("Calves", false, "calf-machine", 2),
			mg("Abs", false, "cable-crunch", 2),
		}
	}
	lowerB := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Quads", false, "leg-press", 2),
			mg("Hamstrings", false, "seated-leg-curl", 2),
			mg("Glutes", false, "romanian-split-squat", 2),
			mg("Calves", false, "seated-calf-raise", 2),
			mg("Abs", false, "hanging-leg-raise", 2),
		}
	}
	pushA := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Chest", false, "flat-barbell-bench-press", 2),
			mg("Shoulders", false, "seated-barbell-overhead-press", 2),
			mg("Chest", false, "cable-flye", 2),
			mg("Triceps", false, "pushdown", 2),
			mg("Shoulders", false, "dumbbell-lateral-raise", 2),
		}
	}
	pushB := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Chest", false, "incline-dumbbell-bench-press", 2),
			mg("Shoulders", false, "smith-machine-shoulder-press", 2),
			mg("Chest", false, "machine-fly", 2),
			mg("Triceps", false, "overhead-triceps-extension", 2),
			mg("Shoulders", false, "cable-lateral-raise", 2),
		}
	}
	pullA := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Back", false, "barbell-row", 2),
			mg("Back", false, "lat-pulldown", 2),
			mg("Shoulders", false, "rear-delt-fly", 2),
			mg("Biceps", false, "barbell-curl", 2),
			mg("Forearms", false, "barbell-wrist-curl", 2),
		}
	}
	pullB := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Back", false, "chest-supported-row", 2),
			mg("Back", false, "seated-cable-row", 2),
			mg("Back", false, "pull-up", 2),
			mg("Biceps", false, "incline-dumbbell-curl", 2),
			mg("Traps", false, "dumbbell-shrug", 2),
		}
	}
	legsA := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Quads", false, "barbell-back-squat", 2),
			mg("Hamstrings", false, "rdl", 2),
			mg("Glutes", false, "hip-thrust", 2),
			mg("Calves", false, "calf-machine", 2),
			mg("Abs", false, "cable-crunch", 2),
		}
	}
	legsB := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Quads", false, "leg-press", 2),
			mg("Hamstrings", false, "seated-leg-curl", 2),
			mg("Quads", false, "bulgarian-split-squat", 2),
			mg("Calves", false, "seated-calf-raise", 2),
			mg("Abs", false, "hanging-leg-raise", 2),
		}
	}
	fullBodyA := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Quads", false, "barbell-back-squat", 2),
			mg("Chest", false, "flat-barbell-bench-press", 2),
			mg("Back", false, "barbell-row", 2),
			mg("Hamstrings", false, "rdl", 2),
			mg("Shoulders", false, "dumbbell-lateral-raise", 2),
			mg("Abs", false, "cable-crunch", 2),
		}
	}
	fullBodyB := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Quads", false, "leg-press", 2),
			mg("Chest", false, "incline-dumbbell-bench-press", 2),
			mg("Back", false, "lat-pulldown", 2),
			mg("Hamstrings", false, "seated-leg-curl", 2),
			mg("Glutes", false, "hip-thrust", 2),
			mg("Calves", false, "seated-calf-raise", 2),
			mg("Abs", false, "hanging-leg-raise", 2),
		}
	}
	fullBodyC := func() []TemplateMuscleGroup {
		return []TemplateMuscleGroup{
			mg("Quads", false, "smith-machine-squat", 2),
			mg("Chest", false, "dumbbell-press-low-incline", 2),
			mg("Back", false, "seated-cable-row", 2),
			mg("Hamstrings", false, "lying-leg-curl", 2),
			mg("Glutes", false, "machine-glute-kickback", 2),
			mg("Calves", false, "standing-bodyweight-calf-raises", 2),
			mg("Abs", false, "hanging-leg-raise", 2),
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
			mg("Glutes", false, "romanian-split-squat", 2),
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
	upperLower4 := func(i int) []TemplateMuscleGroup {
		return []func() []TemplateMuscleGroup{upperA, lowerA, upperB, lowerB}[i%4]()
	}
	fullBody2 := func(i int) []TemplateMuscleGroup {
		return []func() []TemplateMuscleGroup{fullBodyA, fullBodyB}[i%2]()
	}
	fullBody3 := func(i int) []TemplateMuscleGroup {
		return []func() []TemplateMuscleGroup{fullBodyA, fullBodyB, fullBodyC}[i%3]()
	}
	ppl6 := func(i int) []TemplateMuscleGroup {
		return []func() []TemplateMuscleGroup{pushA, pullA, legsA, pushB, pullB, legsB}[i%6]()
	}
	upperEmphasis4 := func(i int) []TemplateMuscleGroup {
		return []func() []TemplateMuscleGroup{upperA, upperB, upperA, upperB}[i%4]()
	}
	lowerEmphasis4 := func(i int) []TemplateMuscleGroup {
		return []func() []TemplateMuscleGroup{lowerA, lowerB, lowerA, lowerB}[i%4]()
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
		tpl("upper-lower-4", "Upper / Lower 4-Day", "Upper / Lower", "All", 4, "Balanced four-day upper/lower split.", upperLower4, []string{"Upper A", "Lower A", "Upper B", "Lower B"}),
		tpl("ppl-6", "Push / Pull / Legs 6-Day", "Push / Pull / Legs", "All", 6, "High-frequency six-day push/pull/legs split.", ppl6, []string{"Push A", "Pull A", "Legs A", "Push B", "Pull B", "Legs B"}),
		tplFixed("ppl-4", "Push / Pull / Legs 4-Day", "Push / Pull / Legs", "All", "Four-day split pairing push and pull on Monday and Thursday, with legs on Tuesday and Friday.", ppl4),
		tpl("full-body-2", "Full Body 2-Day", "Full Body", "All", 2, "Two-day full-body split.", fullBody2, []string{"Full Body A", "Full Body B"}),
		tpl("full-body-3", "Full Body 3-Day", "Full Body", "All", 3, "Three-day full-body split.", fullBody3, []string{"Full Body A", "Full Body B", "Full Body C"}),
		tpl("upper-body-emphasis-4-male", "Upper Body Emphasis 4-Day", "Upper Body", "Male", 4, "Four-day upper-body focused template.", upperEmphasis4, []string{"Upper A", "Upper B", "Upper A", "Upper B"}),
		tpl("lower-body-emphasis-4-female", "Lower Body Emphasis 4-Day", "Lower Body", "Female", 4, "Four-day lower-body focused template.", lowerEmphasis4, []string{"Lower A", "Lower B", "Lower A", "Lower B"}),
	}
}

var builtinTemplates = buildBuiltinTemplates()

func BuiltinTemplates() []Template { return builtinTemplates }
