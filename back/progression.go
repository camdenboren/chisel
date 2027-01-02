// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

package main

import (
	"crypto/rand"
	"encoding/hex"
	"math"
	"strings"
)

// CalculateSets returns the recommended number of sets for the next
// week/mesocycle given the current set count and a 4-point biofeedback array:
// {pump, effort, soreness, joint}.
func CalculateSets(sets int, feedback [4]int) int {
	maxAdd := 1
	oneRemove := 0
	twoRemove := 0
	occurrences := [4]int{0, 0, 0, 0}

	// determine maximum number of sets to remove (up to two) since effort < 1 makes no sense
	if sets > 1 {
		oneRemove = 1
		twoRemove = 1
	}
	if sets > 2 {
		twoRemove = 2
	}

	// count occurrences of each rating
	for _, rating := range feedback {
		if rating >= 1 && rating <= 4 {
			occurrences[rating-1]++
		}
	}

	// increase maximum number of sets to add when there's no 3's and less than two 2's
	if occurrences[2] == 0 && occurrences[1] < 2 {
		maxAdd += 1
	}

	// subtract sets as needed based on number of 4's
	if occurrences[3] == 1 {
		sets -= oneRemove
	} else if occurrences[3] > 1 {
		sets -= twoRemove
	}

	// add sets when there's no 4's and < two 3's
	if occurrences[3] == 0 && occurrences[2] < 2 {
		sets += maxAdd
	}

	if sets < 1 {
		sets = 1
	}
	return sets
}

func newID(prefix string) string {
	b := make([]byte, 6)
	_, _ = rand.Read(b)
	return prefix + "_" + hex.EncodeToString(b)
}

// countTrainingDays counts distinct training days. Multiple workouts sharing
// the same day name (e.g. two sessions on a Monday) count as a single training
// day. Falls back to the workout count when any name is missing, since the day
// cannot be distinguished in that case.
func countTrainingDays[T any](items []T, name func(T) string) int {
	seen := make(map[string]struct{}, len(items))
	for _, item := range items {
		n := strings.ToLower(strings.TrimSpace(name(item)))
		if n == "" {
			return len(items)
		}
		seen[n] = struct{}{}
	}
	if len(seen) == 0 {
		return len(items)
	}
	return len(seen)
}

func clamp(v, lo, hi int) int {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

func normalizeDeloadWeightCut(v string) string {
	switch v {
	case "full", "second-half":
		return v
	default:
		return "none"
	}
}

func isDeloadWeek(weeks, week int) bool {
	return weeks > 1 && week == weeks
}

func trainingWeeks(weeks int) int {
	if weeks <= 1 {
		return 1
	}
	return weeks - 1
}

func progressWeek(week, weeks int) int {
	if isDeloadWeek(weeks, week) {
		return 1
	}
	tw := trainingWeeks(weeks)
	if week > tw {
		return tw
	}
	return week
}

func shouldCutDeloadWeight(mode string, dayIdx, dayCount int) bool {
	if dayCount <= 0 {
		return false
	}
	switch normalizeDeloadWeightCut(mode) {
	case "full":
		return true
	case "second-half":
		return dayIdx >= (dayCount+1)/2
	default:
		return false
	}
}

// MapBiofeedback converts the feedback prompt into the 4-point array used by
// CalculateSets: pump, effort, soreness, joint.
func MapBiofeedback(f Biofeedback) [4]int {
	return [4]int{
		clamp(f.Pump, 1, 4),
		clamp(f.Effort, 1, 4),
		clamp(f.Soreness, 1, 4),
		clamp(f.Joint, 1, 4),
	}
}

func feedbackComplete(f *Biofeedback) bool {
	if f == nil || f.Pump <= 0 || f.Soreness <= 0 || f.Joint <= 0 {
		return false
	}
	return f.Effort > 0
}

func exerciseTargetsMuscle(ex MesoExercise, muscle string) bool {
	muscle = strings.TrimSpace(muscle)
	if muscle == "" {
		return false
	}
	return strings.EqualFold(strings.TrimSpace(ex.Muscle), muscle)
}

type muscleFeedbackAggregate struct {
	pumpSum, effortSum, sorenessSum, jointSum         float64
	pumpCount, effortCount, sorenessCount, jointCount int
}

func (a *muscleFeedbackAggregate) addFeedback(fb *Biofeedback) {
	if fb == nil {
		return
	}
	if fb.Pump > 0 {
		a.pumpSum += float64(clamp(fb.Pump, 1, 4))
		a.pumpCount++
	}
	if fb.Effort > 0 {
		a.effortSum += float64(clamp(fb.Effort, 1, 4))
		a.effortCount++
	}
	if fb.Soreness > 0 {
		a.sorenessSum += float64(clamp(fb.Soreness, 1, 4))
		a.sorenessCount++
	}
	if fb.Joint > 0 {
		a.jointSum += float64(clamp(fb.Joint, 1, 4))
		a.jointCount++
	}
}

func (a muscleFeedbackAggregate) value(sum float64, count, fallback int) int {
	if count == 0 {
		return clamp(fallback, 1, 4)
	}
	return clamp(int(math.Round(sum/float64(count))), 1, 4)
}

func (a muscleFeedbackAggregate) pump() int     { return a.value(a.pumpSum, a.pumpCount, 2) }
func (a muscleFeedbackAggregate) effort() int   { return a.value(a.effortSum, a.effortCount, 2) }
func (a muscleFeedbackAggregate) soreness() int { return a.value(a.sorenessSum, a.sorenessCount, 2) }
func (a muscleFeedbackAggregate) joint() int    { return a.value(a.jointSum, a.jointCount, 2) }

func mesocycleWeekCount(m *Mesocycle) int {
	if m == nil {
		return 0
	}
	if m.Weeks > 0 {
		return m.Weeks
	}
	weeks := 0
	for _, day := range m.Days {
		for _, ex := range day.Exercises {
			if len(ex.Weeks) > weeks {
				weeks = len(ex.Weeks)
			}
		}
	}
	return weeks
}

// aggregateMuscleSessionFeedback averages the feedback logged by every exercise
// in one workout day/week that targets muscle.
func aggregateMuscleSessionFeedback(m *Mesocycle, dayIdx, weekIdx int, muscle string) muscleFeedbackAggregate {
	var agg muscleFeedbackAggregate
	if m == nil || dayIdx < 0 || dayIdx >= len(m.Days) || weekIdx < 0 {
		return agg
	}
	day := m.Days[dayIdx]
	for i := range day.Exercises {
		ex := &day.Exercises[i]
		if !exerciseTargetsMuscle(*ex, muscle) {
			continue
		}
		if weekIdx >= len(ex.Weeks) {
			continue
		}
		agg.addFeedback(ex.Weeks[weekIdx].Feedback)
	}
	return agg
}

func dayTargetsMuscle(m *Mesocycle, dayIdx, weekIdx int, muscle string) bool {
	if m == nil || dayIdx < 0 || dayIdx >= len(m.Days) {
		return false
	}
	for i := range m.Days[dayIdx].Exercises {
		ex := &m.Days[dayIdx].Exercises[i]
		if !exerciseTargetsMuscle(*ex, muscle) {
			continue
		}
		if weekIdx < len(ex.Weeks) {
			return true
		}
	}
	return false
}

// nextMuscleSession finds the next chronologically later workout day/week that
// targets muscle, which is where soreness/joint feedback for the current
// session is reported.
func nextMuscleSession(m *Mesocycle, dayIdx, weekIdx int, muscle string) (int, int, bool) {
	dayCount := len(m.Days)
	weekCount := mesocycleWeekCount(m)
	if dayCount == 0 || weekCount == 0 || weekIdx < 0 || dayIdx < 0 || dayIdx >= dayCount {
		return 0, 0, false
	}
	start := weekIdx*dayCount + dayIdx
	total := weekCount * dayCount
	for session := start + 1; session < total; session++ {
		w := session / dayCount
		d := session % dayCount
		if dayTargetsMuscle(m, d, w, muscle) {
			return d, w, true
		}
	}
	return 0, 0, false
}

// MuscleFeedbackForSession composes the 4-point CalculateSets feedback for the
// session at dayIdx/weekIdx for one muscle group:
//   - pump and effort come from this session's exercises targeting the muscle
//   - soreness and joint pain come from the next session targeting that muscle,
//     where recovery from this session is reported
//
// All four indicators must be present; incomplete feedback never produces a set
// adjustment.
func MuscleFeedbackForSession(m *Mesocycle, dayIdx, weekIdx int, muscle string) ([4]int, bool) {
	acute := aggregateMuscleSessionFeedback(m, dayIdx, weekIdx, muscle)
	if acute.pumpCount == 0 || acute.effortCount == 0 {
		return [4]int{2, 2, 2, 2}, false
	}
	nextDay, nextWeek, ok := nextMuscleSession(m, dayIdx, weekIdx, muscle)
	if !ok {
		return [4]int{2, 2, 2, 2}, false
	}
	recovery := aggregateMuscleSessionFeedback(m, nextDay, nextWeek, muscle)
	if recovery.sorenessCount == 0 || recovery.jointCount == 0 {
		return [4]int{2, 2, 2, 2}, false
	}
	return [4]int{
		acute.pump(),
		acute.effort(),
		recovery.soreness(),
		recovery.joint(),
	}, true
}

// intensityRepAnchor returns the rep count at RIR 0 that anchors each
// intensity tier's default starting rep range. The anchors keep reps + RIR
// constant across the configured RIR range: the default 3→0 target yields
// 7-10 reps for heavy, 13-16 for moderate, and 24-27 for light, while a
// 4→1 ramp shifts each range down by one rep.
func intensityRepAnchor(label string) int {
	switch label {
	case "Heavy":
		return 10
	case "Moderate":
		return 16
	default:
		return 27
	}
}

// defaultRepRangeForRIR derives the starting rep range for an exercise in the
// given intensity tier from its configured RIR range. Lower (harder) RIR
// targets raise the starting reps so the range still lands on the tier's
// anchor rep count by the final training week.
func defaultRepRangeForRIR(label string, rir RIRRange) (int, int) {
	anchor := intensityRepAnchor(label)
	start := anchor - rir.Start
	end := anchor - rir.End
	if label == "Heavy" && start > 9 {
		// Keep derived heavy ranges inside the Heavy inference band
		// (repStart < 10) so aggressive RIR targets do not demote the
		// exercise to Moderate.
		start = 9
	}
	if start < 1 {
		start = 1
	}
	if end < start {
		end = start
	}
	return start, end
}

// InferIntensity infers absolute intensity from the starting rep count
// instead of asking the user to pick Light/Moderate/Heavy.
func InferIntensity(ex MesoExercise, weeks int, intraJumpPercent float64) (label string, baseMultiplier float64, weeklyIncrement float64) {
	repStart := ex.RepStart
	if repStart <= 0 {
		repStart = 12
	}
	switch {
	case repStart < 10:
		label, baseMultiplier = "Heavy", 0.95
	case repStart < 20:
		label, baseMultiplier = "Moderate", 0.65
	default:
		label, baseMultiplier = "Light", 0.45
	}
	tw := trainingWeeks(weeks)
	if tw > 1 && intraJumpPercent > 0 {
		weeklyIncrement = (intraJumpPercent / 100) / float64(tw-1)
	}
	return
}

// DefaultLinearRampPercent is the intra-mesocycle weight ramp used by
// exercises with rep progression disabled. Without planned rep increases the
// load has to carry the whole progression, so the default ramp is steeper than
// the mesocycle's goal-derived intra jump. The default lives on Settings
// (Settings.LinearRampPercent); each mesocycle snapshots the value it was
// created with, and the disable flag itself is per exercise.
const DefaultLinearRampPercent = 12.5

// maxLinearRampPercent bounds a configured ramp; anything outside the valid
// range falls back to the default.
const maxLinearRampPercent = 100

// normalizeLinearRampPercent clamps a requested ramp, falling back to the
// default for anything unset or out of range.
func normalizeLinearRampPercent(value float64) float64 {
	if !(value > 0) || value > maxLinearRampPercent {
		return DefaultLinearRampPercent
	}
	return math.Round(value*100) / 100
}

// exerciseRampPercent returns the intra-mesocycle ramp percent driving an
// exercise's weekly weight ramp: the Settings linear ramp when rep progression
// is disabled, otherwise the mesocycle's goal-derived intra jump.
func exerciseRampPercent(ex MesoExercise, settings Settings, intraJumpPercent float64) float64 {
	if !ex.DisableRepProgression {
		return intraJumpPercent
	}
	return normalizeLinearRampPercent(settings.LinearRampPercent)
}

func repDropPerSet(label string) int {
	switch label {
	case "Heavy":
		return 1
	case "Moderate":
		return 2
	default:
		return 3
	}
}

func perSetReps(firstSetReps, setIndex, drop int) int {
	return max(1, firstSetReps-setIndex*drop)
}

// mesoSettings overlays a mesocycle's snapshotted settings onto the global
// settings. Mesocycles keep the values they were created with, so edits to
// Settings only apply to mesocycles created after the change.
func mesoSettings(m *Mesocycle, base Settings) Settings {
	out := base
	if m == nil {
		return out
	}
	out.MaintenanceMuscles = m.MaintenanceMuscles
	out.AddRepMaxJumpPercents = m.AddRepMaxJumpPercents
	out.LinearRampPercent = m.LinearRampPercent
	return out
}

// rirRangesDiffer reports whether two RIR ranges diverge.
func rirRangesDiffer(a, b RIRRange) bool {
	return a.Start != b.Start || a.End != b.End
}

func cloneStringSlice(s []string) []string {
	return append([]string{}, s...)
}

func cloneFloatMap(m map[string]float64) map[string]float64 {
	out := make(map[string]float64, len(m))
	for k, v := range m {
		out[k] = v
	}
	return out
}

func roundToIncrement(value, increment float64) float64 {
	if increment <= 0 {
		increment = 1
	}
	if value <= 0 {
		return 0
	}
	rounded := math.Round(value/increment) * increment
	if rounded < increment {
		rounded = increment
	}
	// avoid float noise like 152.50000000000003
	return math.Round(rounded*100) / 100
}

func TargetWeight(ex MesoExercise, week, weeks int, settings Settings, intraJumpPercent float64) float64 {
	// Exercises with fixed reps ramp on the Settings linear percentage instead
	// of the mesocycle's goal-derived intra jump.
	ramp := exerciseRampPercent(ex, settings, intraJumpPercent)
	_, base, inc := InferIntensity(ex, weeks, ramp)
	if ex.Maintenance || settings.IsMaintenanceMuscle(ex.Muscle) {
		if ex.Assisted {
			// Assistance stays where the user set it; there is nothing to ramp.
			return roundToIncrement(ex.Base10RM, ex.WeightIncrement)
		}
		return roundToIncrement(ex.Base10RM*base, ex.WeightIncrement)
	}
	mult := base
	effectiveWeek := progressWeek(week, weeks)
	if effectiveWeek > 1 {
		mult = base + float64(effectiveWeek-1)*inc
		jump := max(0.0, ramp/100)
		// cap at one progression step above the base multiplier
		if mult > base+jump {
			mult = base + jump
		}
	}
	if ex.Assisted {
		// Mirrored progression: Base10RM is the assistance weight for the target
		// reps (e.g. an assisted pullup machine), and getting stronger means
		// *less* assistance. Start at Base10RM and shed the same weekly amount
		// a normal lift would add.
		return roundToIncrement(ex.Base10RM-(mult-base)*ex.Base10RM, ex.WeightIncrement)
	}
	return roundToIncrement(ex.Base10RM*mult, ex.WeightIncrement)
}

// addRepMaxJumpPercent returns the configured week-over-week target
// weight-jump cutoff for an intensity level, falling back to the per-level
// default when unset or invalid.
func addRepMaxJumpPercent(settings Settings, label string) float64 {
	key := strings.ToLower(label)
	if v, ok := settings.AddRepMaxJumpPercents[key]; ok && v > 0 && v <= 100 {
		return v
	}
	if v, ok := DefaultAddRepMaxJumpPercents()[key]; ok {
		return v
	}
	return 2.5
}

func rirRangeFor(ex MesoExercise, settings Settings) RIRRange {
	if ex.IsCompound {
		return settings.CompoundRIR
	}
	return settings.IsolationRIR
}

// rirRangeForMesocycle returns the mesocycle's snapshotted RIR range for the
// exercise's intensity tier.
func rirRangeForMesocycle(m *Mesocycle, ex MesoExercise) RIRRange {
	if ex.IsCompound {
		return m.CompoundRIR
	}
	return m.IsolationRIR
}

// TargetRIR progresses from the configured start RIR to end RIR.
// RIR 0 means the last rep was completed without failure; RIR -1 represents
// an actual failed rep.
func TargetRIR(ex MesoExercise, week, weeks int, settings Settings) int {
	return targetRIRFromRange(ex, week, weeks, rirRangeFor(ex, settings), settings)
}

func targetRIRFromRange(ex MesoExercise, week, weeks int, r RIRRange, settings Settings) int {
	tw := trainingWeeks(weeks)
	if ex.Maintenance || settings.IsMaintenanceMuscle(ex.Muscle) || tw <= 1 {
		return r.Start
	}
	effectiveWeek := progressWeek(week, weeks)
	t := float64(effectiveWeek-1) / float64(tw-1)
	delta := float64(r.End-r.Start) * t
	if r.End < r.Start {
		return r.Start + int(math.Ceil(delta))
	}
	return r.Start + int(math.Round(delta))
}

func weeklyTargetWeightJumpPercent(ex MesoExercise, week, weeks int, settings Settings, intraJumpPercent float64) float64 {
	if week <= 1 {
		return 0
	}
	prevWeight := TargetWeight(ex, week-1, weeks, settings, intraJumpPercent)
	curWeight := TargetWeight(ex, week, weeks, settings, intraJumpPercent)
	if prevWeight <= 0 {
		return 0
	}
	if ex.Assisted {
		// For assisted exercises the weight counts down, so the gated jump is
		// the relative weekly reduction in assistance.
		if curWeight >= prevWeight {
			return 0
		}
		return (prevWeight - curWeight) / prevWeight * 100
	}
	if curWeight <= prevWeight {
		return 0
	}
	return (curWeight - prevWeight) / prevWeight * 100
}

func TargetReps(ex MesoExercise, week, weeks int, settings Settings, intraJumpPercent float64) int {
	start, end := ex.RepStart, ex.RepEnd
	if start <= 0 {
		start = 12
	}
	if end < start {
		end = start
	}
	if isDeloadWeek(weeks, week) {
		return max(1, start/2)
	}
	tw := trainingWeeks(weeks)
	if ex.DisableRepProgression || ex.Maintenance || settings.IsMaintenanceMuscle(ex.Muscle) || tw <= 1 || end == start {
		// Fixed-rep exercises keep repStart for every training week; the
		// exercise's linear ramp carries the progression on the load side.
		return start
	}
	label, _, _ := InferIntensity(ex, weeks, intraJumpPercent)
	maxJump := addRepMaxJumpPercent(settings, label)
	maxWeek := min(week, tw)
	reps := start
	prevPlanned := start
	for w := 2; w <= maxWeek; w++ {
		t := float64(w-1) / float64(tw-1)
		// ceil gives clean 6,7,8,9 and 13,14,15,15 progressions
		planned := start + int(math.Ceil(float64(end-start)*t))
		step := planned - prevPlanned
		prevPlanned = planned
		if step > 0 && weeklyTargetWeightJumpPercent(ex, w, weeks, settings, intraJumpPercent) <= maxJump {
			reps += step
		}
	}
	return reps
}

func effectiveSetReps(week *ExerciseWeek, setIndex, drop, fallbackFirst int) int {
	if week != nil && setIndex < len(week.Sets) {
		s := week.Sets[setIndex]
		if s.IgnoreForProgression {
			if s.TargetReps > 0 {
				return s.TargetReps
			}
			return perSetReps(fallbackFirst, setIndex, drop)
		}
		if s.Reps > 0 {
			return s.Reps
		}
		if s.TargetReps > 0 {
			return s.TargetReps
		}
	}
	return perSetReps(fallbackFirst, setIndex, drop)
}

func deloadSetReps(
	si, week1Effective, plannedFirstWeek, plannedPrevFirst int,
	prevWeek *ExerciseWeek,
	prevFirstReps, repDrop int,
) int {
	baseline := max(1, week1Effective/2)
	plannedLast := perSetReps(plannedPrevFirst, si, repDrop)
	effectiveLast := effectiveSetReps(prevWeek, si, repDrop, prevFirstReps)
	week1Delta := week1Effective - perSetReps(plannedFirstWeek, si, repDrop)
	return max(1, baseline+effectiveLast-plannedLast-week1Delta)
}

// HydrateTargets fills in every week/set target from the automatic progression
// model, preserving any logged values and feedback.
func HydrateTargets(m *Mesocycle, settings Settings) {
	if m == nil {
		return
	}
	if m.Weeks < 1 {
		m.Weeks = 5
	}
	if m.Units == "" {
		m.Units = settings.Units
	}
	if m.Units == "" {
		m.Units = "lb"
	}
	if m.Goal == "" {
		m.Goal = "bulk"
	}
	if m.Status == "" {
		m.Status = "active"
	}
	if m.CurrentWeek < 1 {
		m.CurrentWeek = 1
	}
	if m.CurrentWeek > m.Weeks {
		m.CurrentWeek = m.Weeks
	}
	settings = mesoSettings(m, settings)
	m.DeloadWeightCut = normalizeDeloadWeightCut(m.DeloadWeightCut)
	m.DaysPerWeek = countTrainingDays(m.Days, func(d MesoDay) string { return d.Name })
	for di := range m.Days {
		day := &m.Days[di]
		for ei := range day.Exercises {
			ex := &day.Exercises[ei]
			if ex.Sets < 1 {
				ex.Sets = 2
			}
			if ex.WeightIncrement <= 0 {
				ex.WeightIncrement = 5
			}
			if ex.RepStart <= 0 {
				ex.RepStart = 12
			}
			if ex.RepEnd < ex.RepStart {
				ex.RepEnd = ex.RepStart + 3
			}
			rir := rirRangeForMesocycle(m, *ex)
			ex.RIRStart = rir.Start
			ex.RIREnd = rir.End
			label, base, _ := InferIntensity(*ex, m.Weeks, m.IntraJumpPercent)
			repDrop := repDropPerSet(label)
			if ex.Maintenance || settings.IsMaintenanceMuscle(ex.Muscle) {
				label = "Maintenance"
			}
			ex.IntensityLabel = label
			ex.IntensityMultiplier = base
			// grow/shrink weeks slice
			for len(ex.Weeks) < m.Weeks {
				ex.Weeks = append(ex.Weeks, ExerciseWeek{Week: len(ex.Weeks) + 1})
			}
			if len(ex.Weeks) > m.Weeks {
				ex.Weeks = ex.Weeks[:m.Weeks]
			}

			week1Reps := 0
			var week1SetReps []int
			for wi := range ex.Weeks {
				week := &ex.Weeks[wi]
				week.Week = wi + 1
				deload := isDeloadWeek(m.Weeks, week.Week)
				tw := TargetWeight(*ex, week.Week, m.Weeks, settings, m.IntraJumpPercent)
				if deload && shouldCutDeloadWeight(m.DeloadWeightCut, di, len(m.Days)) {
					if ex.Assisted {
						// Less assistance is harder, so a deload *adds* assistance.
						tw = roundToIncrement(tw*2, ex.WeightIncrement)
					} else {
						tw = roundToIncrement(tw/2, ex.WeightIncrement)
					}
				}
				trir := targetRIRFromRange(*ex, week.Week, m.Weeks, rir, settings)
				setCount := ex.Sets
				if deload && len(ex.Weeks) > 0 && len(ex.Weeks[0].Sets) > 0 {
					setCount = len(ex.Weeks[0].Sets)
				} else if len(week.Sets) > 0 {
					setCount = len(week.Sets)
				}
				for len(week.Sets) < setCount {
					week.Sets = append(week.Sets, SetLog{Weight: tw})
				}
				if len(week.Sets) > setCount {
					week.Sets = week.Sets[:setCount]
				}

				plannedPrevFirst, plannedCurFirst := 0, 0
				var prevWeek *ExerciseWeek
				prevFirstReps := 0
				if wi > 0 {
					plannedPrevFirst = TargetReps(*ex, wi, m.Weeks, settings, m.IntraJumpPercent)
					plannedCurFirst = TargetReps(*ex, wi+1, m.Weeks, settings, m.IntraJumpPercent)
					prevWeek = &ex.Weeks[wi-1]
					prevFirstReps = effectiveSetReps(prevWeek, 0, repDrop, plannedPrevFirst)
				}
				plannedFirstWeek := 0
				if wi == 0 || deload {
					plannedFirstWeek = TargetReps(*ex, 1, m.Weeks, settings, m.IntraJumpPercent)
				}
				firstSetTarget := 0
				if wi == 0 {
					firstSetTarget = plannedFirstWeek
				}

				for si := range week.Sets {
					s := &week.Sets[si]
					var setReps int
					if wi == 0 {
						setReps = perSetReps(firstSetTarget, si, repDrop)
					} else if deload {
						week1Effective := 0
						if si < len(week1SetReps) {
							week1Effective = week1SetReps[si]
						} else {
							base := week1Reps
							if base <= 0 {
								base = plannedFirstWeek
							}
							week1Effective = effectiveSetReps(&ex.Weeks[0], si, repDrop, base)
						}
						setReps = deloadSetReps(
							si,
							week1Effective,
							plannedFirstWeek,
							plannedPrevFirst,
							prevWeek,
							prevFirstReps,
							repDrop,
						)
					} else {
						plannedCur := perSetReps(plannedCurFirst, si, repDrop)
						plannedPrev := perSetReps(plannedPrevFirst, si, repDrop)
						prevReps := effectiveSetReps(prevWeek, si, repDrop, prevFirstReps)
						setReps = max(1, prevReps+plannedCur-plannedPrev)
					}
					wasAutoWeight := s.Weight == 0 || s.Weight == s.TargetWeight
					wasAutoReps := s.Reps == 0 || s.Reps == s.TargetReps
					s.TargetWeight = tw
					s.TargetReps = setReps
					s.TargetRIR = trir
					s.RIR = trir
					if s.Weight == 0 && s.Reps == 0 {
						s.Weight = tw
						s.Reps = setReps
					} else {
						if wasAutoWeight {
							s.Weight = tw
						}
						if wasAutoReps {
							s.Reps = setReps
						}
					}
				}
				if wi == 0 {
					week1SetReps = week1SetReps[:0]
					for si := range week.Sets {
						week1SetReps = append(week1SetReps, effectiveSetReps(week, si, repDrop, firstSetTarget))
					}
					if len(week1SetReps) > 0 {
						week1Reps = week1SetReps[0]
					} else {
						week1Reps = firstSetTarget
					}
				}
			}
		}
	}

	// Set recommendations are muscle-group based: acute pump/effort comes from
	// this session, delayed soreness/joint from the next session that trains the
	// same muscle group.
	for di := range m.Days {
		for ei := range m.Days[di].Exercises {
			ex := &m.Days[di].Exercises[ei]
			for wi := range ex.Weeks {
				week := &ex.Weeks[wi]
				if isDeloadWeek(m.Weeks, week.Week) || m.DisableSetProgression {
					week.RecommendedSets = 0
					continue
				}
				if fb, ok := MuscleFeedbackForSession(m, di, wi, ex.Muscle); ok {
					week.RecommendedSets = CalculateSets(ex.Sets, fb)
				} else {
					week.RecommendedSets = 0
				}
			}
		}
	}
}

type DraftMuscleGroup struct {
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
	// DisableRepProgression is per-exercise: the builder sets it on the draft
	// muscle group and it lands on the mesocycle's exercise.
	DisableRepProgression bool `json:"disableRepProgression,omitempty"`
}

type DraftDay struct {
	ID           string             `json:"id"`
	Name         string             `json:"name"`
	Label        string             `json:"label,omitempty"`
	MuscleGroups []DraftMuscleGroup `json:"muscleGroups"`
}

type CreateMesocycleRequest struct {
	Name                  string   `json:"name"`
	Goal                  string   `json:"goal"`
	Units                 string   `json:"units"`
	Weeks                 int      `json:"weeks"`
	StartedAt             string   `json:"startedAt,omitempty"`
	SourceTemplate        string   `json:"sourceTemplate,omitempty"`
	IntraJumpPercent      *float64 `json:"intraJumpPercent,omitempty"`
	InterJumpPercent      *float64 `json:"interJumpPercent,omitempty"`
	DeloadWeightCut       string   `json:"deloadWeightCut,omitempty"`
	DisableSetProgression *bool    `json:"disableSetProgression,omitempty"`
	// CompoundRIR and IsolationRIR optionally override the global RIR ranges
	// from Settings for the new mesocycle. When nil, the new mesocycle
	// snapshots Settings.CompoundRIR / Settings.IsolationRIR at creation.
	CompoundRIR  *RIRRange  `json:"compoundRir,omitempty"`
	IsolationRIR *RIRRange  `json:"isolationRir,omitempty"`
	Notes        string     `json:"notes,omitempty"`
	Days         []DraftDay `json:"days"`
}

func findExerciseDefinition(id, name string, state State) (Exercise, bool) {
	id = strings.TrimSpace(id)
	name = strings.TrimSpace(name)
	if id != "" {
		for _, e := range state.CustomExercises {
			if e.ID == id {
				return e, true
			}
		}
		if e, ok := builtinExerciseByID[id]; ok {
			return e, true
		}
	}
	if name != "" {
		for _, e := range state.CustomExercises {
			if strings.EqualFold(e.Name, name) {
				return e, true
			}
		}
		if e, ok := builtinExerciseByName[strings.ToLower(name)]; ok {
			return e, true
		}
	}
	return Exercise{}, false
}

func CreateMesocycleFromDraft(req CreateMesocycleRequest, state State) Mesocycle {
	weeks := req.Weeks
	if weeks < 1 {
		if state.Settings.MesocycleWeeks > 0 {
			weeks = state.Settings.MesocycleWeeks
		} else {
			weeks = 5
		}
	}
	goal := req.Goal
	if goal == "" {
		goal = state.Settings.Goal
	}
	if goal == "" {
		goal = "bulk"
	}
	units := req.Units
	if units == "" {
		units = state.Settings.Units
	}
	if units == "" {
		units = "lb"
	}
	defaults := DefaultSettings()
	intraJump := defaults.IntraJumpPercents[goal]
	if v, ok := state.Settings.IntraJumpPercents[goal]; ok {
		intraJump = v
	}
	interJump := defaults.InterJumpPercents[goal]
	if v, ok := state.Settings.InterJumpPercents[goal]; ok {
		interJump = v
	}
	if req.IntraJumpPercent != nil {
		intraJump = *req.IntraJumpPercent
	}
	if req.InterJumpPercent != nil {
		interJump = *req.InterJumpPercent
	}
	name := strings.TrimSpace(req.Name)
	if name == "" {
		name = "Untitled mesocycle"
	}
	deloadWeightCut := req.DeloadWeightCut
	if deloadWeightCut == "" {
		deloadWeightCut = state.Settings.DeloadWeightCut
	}
	disableSetProgression := state.Settings.DisableSetProgression
	if req.DisableSetProgression != nil {
		disableSetProgression = *req.DisableSetProgression
	}
	// RIR ranges are snapshotted into the mesocycle at creation, so later
	// edits to Settings only apply to new mesocycles.
	settingsCompoundRIR := clampRIRRange(state.Settings.CompoundRIR)
	settingsIsolationRIR := clampRIRRange(state.Settings.IsolationRIR)
	compoundRIR := settingsCompoundRIR
	if req.CompoundRIR != nil {
		compoundRIR = clampRIRRange(*req.CompoundRIR)
	}
	isolationRIR := settingsIsolationRIR
	if req.IsolationRIR != nil {
		isolationRIR = clampRIRRange(*req.IsolationRIR)
	}
	m := Mesocycle{
		ID:                    newID("meso"),
		Name:                  name,
		Goal:                  goal,
		Units:                 units,
		Weeks:                 weeks,
		CreatedAt:             nowISO(),
		StartedAt:             normalizeStartDate(req.StartedAt),
		Status:                "active",
		SourceTemplate:        req.SourceTemplate,
		IntraJumpPercent:      intraJump,
		InterJumpPercent:      interJump,
		DeloadWeightCut:       normalizeDeloadWeightCut(deloadWeightCut),
		DisableSetProgression: disableSetProgression,
		CompoundRIR:           compoundRIR,
		IsolationRIR:          isolationRIR,
		CustomRIR:             rirRangesDiffer(compoundRIR, settingsCompoundRIR) || rirRangesDiffer(isolationRIR, settingsIsolationRIR),
		MaintenanceMuscles:    cloneStringSlice(state.Settings.MaintenanceMuscles),
		AddRepMaxJumpPercents: cloneFloatMap(state.Settings.AddRepMaxJumpPercents),
		LinearRampPercent:     normalizeLinearRampPercent(state.Settings.LinearRampPercent),
		Notes:                 req.Notes,
		CurrentWeek:           1,
		CurrentDay:            0,
	}
	if len(req.Days) == 0 {
		req.Days = []DraftDay{{Name: "Monday", Label: "Full Body"}}
	}
	names := dayNamesForCount(len(req.Days))
	for di, dd := range req.Days {
		day := MesoDay{
			ID:           dd.ID,
			Name:         dd.Name,
			Label:        dd.Label,
			MuscleGroups: []TemplateMuscleGroup{},
			Exercises:    []MesoExercise{},
		}
		if day.ID == "" {
			day.ID = newID("day")
		}
		if day.Name == "" {
			day.Name = names[di%len(names)]
		}
		for _, dg := range dd.MuscleGroups {
			day.MuscleGroups = append(day.MuscleGroups, TemplateMuscleGroup{
				ID:                    dg.ID,
				Muscle:                dg.Muscle,
				Secondary:             dg.Secondary,
				ExerciseID:            dg.ExerciseID,
				ExerciseName:          dg.ExerciseName,
				Sets:                  dg.Sets,
				RepStart:              dg.RepStart,
				RepEnd:                dg.RepEnd,
				Base10RM:              dg.Base10RM,
				WeightIncrement:       dg.WeightIncrement,
				Assisted:              dg.Assisted,
				DisableRepProgression: dg.DisableRepProgression,
			})
			if strings.TrimSpace(dg.ExerciseID) == "" && strings.TrimSpace(dg.ExerciseName) == "" {
				continue
			}
			def, ok := findExerciseDefinition(dg.ExerciseID, dg.ExerciseName, state)
			if !ok {
				def = Exercise{
					ID:              newID("ex"),
					Name:            dg.ExerciseName,
					Muscle:          dg.Muscle,
					Equipment:       "Other",
					RepStart:        12,
					RepEnd:          15,
					Base10RM:        50,
					WeightIncrement: 5,
					IsCompound:      false,
					Custom:          true,
				}
			}
			sets := dg.Sets
			if sets < 1 {
				sets = 2
			}
			increment := dg.WeightIncrement
			if increment <= 0 {
				increment = def.WeightIncrement
			}
			if increment <= 0 {
				increment = 5
			}
			base10RM := dg.Base10RM
			if base10RM <= 0 {
				base10RM = def.Base10RM
			}
			rir := rirRangeForMesocycle(&m, MesoExercise{IsCompound: def.IsCompound})
			// Derive starting reps from the exercise's intensity tier and the
			// configured RIR target instead of copying the catalog default, so
			// the range matches the mesocycle's RIR plan. Explicit draft reps
			// win; gaps fall back to the derived range and the end is never
			// below the start (mirrored by resolveDraftReps in the frontend).
			label, _, _ := InferIntensity(MesoExercise{RepStart: def.RepStart}, 1, 0)
			derivedStart, derivedEnd := defaultRepRangeForRIR(label, rir)
			repStart := dg.RepStart
			if repStart <= 0 {
				repStart = derivedStart
			}
			repEnd := dg.RepEnd
			if repEnd < repStart {
				repEnd = derivedEnd
			}
			if repEnd < repStart {
				repEnd = repStart + 3
			}
			me := MesoExercise{
				ID:                    newID("mex"),
				ExerciseID:            def.ID,
				Name:                  def.Name,
				Muscle:                def.Muscle,
				SecondaryMuscles:      def.SecondaryMuscles,
				Equipment:             def.Equipment,
				VideoURL:              def.VideoURL,
				RepStart:              repStart,
				RepEnd:                repEnd,
				Base10RM:              base10RM,
				WeightIncrement:       increment,
				IsCompound:            def.IsCompound,
				RIRStart:              rir.Start,
				RIREnd:                rir.End,
				IntensityTechnique:    dg.IntensityTechnique,
				Maintenance:           dg.Maintenance,
				Assisted:              dg.Assisted || def.Assisted,
				Sets:                  sets,
				DisableRepProgression: dg.DisableRepProgression,
			}
			if me.Muscle == "" {
				me.Muscle = dg.Muscle
			}
			day.Exercises = append(day.Exercises, me)
		}
		m.Days = append(m.Days, day)
	}
	HydrateTargets(&m, state.Settings)
	return m
}

func latestFeedback(ex MesoExercise) *Biofeedback {
	last := len(ex.Weeks) - 1
	if len(ex.Weeks) > 1 {
		last--
	}
	for i := last; i >= 0; i-- {
		if ex.Weeks[i].Feedback != nil {
			return ex.Weeks[i].Feedback
		}
	}
	return nil
}

func estimateRepsAtWeight(oldReps int, oldWeight, newWeight float64) int {
	if oldReps <= 0 || oldWeight <= 0 || newWeight <= 0 {
		return oldReps
	}
	// Epley: 1RM = weight * (1 + reps / 30)
	reps := (oldWeight/newWeight)*(float64(oldReps)+30) - 30
	return clamp(int(math.Round(reps)), 1, oldReps)
}

func nextProgressionTargets(pe MesoExercise, jump float64) (base10RM float64, repStart, repEnd int) {
	base10RM = pe.Base10RM
	repStart, repEnd = pe.RepStart, pe.RepEnd
	if base10RM <= 0 {
		return base10RM, repStart, repEnd
	}
	label, _, _ := InferIntensity(pe, 1, 0)
	if pe.Assisted {
		// Mirrored progression: shed assistance between mesocycles when the
		// jump survives rounding; otherwise add reps at the same assistance.
		if label == "Heavy" {
			delta := math.Max(2.5, base10RM*jump/100)
			reduced := base10RM - delta
			if reduced < pe.WeightIncrement {
				reduced = pe.WeightIncrement
			}
			return roundToIncrement(reduced, pe.WeightIncrement), repStart, repEnd
		}
		candidate := roundToIncrement(base10RM*(1-jump/100), pe.WeightIncrement)
		if candidate < base10RM {
			return candidate, repStart, repEnd
		}
		return base10RM, repStart + 1, repEnd + 1
	}
	lightRange := repEnd >= 20
	if lightRange {
		candidate := roundToIncrement(base10RM*(1+jump/100), pe.WeightIncrement)
		if candidate > base10RM {
			// Crossing into the Light tier at the end of a mesocycle re-estimates
			// reps downward instead of carrying high reps into heavier weight.
			if repStart < 20 {
				repStart = estimateRepsAtWeight(repStart, base10RM, candidate)
				repEnd = max(repStart, estimateRepsAtWeight(repEnd, base10RM, candidate))
			}
			return candidate, repStart, repEnd
		}
		// Already Light and rounding left weight flat: force a load increase
		// and re-estimate reps downward instead of adding a rep.
		candidate = roundToIncrement(base10RM+pe.WeightIncrement, pe.WeightIncrement)
		repStart = estimateRepsAtWeight(repStart, base10RM, candidate)
		repEnd = max(repStart, estimateRepsAtWeight(repEnd, base10RM, candidate))
		return candidate, repStart, repEnd
	}
	if label == "Heavy" {
		delta := math.Max(2.5, base10RM*jump/100)
		return roundToIncrement(base10RM+delta, pe.WeightIncrement), repStart, repEnd
	}
	// Moderate double progression: add weight when the percentage survives
	// rounding; otherwise add a rep.
	candidate := roundToIncrement(base10RM*(1+jump/100), pe.WeightIncrement)
	if candidate > base10RM {
		return candidate, repStart, repEnd
	}
	return base10RM, repStart + 1, repEnd + 1
}

// NextMesocycle creates the next mesocycle with automatic starting weight, set
// and rep progression based on the previous mesocycle's feedback and logs.
func NextMesocycle(prev Mesocycle, settings Settings) Mesocycle {
	jump := prev.InterJumpPercent
	next := prev
	next.ID = newID("meso")
	next.Name = prev.Name + " (Next)"
	next.CreatedAt = nowISO()
	next.StartedAt = nowISO()
	next.Status = "active"
	next.CurrentWeek = 1
	next.CurrentDay = 0
	next.InterJumpPercent = jump
	next.CompoundRIR = prev.CompoundRIR
	next.IsolationRIR = prev.IsolationRIR
	// The next mesocycle is a new one: settings-derived defaults (maintenance
	// muscles, rep-progression jump cutoffs, linear ramp) are snapshotted fresh
	// from the current Settings.
	next.MaintenanceMuscles = cloneStringSlice(settings.MaintenanceMuscles)
	next.AddRepMaxJumpPercents = cloneFloatMap(settings.AddRepMaxJumpPercents)
	next.LinearRampPercent = normalizeLinearRampPercent(settings.LinearRampPercent)
	next.Days = make([]MesoDay, len(prev.Days))
	for di := range prev.Days {
		pd := prev.Days[di]
		nd := MesoDay{
			ID:           pd.ID,
			Name:         pd.Name,
			Label:        pd.Label,
			MuscleGroups: append([]TemplateMuscleGroup{}, pd.MuscleGroups...),
			Exercises:    make([]MesoExercise, len(pd.Exercises)),
		}
		for ei := range pd.Exercises {
			pe := pd.Exercises[ei]
			ne := pe
			ne.Weeks = nil
			ne.SecondaryMuscles = append([]string{}, pe.SecondaryMuscles...)
			maintenance := pe.Maintenance || settings.IsMaintenanceMuscle(pe.Muscle)
			if !maintenance && jump > 0 {
				// Set progression from biofeedback, unless the previous
				// mesocycle disabled it (the flag carries over).
				if !prev.DisableSetProgression {
					if fb := latestFeedback(pe); feedbackComplete(fb) {
						newSets := CalculateSets(pe.Sets, MapBiofeedback(*fb))
						// Minimal pump + soreness (< 4) should add at least one set next meso.
						if fb.Pump+fb.Soreness < 4 && newSets <= pe.Sets {
							newSets = pe.Sets + 1
						}
						ne.Sets = clamp(newSets, 1, 8)
					}
				}

				// Starting weight / rep progression.
				ne.Base10RM, ne.RepStart, ne.RepEnd = nextProgressionTargets(pe, jump)
				if pe.DisableRepProgression {
					// Fixed reps stay frozen between mesocycles too; only the
					// load carries progression into the next block.
					ne.RepStart, ne.RepEnd = pe.RepStart, pe.RepEnd
				}
			}
			nd.Exercises[ei] = ne
		}
		next.Days[di] = nd
	}
	HydrateTargets(&next, settings)
	return next
}
