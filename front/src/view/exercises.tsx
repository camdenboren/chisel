// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import * as React from "react";
import {
  Plus,
  MoreVertical,
  Pencil,
  Trash2,
  Copy,
  TrendingDown,
} from "lucide-react";
import type { Exercise } from "@/util/types";
import { MUSCLE_GROUPS } from "@/util/types";
import { Button } from "@/comp/ui/button";
import { Badge } from "@/comp/ui/badge";
import { Input } from "@/comp/ui/input";
import { Label } from "@/comp/ui/label";
import { Textarea } from "@/comp/ui/textarea";
import { Checkbox } from "@/comp/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/comp/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/comp/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/comp/ui/dropdown-menu";
import { FilterChip, FilterGroup } from "@/comp/filters";
import { ExerciseDetailDialog } from "@/comp/exercise-dialogs";

const emptyExercise = (): Partial<Exercise> => ({
  name: "",
  muscle: "Chest",
  equipment: "Machine",
  secondaryMuscles: [],
  repStart: 12,
  repEnd: 15,
  base10rm: 50,
  weightIncrement: 5,
  isCompound: false,
  assisted: false,
  notes: "",
});

function ExerciseCard({
  ex,
  builtIn,
  onOpen,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  ex: Exercise;
  builtIn: boolean;
  onOpen: () => void;
  onEdit?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
}) {
  return (
    <div
      className="flex items-center justify-between gap-3 border-b p-4 last:border-b-0"
      data-testid="exercise-card"
    >
      <button
        type="button"
        className="min-w-0 flex-1 text-left"
        onClick={onOpen}
      >
        <div className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          {ex.muscle}
        </div>
        <div className="truncate font-medium">{ex.name}</div>
        <div className="mt-1 flex flex-wrap gap-1.5">
          <Badge variant="muted">{ex.equipment}</Badge>
          <Badge variant="outline">
            {ex.isCompound ? "Compound" : "Isolation"}
          </Badge>
          {ex.assisted && (
            <Badge
              variant="outline"
              title="Assisted machine — logged weight counts down as you get stronger"
            >
              <TrendingDown /> Assisted
            </Badge>
          )}
          <Badge variant="outline">{builtIn ? "Built-in" : "Saved"}</Badge>
        </div>
      </button>
      {(onEdit || onDuplicate || onDelete) && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`${ex.name} actions`}
            >
              <MoreVertical className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {onEdit && (
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil className="size-4" /> Edit
              </DropdownMenuItem>
            )}
            {onDuplicate && (
              <DropdownMenuItem onSelect={onDuplicate}>
                <Copy className="size-4" /> Create new from exercise
              </DropdownMenuItem>
            )}
            {onDelete && (
              <DropdownMenuItem variant="destructive" onSelect={onDelete}>
                <Trash2 className="size-4" /> Delete
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

export function ExercisesView({
  builtinExercises,
  customExercises,
  onCreate,
  onUpdate,
  onDelete,
}: {
  builtinExercises: Exercise[];
  customExercises: Exercise[];
  onCreate: (ex: Partial<Exercise>) => Promise<void>;
  onUpdate: (id: string, ex: Partial<Exercise>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [muscle, setMuscle] = React.useState("All");
  const [equipment, setEquipment] = React.useState("All");
  const [type, setType] = React.useState<"all" | "builtin" | "saved">("all");
  const [movement, setMovement] = React.useState<
    "all" | "compound" | "isolation"
  >("all");
  const [detail, setDetail] = React.useState<Exercise | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Exercise | null>(null);
  const [form, setForm] = React.useState<Partial<Exercise>>(emptyExercise());
  const [secondary, setSecondary] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const allExercises = React.useMemo(() => {
    const seen = new Set<string>();
    return [
      ...builtinExercises.map((ex) => ({ ex, builtIn: true })),
      ...customExercises.map((ex) => ({ ex, builtIn: false })),
    ].filter(({ ex }) => {
      if (seen.has(ex.id)) return false;
      seen.add(ex.id);
      return true;
    });
  }, [builtinExercises, customExercises]);

  const muscleOptions = React.useMemo(() => {
    const extra = allExercises
      .map(({ ex }) => ex.muscle)
      .filter((m) => m && !MUSCLE_GROUPS.includes(m));
    return Array.from(new Set([...MUSCLE_GROUPS, ...extra]));
  }, [allExercises]);

  const equipmentOptions = React.useMemo(() => {
    const options = Array.from(
      new Set(allExercises.map(({ ex }) => ex.equipment).filter(Boolean)),
    );
    // options is a fresh array from Array.from, so sorting it is safe.
    // oxlint-disable-next-line unicorn/no-array-sort
    return options.sort((a, b) => a.localeCompare(b));
  }, [allExercises]);

  const filteredExercises = allExercises.filter(({ ex, builtIn }) => {
    if (muscle !== "All" && ex.muscle !== muscle) return false;
    if (equipment !== "All" && ex.equipment !== equipment) return false;
    if (type === "builtin" && !builtIn) return false;
    if (type === "saved" && builtIn) return false;
    if (movement === "compound" && !ex.isCompound) return false;
    if (movement === "isolation" && ex.isCompound) return false;
    return true;
  });

  function clearFilters() {
    setMuscle("All");
    setEquipment("All");
    setType("all");
    setMovement("all");
  }

  function openNew() {
    setEditing(null);
    setForm(emptyExercise());
    setSecondary("");
    setError("");
    setDialogOpen(true);
  }
  function openEdit(ex: Exercise) {
    setEditing(ex);
    setForm({ ...ex });
    setSecondary((ex.secondaryMuscles || []).join(", "));
    setError("");
    setDialogOpen(true);
  }
  function openCreateFrom(ex: Exercise) {
    setEditing(null);
    setForm({
      name: `${ex.name} (copy)`,
      muscle: ex.muscle,
      equipment: ex.equipment,
      secondaryMuscles: ex.secondaryMuscles || [],
      videoUrl: ex.videoUrl,
      notes: ex.notes,
      repStart: ex.repStart,
      repEnd: ex.repEnd,
      base10rm: ex.base10rm,
      weightIncrement: ex.weightIncrement,
      isCompound: ex.isCompound,
      assisted: ex.assisted,
    });
    setSecondary((ex.secondaryMuscles || []).join(", "));
    setError("");
    setDialogOpen(true);
  }
  async function save() {
    setBusy(true);
    setError("");
    const payload: Partial<Exercise> = {
      ...form,
      name: (form.name || "").trim(),
      muscle: (form.muscle || "Chest").trim(),
      equipment: (form.equipment || "Other").trim(),
      videoUrl: (form.videoUrl || "").trim() || undefined,
      secondaryMuscles: secondary
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      base10rm: Number(form.base10rm) || 0,
      weightIncrement: Number(form.weightIncrement) || 5,
    };
    try {
      if (!payload.name) throw new Error("Name is required");
      if (!payload.muscle) throw new Error("Muscle group is required");
      if (payload.videoUrl) {
        let parsed: URL;
        try {
          parsed = new URL(payload.videoUrl);
        } catch {
          throw new Error("Video URL must be a valid http(s) URL");
        }
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          throw new Error("Video URL must use http or https");
        }
      }
      if (editing) await onUpdate(editing.id, payload);
      else await onCreate(payload);
      setDialogOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save exercise");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5" data-testid="custom-exercises-view">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold sm:text-3xl">Exercises</h1>
        <Button onClick={openNew} data-testid="new-custom-exercise">
          <Plus className="size-4" /> New
        </Button>
      </div>
      <div className="space-y-3 rounded-xl border bg-card p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Filters</h2>
          <button
            type="button"
            className="text-xs font-medium text-muted-foreground"
            onClick={clearFilters}
            data-testid="clear-exercise-filters"
          >
            CLEAR
          </button>
        </div>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
          <FilterGroup label="Muscle group">
            <FilterChip
              active={muscle === "All"}
              onClick={() => setMuscle("All")}
              testId="filter-muscle-all"
            >
              ALL
            </FilterChip>
            {muscleOptions.map((m) => (
              <FilterChip
                key={m}
                active={muscle === m}
                onClick={() => setMuscle(m)}
                testId={`filter-muscle-${m.toLowerCase()}`}
              >
                {m.toUpperCase()}
              </FilterChip>
            ))}
          </FilterGroup>
          <FilterGroup label="Equipment">
            <FilterChip
              active={equipment === "All"}
              onClick={() => setEquipment("All")}
              testId="filter-equipment-all"
            >
              ALL
            </FilterChip>
            {equipmentOptions.map((eq) => (
              <FilterChip
                key={eq}
                active={equipment === eq}
                onClick={() => setEquipment(eq)}
                testId={`filter-equipment-${eq.toLowerCase().replace(/\s+/g, "-")}`}
              >
                {eq.toUpperCase()}
              </FilterChip>
            ))}
          </FilterGroup>
          <FilterGroup label="Type">
            {(
              [
                ["all", "ALL"],
                ["builtin", "BUILT-IN"],
                ["saved", "SAVED"],
              ] as const
            ).map(([value, label]) => (
              <FilterChip
                key={value}
                active={type === value}
                onClick={() => setType(value)}
                testId={`filter-exercise-type-${value}`}
              >
                {label}
              </FilterChip>
            ))}
          </FilterGroup>
          <FilterGroup label="Movement">
            {(
              [
                ["all", "ALL"],
                ["compound", "COMPOUND"],
                ["isolation", "ISOLATION"],
              ] as const
            ).map(([value, label]) => (
              <FilterChip
                key={value}
                active={movement === value}
                onClick={() => setMovement(value)}
                testId={`filter-movement-${value}`}
              >
                {label}
              </FilterChip>
            ))}
          </FilterGroup>
        </div>
      </div>
      <div className="rounded-xl border bg-card" data-testid="exercises-list">
        {filteredExercises.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No exercises match your filters.
          </div>
        ) : (
          filteredExercises.map(({ ex, builtIn }) => (
            <ExerciseCard
              key={ex.id}
              ex={ex}
              builtIn={builtIn}
              onOpen={() => setDetail(ex)}
              onEdit={builtIn ? undefined : () => openEdit(ex)}
              onDuplicate={() => openCreateFrom(ex)}
              onDelete={builtIn ? undefined : () => onDelete(ex.id)}
            />
          ))
        )}
      </div>

      <ExerciseDetailDialog
        exercise={detail}
        open={!!detail}
        onOpenChange={(v) => !v && setDetail(null)}
      />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit custom exercise" : "New custom exercise"}
            </DialogTitle>
            <DialogDescription>
              10RM and increment drive automatic intensity, weekly targets, and
              mesocycle-to-mesocycle progression.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input
                value={form.name || ""}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Machine AB Push"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Muscle group</Label>
                <Select
                  value={form.muscle}
                  onValueChange={(v) => setForm({ ...form, muscle: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MUSCLE_GROUPS.map((m) => (
                      <SelectItem key={m} value={m}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Equipment</Label>
                <Input
                  value={form.equipment || ""}
                  onChange={(e) =>
                    setForm({ ...form, equipment: e.target.value })
                  }
                  placeholder="Machine"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Secondary muscles (comma separated)</Label>
              <Input
                value={secondary}
                onChange={(e) => setSecondary(e.target.value)}
                placeholder="Triceps, Shoulders"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>10RM (lb)</Label>
                <Input
                  type="number"
                  step="any"
                  value={form.base10rm ?? 50}
                  onChange={(e) =>
                    setForm({ ...form, base10rm: Number(e.target.value) })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Increment (lb)</Label>
                <Input
                  type="number"
                  step="any"
                  value={form.weightIncrement ?? 5}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      weightIncrement: Number(e.target.value),
                    })
                  }
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={!!form.isCompound}
                onCheckedChange={(v) => setForm({ ...form, isCompound: !!v })}
              />
              Compound movement
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={!!form.assisted}
                onCheckedChange={(v) => setForm({ ...form, assisted: !!v })}
              />
              Assisted movement (weight counts down as you get stronger)
            </label>
            <div className="space-y-1.5">
              <Label>Video URL (YouTube or direct video, optional)</Label>
              <Input
                value={form.videoUrl || ""}
                onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                placeholder="https://www.youtube.com/watch?v=..."
              />
            </div>
            <div className="space-y-1.5">
              <Label>Pinned notes</Label>
              <Textarea
                value={form.notes || ""}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                rows={2}
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={save}
              disabled={busy}
              data-testid="save-custom-exercise"
            >
              {busy ? "Saving…" : "Save exercise"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
