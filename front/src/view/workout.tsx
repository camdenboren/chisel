// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import * as React from "react";
import {
  Check,
  MoreVertical,
  Info,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Dumbbell,
  TrendingUp,
  FileText,
  Pencil,
  ListChecks,
  Flag,
  RotateCcw,
  Weight,
  CalendarDays,
} from "lucide-react";
import type {
  Biofeedback,
  Exercise,
  ExerciseWeek,
  Mesocycle,
  MesoDay,
  MesoExercise,
  SetLog,
  Settings,
} from "@/util/types";
import { INTENSITY_TECHNIQUES } from "@/util/types";
import {
  hydrateTargets,
  inferIntensity,
  isMaintenanceExercise,
  muscleSessionFeedbackParts,
  targetWeight,
  uid,
} from "@/util/progression";
import { deepClone } from "@/util/utils";
import {
  fromDateInputValue,
  programWorkoutDate,
  toDateInputValue,
} from "@/util/date";
import { Button } from "@/comp/ui/button";
import { Badge } from "@/comp/ui/badge";
import { Input } from "@/comp/ui/input";
import { NumberInput } from "@/comp/ui/number-input";
import { Textarea } from "@/comp/ui/textarea";
import { Progress } from "@/comp/ui/progress";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/comp/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/comp/ui/dialog";
import {
  ExerciseDetailDialog,
  ExercisePickerDialog,
} from "@/comp/exercise-dialogs";
import { FeedbackDialog } from "@/comp/feedback-dialog";

function fmtDate(
  iso: string,
  weekIdx: number,
  dayName: string,
  fallbackDayIdx: number,
) {
  const d = programWorkoutDate(iso, weekIdx, dayName, fallbackDayIdx);
  return d
    .toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    })
    .toUpperCase();
}

function getWeek(ex: MesoExercise, wi: number): ExerciseWeek {
  return ex.weeks[wi] || { week: wi + 1, sets: [] };
}

type ProgressionPrompt =
  | {
      kind: "weight";
      exerciseIdx: number;
      setIdx: number;
      value: number;
    }
  | {
      kind: "sets";
      exerciseIdx: number;
      newCount: number;
      removeIndex?: number;
    };

function createSetLog(ex: MesoExercise, last?: SetLog): SetLog {
  return {
    weight: last?.targetWeight ?? ex.base10rm,
    reps: last?.targetReps ?? ex.repStart,
    targetWeight: last?.targetWeight ?? ex.base10rm,
    targetReps: last?.targetReps ?? ex.repStart,
    targetRir: last?.targetRir ?? ex.rirStart ?? 0,
    done: false,
  };
}

function resizeWeekSets(ex: MesoExercise, week: ExerciseWeek, count: number) {
  while (week.sets.length < count) {
    week.sets.push(createSetLog(ex, week.sets[week.sets.length - 1]));
  }
  if (week.sets.length > count) week.sets.length = count;
}

function sharesMuscle(ex: MesoExercise, targetMuscle: string): boolean {
  const target = targetMuscle.toLowerCase();
  return (
    ex.muscle.toLowerCase() === target ||
    !!ex.secondaryMuscles?.some((muscle) => muscle.toLowerCase() === target)
  );
}

export function WorkoutView({
  meso,
  settings,
  library,
  customExercises,
  onUpdate,
  onSummary,
}: {
  meso: Mesocycle;
  settings: Settings;
  library: Exercise[];
  customExercises: Exercise[];
  onUpdate: (meso: Mesocycle, immediate?: boolean) => void;
  onSummary: () => void;
}) {
  const [navStep, setNavStep] = React.useState<"day" | "week">("day");
  const [weekIdx, setWeekIdx] = React.useState(
    Math.max(0, meso.currentWeek - 1),
  );
  const [dayIdx, setDayIdx] = React.useState(
    Math.min(
      Math.max(0, meso.currentDay || 0),
      Math.max(0, meso.days.length - 1),
    ),
  );
  const [detail, setDetail] = React.useState<MesoExercise | null>(null);
  const [feedbackTarget, setFeedbackTarget] = React.useState<{
    dayIdx: number;
    exIdx: number;
  } | null>(null);
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [notesOpen, setNotesOpen] = React.useState(false);
  const [notesDraft, setNotesDraft] = React.useState("");
  const [renameOpen, setRenameOpen] = React.useState(false);
  const [renameDraft, setRenameDraft] = React.useState(meso.name);
  const [startDateOpen, setStartDateOpen] = React.useState(false);
  const [startDateDraft, setStartDateDraft] = React.useState(() =>
    toDateInputValue(meso.startedAt),
  );
  const [relabelOpen, setRelabelOpen] = React.useState(false);
  const [relabelDraft, setRelabelDraft] = React.useState("");
  const [progressOpen, setProgressOpen] = React.useState(false);
  const [progressionPrompt, setProgressionPrompt] =
    React.useState<ProgressionPrompt | null>(null);
  const promptedWeights = React.useRef(new Map<string, number>());

  React.useEffect(() => {
    if (weekIdx >= meso.weeks) setWeekIdx(Math.max(0, meso.weeks - 1));
    if (dayIdx >= meso.days.length)
      setDayIdx(Math.max(0, meso.days.length - 1));
  }, [meso.weeks, meso.days.length, weekIdx, dayIdx]);

  const day: MesoDay | undefined = meso.days[dayIdx];
  const currentWeek = weekIdx + 1;

  function goPrevious() {
    if (navStep === "week") {
      if (weekIdx > 0) setWeekIdx(weekIdx - 1);
      return;
    }
    if (dayIdx > 0) setDayIdx(dayIdx - 1);
    else if (weekIdx > 0) {
      setWeekIdx(weekIdx - 1);
      setDayIdx(Math.max(0, meso.days.length - 1));
    }
  }

  function goNext() {
    if (navStep === "week") {
      if (weekIdx < meso.weeks - 1) setWeekIdx(weekIdx + 1);
      return;
    }
    if (dayIdx < meso.days.length - 1) setDayIdx(dayIdx + 1);
    else if (weekIdx < meso.weeks - 1) {
      setWeekIdx(weekIdx + 1);
      setDayIdx(0);
    }
  }

  const atNavStart =
    navStep === "week" ? weekIdx === 0 : weekIdx === 0 && dayIdx === 0;
  const atNavEnd =
    navStep === "week"
      ? weekIdx >= meso.weeks - 1
      : weekIdx >= meso.weeks - 1 && dayIdx >= meso.days.length - 1;

  function updateMeso(mutator: (m: Mesocycle) => void, immediate = false) {
    const next = deepClone(meso);
    mutator(next);
    onUpdate(next, immediate);
  }

  function updateExercise(
    ei: number,
    mutator: (ex: MesoExercise) => void,
    immediate = false,
  ) {
    updateMeso((m) => {
      const d = m.days[dayIdx];
      if (!d || !d.exercises[ei]) return;
      mutator(d.exercises[ei]);
    }, immediate);
  }

  function updateSet(
    ei: number,
    si: number,
    patch: Partial<SetLog>,
    immediate = false,
  ) {
    updateExercise(
      ei,
      (ex) => {
        const week = getWeek(ex, weekIdx);
        if (!week.sets[si]) return;
        Object.assign(week.sets[si], patch);
      },
      immediate,
    );
  }

  function updateStartReps(ei: number, value: number) {
    const repStart = Math.max(1, Math.round(value));
    updateExercise(ei, (ex) => {
      const oldStart = Math.max(1, ex.repStart || 12);
      const oldEnd = Math.max(oldStart, ex.repEnd || oldStart + 3);
      const rangeWidth = Math.max(0, oldEnd - oldStart);
      ex.repStart = repStart;
      ex.repEnd = repStart + rangeWidth;
      // Reset auto-managed set targets so the new intensity band reprices
      // weights and re-drops reps for the latter sets in this exercise.
      for (const week of ex.weeks) {
        for (const set of week.sets) {
          if (set.done) continue;
          set.weight = 0;
          set.reps = 0;
        }
      }
    });
  }

  function adjustExerciseSets(ei: number, newCount: number) {
    const count = Math.max(1, Math.min(12, newCount));
    const current = day?.exercises[ei]
      ? getWeek(day.exercises[ei], weekIdx).sets.length
      : count;
    if (count === current) return;
    updateExercise(
      ei,
      (ex) => {
        if (!ex.weeks[weekIdx])
          ex.weeks[weekIdx] = { week: currentWeek, sets: [] };
        resizeWeekSets(ex, ex.weeks[weekIdx], count);
      },
      true,
    );
    setProgressionPrompt({ kind: "sets", exerciseIdx: ei, newCount: count });
  }

  function removeSet(ei: number, si: number) {
    const current = day?.exercises[ei]
      ? getWeek(day.exercises[ei], weekIdx).sets.length
      : 0;
    if (current <= 1) return;
    const newCount = current - 1;
    updateExercise(
      ei,
      (ex) => {
        if (!ex.weeks[weekIdx]) return;
        ex.weeks[weekIdx].sets.splice(si, 1);
      },
      true,
    );
    setProgressionPrompt({
      kind: "sets",
      exerciseIdx: ei,
      newCount,
      removeIndex: si,
    });
  }

  function applyWeightCourseCorrection(ei: number, si: number, value: number) {
    updateMeso((m) => {
      const d = m.days[dayIdx];
      const ex = d?.exercises[ei];
      if (!ex) return;
      if (!ex.weeks[weekIdx])
        ex.weeks[weekIdx] = { week: currentWeek, sets: [] };
      const set = ex.weeks[weekIdx].sets[si];
      if (!set) return;
      const oldTarget =
        set.targetWeight ||
        targetWeight(ex, currentWeek, m.weeks, settings, m.intraJumpPercent);
      set.weight = value;
      if (value > 0) {
        if (oldTarget > 0) {
          ex.base10rm =
            Math.round(ex.base10rm * (value / oldTarget) * 100) / 100;
        } else {
          const intensity = inferIntensity(ex, m.weeks, m.intraJumpPercent);
          if (intensity.base > 0) {
            ex.base10rm = Math.round((value / intensity.base) * 100) / 100;
          }
        }
      }
      hydrateTargets(m, settings);
      for (let wi = weekIdx; wi < m.weeks; wi++) {
        const week = ex.weeks[wi];
        if (!week) continue;
        week.sets.forEach((s, idx) => {
          if (s.done) return;
          if (wi === weekIdx && idx === si) {
            s.weight = value;
          } else if (s.targetWeight > 0) {
            s.weight = s.targetWeight;
          }
        });
      }
    }, true);
  }

  function applySetsCourseCorrection(
    ei: number,
    newCount: number,
    removeIndex?: number,
  ) {
    updateMeso((m) => {
      const d = m.days[dayIdx];
      const ex = d?.exercises[ei];
      if (!ex) return;
      ex.sets = newCount;
      for (let wi = 0; wi < ex.weeks.length; wi++) {
        const week = ex.weeks[wi];
        if (
          wi !== weekIdx &&
          removeIndex !== undefined &&
          removeIndex < week.sets.length
        ) {
          week.sets.splice(removeIndex, 1);
        }
        resizeWeekSets(ex, week, newCount);
      }
      hydrateTargets(m, settings);
    }, true);
  }

  function maybePromptWeight(ei: number, si: number) {
    const ex = day?.exercises[ei];
    if (!ex) return;
    const set = getWeek(ex, weekIdx).sets[si];
    if (!set || set.weight === set.targetWeight) return;
    const key = `${dayIdx}:${ei}:${weekIdx}:${si}`;
    if (promptedWeights.current.get(key) === set.weight) return;
    promptedWeights.current.set(key, set.weight);
    setProgressionPrompt({
      kind: "weight",
      exerciseIdx: ei,
      setIdx: si,
      value: set.weight,
    });
  }

  function resolveProgressionPrompt(progressFuture: boolean) {
    const prompt = progressionPrompt;
    if (!prompt) return;
    if (progressFuture) {
      if (prompt.kind === "weight") {
        applyWeightCourseCorrection(
          prompt.exerciseIdx,
          prompt.setIdx,
          prompt.value,
        );
      } else {
        applySetsCourseCorrection(
          prompt.exerciseIdx,
          prompt.newCount,
          prompt.removeIndex,
        );
      }
    }
    setProgressionPrompt(null);
  }

  function applyFeedback(
    ei: number,
    feedback: Biofeedback,
    recommendedSets: number,
    applySets: boolean,
  ) {
    updateExercise(
      ei,
      (ex) => {
        if (!ex.weeks[weekIdx])
          ex.weeks[weekIdx] = { week: currentWeek, sets: [] };
        ex.weeks[weekIdx].feedback = feedback;
        ex.weeks[weekIdx].recommendedSets = recommendedSets;
        if (applySets && recommendedSets > 0) {
          ex.sets = recommendedSets;
          for (let wi = 0; wi < meso.weeks; wi++) {
            if (!ex.weeks[wi]) ex.weeks[wi] = { week: wi + 1, sets: [] };
            resizeWeekSets(ex, ex.weeks[wi], recommendedSets);
          }
        }
      },
      true,
    );
  }

  function addExercise(ex: Exercise) {
    updateMeso((m) => {
      const d = m.days[dayIdx];
      if (!d) return;
      const weeks = Array.from({ length: m.weeks }, (_, wi) => ({
        week: wi + 1,
        sets: Array.from({ length: 2 }, () => ({
          weight: 0,
          reps: 0,
          done: false,
          targetWeight: 0,
          targetReps: 0,
          targetRir: 0,
        })),
      }));
      d.exercises.push({
        id: uid("mex"),
        exerciseId: ex.id,
        name: ex.name,
        muscle: ex.muscle,
        secondaryMuscles: ex.secondaryMuscles,
        equipment: ex.equipment,
        videoUrl: ex.videoUrl,
        repStart: ex.repStart,
        repEnd: ex.repEnd,
        base10rm: ex.base10rm,
        weightIncrement: ex.weightIncrement,
        isCompound: ex.isCompound,
        sets: 2,
        weeks,
      });
    }, true);
  }

  function resetCurrentDay() {
    updateMeso((m) => {
      const d = m.days[dayIdx];
      if (!d) return;
      for (const ex of d.exercises) {
        const week = getWeek(ex, weekIdx);
        for (const s of week.sets) {
          s.done = false;
          s.weight = s.targetWeight;
          s.reps = s.targetReps;
        }
      }
    }, true);
  }

  const doneSets = day
    ? day.exercises.reduce(
        (acc, ex) =>
          acc + getWeek(ex, weekIdx).sets.filter((s) => s.done).length,
        0,
      )
    : 0;
  const totalSets = day
    ? day.exercises.reduce(
        (acc, ex) => acc + getWeek(ex, weekIdx).sets.length,
        0,
      )
    : 0;
  const progress = totalSets ? Math.round((doneSets / totalSets) * 100) : 0;

  if (!day) {
    return (
      <div className="rounded-xl border p-8 text-center text-muted-foreground">
        No workout days in this mesocycle yet.
      </div>
    );
  }

  const feedbackExercise = feedbackTarget
    ? meso.days[feedbackTarget.dayIdx]?.exercises[feedbackTarget.exIdx]
    : null;
  const feedbackWeek = feedbackExercise
    ? getWeek(feedbackExercise, weekIdx)
    : null;
  const feedbackContext =
    feedbackExercise && feedbackTarget
      ? muscleSessionFeedbackParts(
          meso,
          feedbackTarget.dayIdx,
          weekIdx,
          feedbackExercise.muscle,
          feedbackExercise.id,
        )
      : undefined;
  const feedbackHasEarlierHit = feedbackExercise
    ? meso.days
        .slice(0, dayIdx)
        .some((prevDay) =>
          prevDay.exercises.some((ex) =>
            sharesMuscle(ex, feedbackExercise.muscle),
          ),
        )
    : false;
  const isDeloadWeek = meso.weeks > 1 && weekIdx === meso.weeks - 1;
  const isFirstHalfOfWeek = dayIdx < Math.ceil(meso.days.length / 2);
  const feedbackMode: "full" | "recovery-only" | "none" = isDeloadWeek
    ? isFirstHalfOfWeek
      ? "recovery-only"
      : "none"
    : "full";

  return (
    <div className="space-y-5" data-testid="workout-view">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
        <div className="space-y-1">
          <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {meso.name}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold sm:text-2xl">
              WEEK {currentWeek} DAY {dayIdx + 1}{" "}
              <span className="font-normal text-muted-foreground">
                {day.name}
              </span>
            </h1>
            <Badge variant="success">
              {fmtDate(meso.startedAt, weekIdx, day.name, dayIdx)}
            </Badge>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <div
            className="flex items-center gap-0.5 rounded-md border bg-background p-0.5"
            role="group"
            aria-label="Navigation step"
          >
            {(["day", "week"] as const).map((step) => (
              <button
                key={step}
                type="button"
                aria-pressed={navStep === step}
                data-testid={`nav-step-${step}`}
                onClick={() => setNavStep(step)}
                className={`rounded-sm px-2 py-1 text-[10px] font-medium tracking-wide uppercase transition-colors ${
                  navStep === step
                    ? "bg-secondary text-secondary-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                {step}
              </button>
            ))}
          </div>
          <Button
            variant="outline"
            size="icon-sm"
            disabled={atNavStart}
            onClick={goPrevious}
            aria-label={
              navStep === "week" ? "Previous week" : "Previous workout"
            }
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            disabled={atNavEnd}
            onClick={goNext}
            aria-label={navStep === "week" ? "Next week" : "Next workout"}
          >
            <ChevronRight className="size-4" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Workout menu"
                data-testid="workout-menu"
              >
                <MoreVertical className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>Mesocycle</DropdownMenuLabel>
              <DropdownMenuItem
                onSelect={() => {
                  setNotesDraft(meso.notes || "");
                  setNotesOpen(true);
                }}
              >
                <FileText className="size-4" /> View notes
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  setRenameDraft(meso.name);
                  setRenameOpen(true);
                }}
              >
                <Pencil className="size-4" /> Rename
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  setStartDateDraft(toDateInputValue(meso.startedAt));
                  setStartDateOpen(true);
                }}
              >
                <CalendarDays className="size-4" /> Change start date
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setProgressOpen(true)}>
                <TrendingUp className="size-4" /> Progressions
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onSummary}>
                <ListChecks className="size-4" /> Summary
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  updateMeso((m) => {
                    m.status = "completed";
                  }, true)
                }
              >
                <Flag className="size-4" /> End
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Workout</DropdownMenuLabel>
              <DropdownMenuItem
                onSelect={() => {
                  setNotesDraft(day.label || "");
                  setRelabelDraft(day.label || "");
                  setNotesOpen(true);
                }}
              >
                <Pencil className="size-4" /> New note
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  setRelabelDraft(day.label || "");
                  setRelabelOpen(true);
                }}
              >
                <Pencil className="size-4" /> Relabel
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setPickerOpen(true)}>
                <Plus className="size-4" /> Add exercise
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setPickerOpen(true)}>
                <Weight className="size-4" /> Bodyweight
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={resetCurrentDay}>
                <RotateCcw className="size-4" /> Reset
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={goNext}>
                <Flag className="size-4" /> End
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-45 flex-1">
          <Progress value={progress} />
        </div>
        <span
          className="text-xs text-muted-foreground"
          data-testid="workout-progress"
        >
          {doneSets}/{totalSets} sets logged · {progress}%
        </span>
        {day.label && <Badge variant="outline">{day.label}</Badge>}
        {settings.maintenanceMuscles.length > 0 && (
          <Badge variant="muted">
            Maintenance: {settings.maintenanceMuscles.join(", ")}
          </Badge>
        )}
      </div>

      {day.exercises.length === 0 && (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <p className="mb-3 text-sm text-muted-foreground">
            No exercises for this workout yet.
          </p>
          <Button onClick={() => setPickerOpen(true)}>
            <Plus className="size-4" /> Add exercise
          </Button>
        </div>
      )}

      <div className="space-y-6">
        {day.exercises.map((ex, ei) => {
          const week = getWeek(ex, weekIdx);
          const maintenance = isMaintenanceExercise(ex, settings);
          return (
            <div key={ex.id} className="space-y-3" data-testid="exercise-card">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="uppercase">
                      {ex.muscle}
                    </Badge>
                    {ex.secondaryMuscles?.map((m) => (
                      <Badge key={m} variant="muted" className="uppercase">
                        {m} · secondary
                      </Badge>
                    ))}
                    {maintenance && (
                      <Badge variant="secondary">Maintenance</Badge>
                    )}
                    {ex.intensityTechnique && (
                      <Badge variant="default">{ex.intensityTechnique}</Badge>
                    )}
                    {week.feedback && (
                      <Badge variant="success">Feedback saved</Badge>
                    )}
                  </div>
                  <h2 className="truncate text-base font-medium sm:text-lg">
                    {ex.name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="uppercase">{ex.equipment}</span>
                    <span>·</span>
                    <label className="inline-flex items-center gap-1">
                      <span>Start reps</span>
                      <NumberInput
                        min={1}
                        max={100}
                        step={1}
                        value={ex.repStart || 12}
                        onChange={(value) => updateStartReps(ei, value)}
                        className="h-6 w-14 px-1 text-center text-xs"
                        aria-label={`${ex.name} start reps`}
                        data-testid="workout-rep-start"
                      />
                    </label>
                    <span>·</span>
                    <span>
                      {ex.intensityLabel || "Auto"} intensity (
                      {Math.round((ex.intensityMultiplier || 0) * 100)}% 10RM)
                    </span>
                    <span>·</span>
                    <span>
                      Target {week.sets[0]?.targetWeight ?? 0} {meso.units} ×{" "}
                      {week.sets[0]?.targetReps ?? ex.repStart}
                    </span>
                    {!isDeloadWeek && (
                      <>
                        <span>·</span>
                        <span>
                          RIR {ex.rirStart ?? 3}→
                          {(ex.rirEnd ?? 0) < 0 ? "failure" : ex.rirEnd}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setDetail(ex)}
                    aria-label={`${ex.name} info`}
                  >
                    <Info className="size-4" />
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`${ex.name} menu`}
                      >
                        <MoreVertical className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                      {feedbackMode !== "none" && (
                        <DropdownMenuItem
                          onSelect={() => {
                            setFeedbackTarget({ dayIdx, exIdx: ei });
                          }}
                        >
                          <ListChecks className="size-4" />{" "}
                          {feedbackMode === "recovery-only"
                            ? "Log soreness & joint"
                            : "Log biofeedback"}
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        onSelect={() =>
                          adjustExerciseSets(ei, week.sets.length + 1)
                        }
                      >
                        <Plus className="size-4" /> Add set
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() =>
                          adjustExerciseSets(ei, week.sets.length - 1)
                        }
                      >
                        <Trash2 className="size-4" /> Remove set
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuSub>
                        <DropdownMenuSubTrigger>
                          Intensity technique
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent>
                          <DropdownMenuRadioGroup
                            value={ex.intensityTechnique || ""}
                            onValueChange={(v) =>
                              updateExercise(
                                ei,
                                (e) => {
                                  e.intensityTechnique = v;
                                },
                                true,
                              )
                            }
                          >
                            {INTENSITY_TECHNIQUES.map((t) => (
                              <DropdownMenuRadioItem
                                key={t || "straight"}
                                value={t}
                              >
                                {t || "Straight"}
                              </DropdownMenuRadioItem>
                            ))}
                          </DropdownMenuRadioGroup>
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                      <DropdownMenuItem
                        onSelect={() =>
                          updateExercise(
                            ei,
                            (e) => {
                              e.maintenance = !e.maintenance;
                            },
                            true,
                          )
                        }
                      >
                        <Weight className="size-4" />{" "}
                        {ex.maintenance
                          ? "Unset maintenance"
                          : "Set maintenance"}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() =>
                          updateMeso((m) => {
                            const d = m.days[dayIdx];
                            const copy = deepClone(d.exercises[ei]);
                            copy.id = uid("mex");
                            copy.name = `${copy.name} (copy)`;
                            d.exercises.splice(ei + 1, 0, copy);
                          }, true)
                        }
                      >
                        <Dumbbell className="size-4" /> Duplicate
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() =>
                          updateMeso((m) => {
                            m.days[dayIdx].exercises.splice(ei, 1);
                          }, true)
                        }
                      >
                        <Trash2 className="size-4" /> Remove exercise
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              <div className="rounded-lg border">
                <div className="hidden grid-cols-[52px_minmax(0,1fr)_minmax(0,1fr)_56px] gap-3 border-b px-3 py-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase sm:grid">
                  <div />
                  <div>Weight</div>
                  <div>Reps</div>
                  <div className="text-center">Log</div>
                </div>
                {week.sets.map((set, si) => (
                  <div
                    key={si}
                    className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_44px] items-center gap-2 border-b px-3 py-2 last:border-b-0 sm:grid-cols-[52px_minmax(0,1fr)_minmax(0,1fr)_56px] sm:gap-3"
                  >
                    <div className="flex items-center gap-1 sm:gap-2">
                      <span className="hidden text-xs text-muted-foreground sm:block">
                        {si + 1}
                      </span>
                      <span className="text-[11px] text-muted-foreground sm:hidden">
                        Target {set.targetWeight}×{set.targetReps}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        className="hidden sm:inline-flex"
                        onClick={() => removeSet(ei, si)}
                        aria-label="Remove set"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                    <div className="relative">
                      <NumberInput
                        step={ex.weightIncrement > 0 ? ex.weightIncrement : 5}
                        value={set.weight}
                        onChange={(value) => {
                          promptedWeights.current.delete(
                            `${dayIdx}:${ei}:${weekIdx}:${si}`,
                          );
                          updateSet(ei, si, { weight: value });
                        }}
                        onBlur={() => maybePromptWeight(ei, si)}
                        className="h-9 pr-8 text-center"
                        aria-label={`${ex.name} set ${si + 1} weight`}
                        data-testid="weight-input"
                      />
                      <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[10px] text-muted-foreground">
                        {meso.units}
                      </span>
                    </div>
                    <div className="relative">
                      <NumberInput
                        min={0}
                        value={set.reps}
                        onChange={(value) => {
                          if (weekIdx === 0 && si === 0) {
                            updateStartReps(ei, value);
                            return;
                          }
                          updateSet(ei, si, { reps: value });
                        }}
                        className="h-9 pr-10 text-center"
                        aria-label={`${ex.name} set ${si + 1} reps`}
                        data-testid="reps-input"
                      />
                      {!isDeloadWeek && (
                        <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[10px] text-muted-foreground">
                          {(set.targetRir ?? set.rir ?? 2) < 0
                            ? "Fail"
                            : `RIR ${set.targetRir ?? set.rir ?? 2}`}
                        </span>
                      )}
                    </div>
                    <div className="flex justify-center">
                      <Button
                        variant={set.done ? "default" : "outline"}
                        size="icon-sm"
                        className={
                          set.done
                            ? "bg-emerald-600 text-white hover:bg-emerald-600/90"
                            : ""
                        }
                        onClick={() => {
                          const nextDone = !set.done;
                          updateSet(ei, si, { done: nextDone }, true);
                          if (
                            nextDone &&
                            !week.feedback &&
                            feedbackMode !== "none"
                          ) {
                            setFeedbackTarget({ dayIdx, exIdx: ei });
                          }
                        }}
                        aria-label={`Log ${ex.name} set ${si + 1}`}
                        data-testid="log-button"
                      >
                        <Check className="size-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              {week.feedback && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>Joint {week.feedback.joint}/4</span>
                  <span>· Soreness {week.feedback.soreness}/4</span>
                  {!isDeloadWeek && (
                    <>
                      <span>· Pump {week.feedback.pump}/3</span>
                      <span>· Volume {week.feedback.volume}/4</span>
                    </>
                  )}
                  {!isDeloadWeek && week.recommendedSets ? (
                    <Badge variant="outline">
                      Next sets: {week.recommendedSets}
                    </Badge>
                  ) : null}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex justify-center">
        <Button variant="outline" onClick={() => setPickerOpen(true)}>
          <Plus className="size-4" /> Add exercise
        </Button>
      </div>

      <ExercisePickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        library={library}
        customExercises={customExercises}
        onSelect={addExercise}
      />
      <ExerciseDetailDialog
        exercise={detail}
        open={!!detail}
        onOpenChange={(v) => !v && setDetail(null)}
      />
      <FeedbackDialog
        open={!!feedbackTarget && feedbackMode !== "none"}
        onOpenChange={(v) => !v && setFeedbackTarget(null)}
        exercise={feedbackMode !== "none" ? feedbackExercise || null : null}
        sets={feedbackExercise?.sets || 1}
        initial={feedbackWeek?.feedback}
        context={feedbackContext}
        showRecovery={
          feedbackMode === "recovery-only" ||
          weekIdx > 0 ||
          feedbackHasEarlierHit
        }
        showPumpVolume={feedbackMode === "full"}
        onSave={(fb, rec, apply) => {
          if (feedbackTarget)
            applyFeedback(feedbackTarget.exIdx, fb, rec, apply);
        }}
      />

      <Dialog
        open={!!progressionPrompt}
        onOpenChange={(v) => !v && setProgressionPrompt(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Update future workouts?</DialogTitle>
            <DialogDescription>
              {progressionPrompt?.kind === "weight"
                ? `${day?.exercises[progressionPrompt.exerciseIdx]?.name || "This exercise"} was changed to ${progressionPrompt.value} ${meso.units}. Should future workouts progress relative to this change, or keep the original progression?`
                : `${day?.exercises[progressionPrompt?.exerciseIdx ?? 0]?.name || "This exercise"} was changed to ${progressionPrompt?.newCount} sets. Should future workouts progress relative to this change, or keep the original progression?`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setProgressionPrompt(null)}
            >
              Keep original progression
            </Button>
            <Button onClick={() => resolveProgressionPrompt(true)}>
              Progress from change
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={notesOpen} onOpenChange={setNotesOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mesocycle notes</DialogTitle>
            <DialogDescription>
              Notes are private to your account.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={6}
            value={notesDraft}
            onChange={(e) => setNotesDraft(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setNotesOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                updateMeso((m) => {
                  m.notes = notesDraft;
                }, true);
                setNotesOpen(false);
              }}
            >
              Save notes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={startDateOpen} onOpenChange={setStartDateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change start date</DialogTitle>
          </DialogHeader>
          <Input
            type="date"
            value={startDateDraft}
            onChange={(e) => setStartDateDraft(e.target.value)}
            data-testid="mesocycle-start-date-input"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setStartDateOpen(false)}>
              Cancel
            </Button>
            <Button
              data-testid="mesocycle-start-date-save"
              onClick={() => {
                updateMeso((m) => {
                  m.startedAt = fromDateInputValue(startDateDraft);
                }, true);
                setStartDateOpen(false);
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename mesocycle</DialogTitle>
          </DialogHeader>
          <Input
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                updateMeso((m) => {
                  m.name = renameDraft.trim() || m.name;
                }, true);
                setRenameOpen(false);
              }}
            >
              Rename
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={relabelOpen} onOpenChange={setRelabelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Relabel workout</DialogTitle>
          </DialogHeader>
          <Input
            value={relabelDraft}
            onChange={(e) => setRelabelDraft(e.target.value)}
            placeholder="e.g. Upper Body"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRelabelOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                updateMeso((m) => {
                  m.days[dayIdx].label = relabelDraft;
                }, true);
                setRelabelOpen(false);
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={progressOpen} onOpenChange={setProgressOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Progressions</DialogTitle>
            <DialogDescription>
              Automatic weekly targets inferred from each exercise's starting
              rep count. Weekly ramp: {meso.intraJumpPercent}% · next-meso jump:{" "}
              {meso.interJumpPercent}% ({meso.goal}).
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] space-y-3 overflow-y-auto">
            {meso.days
              .flatMap((d) => d.exercises)
              .map((ex) => (
                <div key={ex.id} className="rounded-lg border p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium">{ex.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {ex.muscle} · {ex.intensityLabel || "Auto"} ·{" "}
                        {ex.repStart}-{ex.repEnd} reps · 10RM {ex.base10rm}{" "}
                        {meso.units}
                      </div>
                    </div>
                    {ex.intensityTechnique && (
                      <Badge>{ex.intensityTechnique}</Badge>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {Array.from({ length: meso.weeks }, (_, wi) => {
                      const s = getWeek(ex, wi).sets[0];
                      return (
                        <div
                          key={wi}
                          className="rounded-md bg-muted/50 px-2 py-1.5 text-xs"
                        >
                          <div className="text-muted-foreground">
                            wk {wi + 1}
                          </div>
                          <div className="font-medium">
                            {s?.targetWeight ?? 0} {meso.units} ×{" "}
                            {s?.targetReps ?? ex.repStart}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
