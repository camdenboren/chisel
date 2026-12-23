// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import * as React from "react";
import { Plus, MoreVertical, Pencil, Trash2 } from "lucide-react";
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
  notes: "",
});

export function CustomExercisesView({
  exercises,
  onCreate,
  onUpdate,
  onDelete,
}: {
  exercises: Exercise[];
  onCreate: (ex: Partial<Exercise>) => Promise<void>;
  onUpdate: (id: string, ex: Partial<Exercise>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Exercise | null>(null);
  const [form, setForm] = React.useState<Partial<Exercise>>(emptyExercise());
  const [secondary, setSecondary] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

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
      repStart: Number(form.repStart) || 12,
      repEnd: Number(form.repEnd) || 15,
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
        <h1 className="text-2xl font-bold sm:text-3xl">Custom exercises</h1>
        <Button onClick={openNew} data-testid="new-custom-exercise">
          <Plus className="size-4" /> New
        </Button>
      </div>
      {exercises.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p className="mb-3 text-muted-foreground">
            Create custom exercises for machines or movements unique to your
            gym.
          </p>
          <Button onClick={openNew}>Add custom exercise</Button>
        </div>
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {exercises.map((ex) => (
            <div
              key={ex.id}
              className="flex items-center gap-3 p-4"
              data-testid="custom-exercise-row"
            >
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  {ex.muscle}
                </div>
                <div className="truncate font-medium">{ex.name}</div>
                <div className="text-xs text-muted-foreground">
                  {ex.equipment} · {ex.repStart}-{ex.repEnd} reps · 10RM{" "}
                  {ex.base10rm} lb · +{ex.weightIncrement} lb
                </div>
              </div>
              <Badge variant="outline">
                {ex.isCompound ? "Compound" : "Isolation"}
              </Badge>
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
                  <DropdownMenuItem onSelect={() => openEdit(ex)}>
                    <Pencil className="size-4" /> Edit
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => onDelete(ex.id)}
                  >
                    <Trash2 className="size-4" /> Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit custom exercise" : "New custom exercise"}
            </DialogTitle>
            <DialogDescription>
              Rep range and 10RM drive automatic intensity, weekly targets, and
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
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label>Rep start</Label>
                <Input
                  type="number"
                  value={form.repStart ?? 12}
                  onChange={(e) =>
                    setForm({ ...form, repStart: Number(e.target.value) })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Rep end</Label>
                <Input
                  type="number"
                  value={form.repEnd ?? 15}
                  onChange={(e) =>
                    setForm({ ...form, repEnd: Number(e.target.value) })
                  }
                />
              </div>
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
                onCheckedChange={(v) => {
                  const compound = !!v;
                  const next = { ...form, isCompound: compound };
                  if (compound && form.repStart === 12 && form.repEnd === 15) {
                    next.repStart = 6;
                    next.repEnd = 9;
                  } else if (
                    !compound &&
                    form.repStart === 6 &&
                    form.repEnd === 9
                  ) {
                    next.repStart = 12;
                    next.repEnd = 15;
                  }
                  setForm(next);
                }}
              />
              Compound movement (heavier load progression)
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
