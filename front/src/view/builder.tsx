// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import * as React from "react";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Dumbbell,
  ChevronDown,
  GripVertical,
} from "lucide-react";
import type {
  CreateMesocycleRequest,
  DraftDay,
  DraftMuscleGroup,
  Exercise,
  RIRRange,
  Settings,
  Template,
} from "@/util/types";
import {
  DAY_NAMES,
  INTENSITY_TECHNIQUES,
  MUSCLE_GROUPS,
  defaultDayNames,
} from "@/util/types";
import { countTrainingDays, uid } from "@/util/progression";
import { fromDateInputValue, toDateInputValue } from "@/util/date";
import { Button } from "@/comp/ui/button";
import { Input } from "@/comp/ui/input";
import { NumberInput } from "@/comp/ui/number-input";
import { Label } from "@/comp/ui/label";
import { Badge } from "@/comp/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/comp/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/comp/ui/select";
import { Checkbox } from "@/comp/ui/checkbox";
import {
  ExerciseDetailDialog,
  ExercisePickerDialog,
} from "@/comp/exercise-dialogs";

export function BuilderView({
  mode,
  title,
  initialName = "",
  initialDays,
  sourceTemplate,
  initialWeeks = 4,
  initialUnits = "lb",
  initialGoal = "bulk",
  initialCategory = "Custom",
  initialSex = "All",
  initialDescription = "",
  initialStartDate,
  initialDeloadWeightCut,
  initialDisableSetProgression,
  initialCompoundRir,
  initialIsolationRir,
  initialCustomRir,
  editingMesocycle = false,
  settings,
  library,
  customExercises,
  onBack,
  onSaveTemplate,
  onCreateMesocycle,
  onUpdateMesocycle,
}: {
  mode: "mesocycle" | "template";
  title?: string;
  initialName?: string;
  initialDays?: DraftDay[];
  sourceTemplate?: string;
  initialWeeks?: number;
  initialUnits?: string;
  initialGoal?: string;
  initialCategory?: string;
  initialSex?: string;
  initialDescription?: string;
  initialStartDate?: string;
  initialDeloadWeightCut?: string;
  initialDisableSetProgression?: boolean;
  initialCompoundRir?: RIRRange;
  initialIsolationRir?: RIRRange;
  initialCustomRir?: boolean;
  editingMesocycle?: boolean;
  settings: Settings;
  library: Exercise[];
  customExercises: Exercise[];
  onBack: () => void;
  onSaveTemplate: (tpl: Partial<Template>) => Promise<void>;
  onCreateMesocycle: (req: CreateMesocycleRequest) => Promise<void>;
  onUpdateMesocycle?: (req: CreateMesocycleRequest) => Promise<void>;
}) {
  const [name, setName] = React.useState(initialName);
  const [days, setDays] = React.useState<DraftDay[]>(
    initialDays && initialDays.length
      ? initialDays
      : [{ id: uid("day"), name: "Monday", label: "", muscleGroups: [] }],
  );
  const [picker, setPicker] = React.useState<{
    day: number;
    group: number;
    muscle?: string;
  } | null>(null);
  const [muscleDialogDay, setMuscleDialogDay] = React.useState<number | null>(
    null,
  );
  const [muscleChoice, setMuscleChoice] = React.useState("Chest");
  const [muscleSecondary, setMuscleSecondary] = React.useState(false);
  const [detail, setDetail] = React.useState<Exercise | null>(null);
  const [showCreate, setShowCreate] = React.useState(false);
  const [showSaveTemplate, setShowSaveTemplate] = React.useState(false);
  const [weeks, setWeeks] = React.useState(initialWeeks);
  const [units, setUnits] = React.useState(initialUnits);
  const [goal, setGoal] = React.useState(initialGoal);
  const [startDate, setStartDate] = React.useState(() =>
    toDateInputValue(initialStartDate || new Date().toISOString()),
  );
  const [deloadWeightCut, setDeloadWeightCut] = React.useState(
    initialDeloadWeightCut || settings.deloadWeightCut || "none",
  );
  const [disableSetProgression, setDisableSetProgression] = React.useState(
    initialDisableSetProgression ?? settings.disableSetProgression ?? false,
  );
  // The toggle reflects whether the mesocycle's RIR ranges diverged from the
  // defaults when they were assigned, not merely whether ranges exist (every
  // mesocycle now carries a snapshot).
  const [customRir, setCustomRir] = React.useState(initialCustomRir ?? false);
  const [compoundRir, setCompoundRir] = React.useState<RIRRange>(
    initialCompoundRir || settings.compoundRir,
  );
  const [isolationRir, setIsolationRir] = React.useState<RIRRange>(
    initialIsolationRir || settings.isolationRir,
  );
  const [tplCategory, setTplCategory] = React.useState(initialCategory);
  const [tplSex, setTplSex] = React.useState(initialSex);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [dragSource, setDragSource] = React.useState<{
    day: number;
    group: number;
  } | null>(null);
  const [dragOver, setDragOver] = React.useState<{
    day: number;
    group: number | null;
  } | null>(null);

  const allExercises = React.useMemo(
    () => [...customExercises, ...library],
    [customExercises, library],
  );

  function updateDay(di: number, patch: Partial<DraftDay>) {
    setDays((d) => d.map((day, i) => (i === di ? { ...day, ...patch } : day)));
  }
  function addDay() {
    setDays((d) => {
      const nextCount = d.length + 1;
      const names = defaultDayNames(nextCount);
      const existingNames = new Set(d.map((day) => day.name));
      let nextName = names[nextCount - 1];
      if (existingNames.has(nextName)) {
        nextName =
          DAY_NAMES.find((dayName) => !existingNames.has(dayName)) ?? nextName;
      }
      const next = [
        ...d,
        {
          id: uid("day"),
          name: nextName,
          label: "",
          muscleGroups: [],
        },
      ];
      if (nextCount === 4) {
        return next.map((day, index) =>
          day.name === DAY_NAMES[index] ? { ...day, name: names[index] } : day,
        );
      }
      return next;
    });
  }
  function removeDay(di: number) {
    setDays((d) => d.filter((_, i) => i !== di));
  }
  function addMuscleGroup() {
    if (muscleDialogDay === null) return;
    const di = muscleDialogDay;
    setDays((d) =>
      d.map((day, i) =>
        i === di
          ? {
              ...day,
              muscleGroups: [
                ...day.muscleGroups,
                {
                  id: uid("mg"),
                  muscle: muscleChoice,
                  secondary: muscleSecondary,
                  sets: 2,
                  intensityTechnique: "",
                  maintenance: false,
                },
              ],
            }
          : day,
      ),
    );
    setMuscleDialogDay(null);
    setMuscleSecondary(false);
  }
  function updateGroup(
    di: number,
    gi: number,
    patch: Partial<DraftMuscleGroup>,
  ) {
    setDays((d) =>
      d.map((day, i) =>
        i === di
          ? {
              ...day,
              muscleGroups: day.muscleGroups.map((g, j) =>
                j === gi ? { ...g, ...patch } : g,
              ),
            }
          : day,
      ),
    );
  }
  function removeGroup(di: number, gi: number) {
    setDays((d) =>
      d.map((day, i) =>
        i === di
          ? {
              ...day,
              muscleGroups: day.muscleGroups.filter((_, j) => j !== gi),
            }
          : day,
      ),
    );
  }
  function moveGroup(
    fromDay: number,
    fromGroup: number,
    toDay: number,
    toIndex: number | null,
  ) {
    setDays((current) => {
      const source = current[fromDay]?.muscleGroups[fromGroup];
      if (!source) return current;
      const next = current.map((day) => ({
        ...day,
        muscleGroups: [...day.muscleGroups],
      }));
      next[fromDay].muscleGroups.splice(fromGroup, 1);
      const target = next[toDay];
      if (!target) return current;
      let index = toIndex === null ? target.muscleGroups.length : toIndex;
      if (toIndex !== null && fromDay === toDay && fromGroup < toIndex) {
        index -= 1;
      }
      index = Math.max(0, Math.min(index, target.muscleGroups.length));
      target.muscleGroups.splice(index, 0, source);
      return next;
    });
  }

  async function submitMeso() {
    setBusy(true);
    setError("");
    try {
      const req: CreateMesocycleRequest = {
        name: name.trim() || "Untitled mesocycle",
        goal,
        units,
        weeks,
        startedAt: fromDateInputValue(startDate),
        sourceTemplate,
        intraJumpPercent: settings.intraJumpPercents[goal] ?? 0,
        interJumpPercent: settings.interJumpPercents[goal] ?? 0,
        deloadWeightCut,
        disableSetProgression,
        // Send the mesocycle's RIR ranges when custom is enabled, and reset
        // to the current defaults when the user explicitly disabled a
        // previously custom range. Omitting them (custom off, unchanged)
        // keeps whatever ranges the mesocycle already runs with, so saving
        // other fields never retargets it.
        ...(customRir || initialCustomRir
          ? {
              compoundRir: customRir
                ? { ...compoundRir }
                : { ...settings.compoundRir },
              isolationRir: customRir
                ? { ...isolationRir }
                : { ...settings.isolationRir },
            }
          : {}),
        days,
      };
      if (editingMesocycle && onUpdateMesocycle) {
        await onUpdateMesocycle(req);
      } else {
        await onCreateMesocycle(req);
      }
      setShowCreate(false);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : editingMesocycle
            ? "Failed to update mesocycle"
            : "Failed to create mesocycle",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitTemplate() {
    setBusy(true);
    setError("");
    try {
      await onSaveTemplate({
        name: name.trim() || "Untitled template",
        category: tplCategory,
        sex: tplSex,
        daysPerWeek: countTrainingDays(days),
        weeks,
        description: initialDescription || undefined,
        workouts: days.map((d) => ({
          id: d.id,
          name: d.name,
          label: d.label,
          muscleGroups: d.muscleGroups.map((g) => ({
            ...g,
            id: g.id || uid("mg"),
          })),
        })),
      });
      setShowSaveTemplate(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save template");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4" data-testid="builder-view">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onBack}
            aria-label="Back"
          >
            <ArrowLeft className="size-4" />
          </Button>
          <div>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                mode === "mesocycle"
                  ? "Untitled mesocycle"
                  : "Untitled template"
              }
              className="h-8 max-w-xs border-0 px-0 text-lg font-semibold shadow-none focus-visible:ring-0"
              data-testid="builder-name"
            />
            <p className="text-xs text-muted-foreground">
              {title ||
                (mode === "mesocycle"
                  ? "Plan a mesocycle"
                  : "Create a template")}
              {sourceTemplate ? ` · Generated from ${sourceTemplate}` : ""}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {mode === "mesocycle" ? (
            <Button
              onClick={() => setShowCreate(true)}
              data-testid="create-mesocycle-open"
            >
              {editingMesocycle ? "Save changes" : "Create mesocycle"}
            </Button>
          ) : (
            <Button
              onClick={() => setShowSaveTemplate(true)}
              data-testid="save-template-open"
            >
              Save template
            </Button>
          )}
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Drag exercises by the handle to reorder them or move them between days.
        Two workouts on the same day count as one training day.
      </p>

      <div className="flex gap-4 overflow-x-auto pb-4">
        {days.map((day, di) => (
          <div
            key={day.id || di}
            className={`w-75 shrink-0 space-y-3 rounded-xl border bg-card p-3 transition-colors ${
              dragOver?.day === di && dragOver.group === null
                ? "border-primary ring-1 ring-primary/40"
                : ""
            }`}
            onDragOver={(e) => {
              if (!dragSource) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              setDragOver({ day: di, group: null });
            }}
            onDrop={(e) => {
              if (!dragSource) return;
              e.preventDefault();
              e.stopPropagation();
              moveGroup(dragSource.day, dragSource.group, di, null);
              setDragSource(null);
              setDragOver(null);
            }}
          >
            <div className="flex items-center gap-2">
              <Select
                value={day.name}
                onValueChange={(v) => updateDay(di, { name: v })}
              >
                <SelectTrigger className="h-9 flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DAY_NAMES.map((n) => (
                    <SelectItem key={n} value={n}>
                      {n}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => removeDay(di)}
                aria-label="Remove day"
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
            <Input
              value={day.label || ""}
              onChange={(e) => updateDay(di, { label: e.target.value })}
              placeholder="Workout label (e.g. Upper)"
              className="h-8 text-sm"
            />
            {day.muscleGroups.map((group, gi) => {
              const def = allExercises.find((e) => e.id === group.exerciseId);
              const dragging =
                dragSource?.day === di && dragSource.group === gi;
              const dropTarget = dragOver?.day === di && dragOver.group === gi;
              return (
                <div
                  key={group.id || gi}
                  className={`space-y-2 rounded-lg border bg-background/60 p-3 transition-colors ${
                    dropTarget ? "border-primary ring-1 ring-primary/40" : ""
                  } ${dragging ? "opacity-50" : ""}`}
                  onDragOver={(e) => {
                    if (!dragSource) return;
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = "move";
                    setDragOver({ day: di, group: gi });
                  }}
                  onDrop={(e) => {
                    if (!dragSource) return;
                    e.preventDefault();
                    e.stopPropagation();
                    moveGroup(dragSource.day, dragSource.group, di, gi);
                    setDragSource(null);
                    setDragOver(null);
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          setDragSource({ day: di, group: gi });
                          e.dataTransfer.effectAllowed = "move";
                          e.dataTransfer.setData("text/plain", `${di}:${gi}`);
                        }}
                        onDragEnd={() => {
                          setDragSource(null);
                          setDragOver(null);
                        }}
                        aria-label="Drag to move exercise"
                        title="Drag to move exercise"
                        className="cursor-grab text-muted-foreground hover:text-foreground active:cursor-grabbing"
                      >
                        <GripVertical className="size-4" />
                      </button>
                      <Badge
                        variant={group.secondary ? "secondary" : "default"}
                        className="uppercase"
                      >
                        {group.muscle}
                      </Badge>
                      <button
                        type="button"
                        className="text-[10px] text-muted-foreground underline-offset-2 hover:underline"
                        onClick={() =>
                          updateGroup(di, gi, { secondary: !group.secondary })
                        }
                      >
                        {group.secondary ? "secondary" : "primary"}
                      </button>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => removeGroup(di, gi)}
                      aria-label="Remove muscle group"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                  {group.exerciseId || group.exerciseName ? (
                    <div className="flex items-center justify-between gap-2 rounded-md border border-dashed p-2">
                      <button
                        type="button"
                        className="flex min-w-0 items-center gap-2 text-left text-sm"
                        onClick={() => def && setDetail(def)}
                      >
                        <Dumbbell className="size-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate">
                          {def?.name || group.exerciseName}
                        </span>
                      </button>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() =>
                          setPicker({
                            day: di,
                            group: gi,
                            muscle: group.muscle,
                          })
                        }
                        aria-label="Change exercise"
                      >
                        <ChevronDown className="size-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="w-full rounded-md border border-dashed p-2 text-left text-sm text-muted-foreground hover:bg-accent"
                      onClick={() =>
                        setPicker({ day: di, group: gi, muscle: group.muscle })
                      }
                    >
                      Choose an exercise
                    </button>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-[11px] text-muted-foreground">
                        Sets
                      </Label>
                      <Input
                        type="number"
                        min={1}
                        max={10}
                        value={group.sets}
                        onChange={(e) =>
                          updateGroup(di, gi, {
                            sets: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="h-8"
                      />
                    </div>
                    <div>
                      <Label className="text-[11px] text-muted-foreground">
                        Increment ({units})
                      </Label>
                      <NumberInput
                        min={0.25}
                        step={0.25}
                        value={
                          group.weightIncrement ?? def?.weightIncrement ?? 5
                        }
                        onChange={(value) =>
                          updateGroup(di, gi, { weightIncrement: value })
                        }
                        className="h-8"
                        data-testid="builder-increment"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-[11px] text-muted-foreground">
                        10RM ({units})
                      </Label>
                      <NumberInput
                        min={0}
                        step={
                          group.weightIncrement ?? def?.weightIncrement ?? 5
                        }
                        value={group.base10rm ?? def?.base10rm ?? 0}
                        onChange={(value) =>
                          updateGroup(di, gi, { base10rm: value })
                        }
                        className="h-8"
                        data-testid="builder-base10rm"
                      />
                    </div>
                    <div>
                      <Label className="text-[11px] text-muted-foreground">
                        Technique
                      </Label>
                      <Select
                        value={group.intensityTechnique || "straight"}
                        onValueChange={(v) =>
                          updateGroup(di, gi, {
                            intensityTechnique: v === "straight" ? "" : v,
                          })
                        }
                      >
                        <SelectTrigger className="h-8">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="straight">Straight</SelectItem>
                          {INTENSITY_TECHNIQUES.filter(Boolean).map((t) => (
                            <SelectItem key={t} value={t}>
                              {t}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Checkbox
                      checked={!!group.maintenance}
                      onCheckedChange={(v) =>
                        updateGroup(di, gi, { maintenance: !!v })
                      }
                    />
                    Keep this exercise at maintenance
                  </label>
                  {/* Per-exercise progression override: fixed reps for the whole
                      mesocycle, with the Settings linear load ramp standing in
                      for the missing rep progressions. */}
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Checkbox
                      checked={!!group.disableRepProgression}
                      disabled={group.maintenance}
                      onCheckedChange={(v) =>
                        updateGroup(di, gi, { disableRepProgression: !!v })
                      }
                      data-testid={`builder-fixed-reps-${di}-${gi}`}
                    />
                    Disable rep progression for this exercise
                  </label>
                </div>
              );
            })}
            <Button
              variant="outline"
              className="w-full"
              onClick={() => setMuscleDialogDay(di)}
            >
              <Plus className="size-4" /> Add a muscle group
            </Button>
            {dragSource && (
              <div className="rounded-md border border-dashed px-2 py-1.5 text-center text-[10px] text-muted-foreground">
                Drop here to move to {day.name}
              </div>
            )}
          </div>
        ))}
        <div className="w-55 shrink-0">
          <Button variant="outline" className="w-full" onClick={addDay}>
            <Plus className="size-4" /> Add day
          </Button>
        </div>
      </div>

      <Dialog
        open={muscleDialogDay !== null}
        onOpenChange={(v) => !v && setMuscleDialogDay(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Muscle groups</DialogTitle>
            <DialogDescription>
              Choose a muscle group to add to this day.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-1">
            {MUSCLE_GROUPS.map((m) => (
              <button
                key={m}
                type="button"
                className={`flex items-center gap-3 rounded-md border px-3 py-2 text-left text-sm ${
                  muscleChoice === m
                    ? "border-primary bg-accent"
                    : "hover:bg-accent/60"
                }`}
                onClick={() => setMuscleChoice(m)}
              >
                <span
                  className={`size-4 rounded-full border ${muscleChoice === m ? "border-primary bg-primary" : ""}`}
                />
                {m}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={muscleSecondary}
              onCheckedChange={(v) => setMuscleSecondary(!!v)}
            />
            Secondary muscle group
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMuscleDialogDay(null)}>
              Cancel
            </Button>
            <Button onClick={addMuscleGroup}>Add muscle group</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ExercisePickerDialog
        open={picker !== null}
        onOpenChange={(v) => !v && setPicker(null)}
        library={library}
        customExercises={customExercises}
        initialMuscle={picker?.muscle}
        onSelect={(ex) => {
          if (!picker) return;
          updateGroup(picker.day, picker.group, {
            exerciseId: ex.id,
            exerciseName: ex.name,
            muscle: picker.muscle || ex.muscle,
            // Starting reps are derived from the exercise's intensity tier
            // and the configured RIR target at mesocycle creation, so clear
            // any reps carried over from a previously picked exercise.
            repStart: undefined,
            repEnd: undefined,
            base10rm: ex.base10rm || 0,
            weightIncrement: ex.weightIncrement || 5,
          });
        }}
      />
      <ExerciseDetailDialog
        exercise={detail}
        open={!!detail}
        onOpenChange={(v) => !v && setDetail(null)}
      />

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-2xl">
              {editingMesocycle
                ? "Update your mesocycle"
                : "Create your mesocycle"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Mesocycle name</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Upper Body Emphasis"
              />
            </div>
            <div className="space-y-2">
              <Label>Start date</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                data-testid="mesocycle-start-date-input"
              />
              <p className="text-xs text-muted-foreground">
                Choose a future date to plan ahead.
              </p>
            </div>
            <div className="space-y-2">
              <Label>How many weeks will you train (including deload)?</Label>
              <div className="grid grid-cols-4 overflow-hidden rounded-md border">
                {[4, 5, 6, 8].map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setWeeks(w)}
                    className={`py-2 text-sm font-medium ${weeks === w ? "bg-primary text-primary-foreground" : "hover:bg-accent"}`}
                  >
                    {w}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Label className="text-xs text-muted-foreground">
                  Custom weeks
                </Label>
                <NumberInput
                  min={1}
                  max={12}
                  value={weeks}
                  onChange={setWeeks}
                  className="h-8 w-24"
                  data-testid="mesocycle-weeks-input"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>What units do you use for measuring weight?</Label>
              <div className="grid grid-cols-2 overflow-hidden rounded-md border">
                {[
                  ["lb", "LB"],
                  ["kg", "KG"],
                ].map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setUnits(v)}
                    className={`py-2 text-sm font-medium ${units === v ? "bg-primary text-primary-foreground" : "hover:bg-accent"}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label>Progression goal</Label>
              <Select value={goal} onValueChange={setGoal}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bulk">
                    Bulk · +{settings.intraJumpPercents.bulk ?? 7.5}% intra / +
                    {settings.interJumpPercents.bulk ?? 5}% inter
                  </SelectItem>
                  <SelectItem value="cut">
                    Cut · +{settings.intraJumpPercents.cut ?? 5}% intra / +
                    {settings.interJumpPercents.cut ?? 2.5}% inter
                  </SelectItem>
                  <SelectItem value="maintenance">
                    Maintenance · {settings.intraJumpPercents.maintenance ?? 0}%
                    intra / {settings.interJumpPercents.maintenance ?? 0}% inter
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Deload weight cut</Label>
              <Select
                value={deloadWeightCut}
                onValueChange={setDeloadWeightCut}
              >
                <SelectTrigger data-testid="mesocycle-deload-weight-cut">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  <SelectItem value="full">Entire deload week</SelectItem>
                  <SelectItem value="second-half">
                    Second half of deload week
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <label className="flex cursor-pointer items-start gap-2 rounded-md border p-3 text-sm">
              <Checkbox
                checked={disableSetProgression}
                onCheckedChange={(v) => setDisableSetProgression(!!v)}
                className="mt-0.5"
                data-testid="mesocycle-disable-set-progression"
              />
              <span>
                <span className="font-medium">Disable set progression</span>
                <span className="block text-xs text-muted-foreground">
                  Keep the set count fixed for this mesocycle. Weight and rep
                  progression continue as usual.
                </span>
              </span>
            </label>
            <div className="space-y-2">
              <label className="flex cursor-pointer items-start gap-2 rounded-md border p-3 text-sm">
                <Checkbox
                  checked={customRir}
                  onCheckedChange={(v) => setCustomRir(!!v)}
                  className="mt-0.5"
                  data-testid="mesocycle-custom-rir"
                />
                <span>
                  <span className="font-medium">Custom RIR targets</span>
                  <span className="block text-xs text-muted-foreground">
                    Override the RIR ranges from your settings for this
                    mesocycle. Unchecking keeps the RIR targets this mesocycle
                    already runs with.
                  </span>
                </span>
              </label>
              {customRir && (
                <div
                  className="grid gap-3 rounded-md border p-3 sm:grid-cols-2"
                  data-testid="mesocycle-custom-rir-inputs"
                >
                  {(
                    [
                      ["Compounds", compoundRir, setCompoundRir, "compound"],
                      [
                        "Isolations",
                        isolationRir,
                        setIsolationRir,
                        "isolation",
                      ],
                    ] as const
                  ).map(([label, range, setRange, key]) => (
                    <div key={key} className="space-y-2">
                      <div className="text-xs font-medium">{label}</div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label className="text-xs">Start RIR</Label>
                          <NumberInput
                            min={-1}
                            max={4}
                            value={range.start}
                            onChange={(value) =>
                              setRange({ ...range, start: value })
                            }
                            data-testid={`mesocycle-${key}-rir-start`}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">End RIR</Label>
                          <NumberInput
                            min={-1}
                            max={4}
                            value={range.end}
                            onChange={(value) =>
                              setRange({ ...range, end: value })
                            }
                            data-testid={`mesocycle-${key}-rir-end`}
                          />
                        </div>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {range.start} RIR →{" "}
                        {range.end < 0 ? "Failure" : `${range.end} RIR`}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button
              onClick={submitMeso}
              disabled={busy}
              data-testid="create-mesocycle-submit"
            >
              {busy
                ? editingMesocycle
                  ? "Saving…"
                  : "Creating…"
                : editingMesocycle
                  ? "Save changes"
                  : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showSaveTemplate} onOpenChange={setShowSaveTemplate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save template</DialogTitle>
            <DialogDescription>
              Save these days so you can reuse them when planning a mesocycle.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Template name</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="My template"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Input
                  value={tplCategory}
                  onChange={(e) => setTplCategory(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Audience</Label>
                <Select value={tplSex} onValueChange={setTplSex}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All</SelectItem>
                    <SelectItem value="Male">Male</SelectItem>
                    <SelectItem value="Female">Female</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowSaveTemplate(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={submitTemplate}
              disabled={busy}
              data-testid="save-template-submit"
            >
              {busy ? "Saving…" : "Save template"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
