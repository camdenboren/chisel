// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import * as React from "react";
import {
  Plus,
  MoreVertical,
  Trash2,
  ListChecks,
  ArrowRight,
  Pencil,
  CalendarDays,
  RotateCcw,
  FileText,
  TrendingUp,
  Dumbbell,
  Flag,
} from "lucide-react";
import type { ExerciseWeek, Mesocycle, MesoExercise } from "@/util/types";
import { fromDateInputValue, toDateInputValue } from "@/util/date";
import { Button } from "@/comp/ui/button";
import { Badge } from "@/comp/ui/badge";
import { Input } from "@/comp/ui/input";
import { Textarea } from "@/comp/ui/textarea";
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
  DropdownMenuSeparator,
} from "@/comp/ui/dropdown-menu";

function fmtDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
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

export function MesocyclesView({
  mesocycles,
  onOpen,
  onNew,
  onSummary,
  onNext,
  onDelete,
  onRename,
  onStartDate,
  onReset,
  onEdit,
  onNotes,
  onEnd,
}: {
  mesocycles: Mesocycle[];
  onOpen: (id: string) => void;
  onNew: () => void;
  onSummary: (m: Mesocycle) => void;
  onNext: (m: Mesocycle) => void;
  onDelete: (m: Mesocycle) => void;
  onRename: (m: Mesocycle, name: string) => void;
  onStartDate: (m: Mesocycle, startedAt: string) => void;
  onReset: (m: Mesocycle) => void;
  onEdit: (m: Mesocycle) => void;
  onNotes: (m: Mesocycle, notes: string) => void;
  onEnd: (m: Mesocycle) => void;
}) {
  const [rename, setRename] = React.useState<Mesocycle | null>(null);
  const [renameValue, setRenameValue] = React.useState("");
  const [startDateTarget, setStartDateTarget] =
    React.useState<Mesocycle | null>(null);
  const [startDateValue, setStartDateValue] = React.useState("");
  const [notesTarget, setNotesTarget] = React.useState<Mesocycle | null>(null);
  const [notesValue, setNotesValue] = React.useState("");
  const [progressTarget, setProgressTarget] = React.useState<Mesocycle | null>(
    null,
  );

  return (
    <div className="space-y-5" data-testid="mesocycles-view">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold sm:text-3xl">Mesocycles</h1>
        <Button onClick={onNew} data-testid="new-mesocycle-button">
          <Plus className="size-4" /> New
        </Button>
      </div>
      {mesocycles.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p className="mb-3 text-muted-foreground">
            No mesocycles yet. Plan your first training block.
          </p>
          <Button onClick={onNew}>Plan a new mesocycle</Button>
        </div>
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {mesocycles.map((m) => (
            <div
              key={m.id}
              className="flex items-center gap-3 p-4"
              data-testid="mesocycle-row"
            >
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => onOpen(m.id)}
              >
                <div className="truncate font-medium">{m.name}</div>
                <div className="text-xs text-muted-foreground uppercase">
                  {m.weeks} weeks - {m.daysPerWeek || m.days.length} days/week ·{" "}
                  {m.goal} · {m.intraJumpPercent}% intra / {m.interJumpPercent}%
                  inter
                </div>
              </button>
              <Badge variant="success">{fmtDate(m.startedAt)}</Badge>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`${m.name} actions`}
                  >
                    <MoreVertical className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => onOpen(m.id)}>
                    Open
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      setRename(m);
                      setRenameValue(m.name);
                    }}
                  >
                    <Pencil className="size-4" /> Rename
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      setStartDateTarget(m);
                      setStartDateValue(toDateInputValue(m.startedAt));
                    }}
                  >
                    <CalendarDays className="size-4" /> Change start date
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      setNotesTarget(m);
                      setNotesValue(m.notes || "");
                    }}
                  >
                    <FileText className="size-4" /> Notes
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setProgressTarget(m)}>
                    <TrendingUp className="size-4" /> Progressions
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => onEdit(m)}
                    data-testid="edit-mesocycle"
                  >
                    <Dumbbell className="size-4" /> Edit
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => onSummary(m)}>
                    <ListChecks className="size-4" /> Summary
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => onEnd(m)}>
                    <Flag className="size-4" /> End
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => onNext(m)}>
                    <ArrowRight className="size-4" /> Generate next meso
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => onReset(m)}
                    data-testid="mesocycle-reset"
                  >
                    <RotateCcw className="size-4" /> Reset mesocycle
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => onDelete(m)}
                  >
                    <Trash2 className="size-4" /> Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))}
        </div>
      )}
      <Dialog
        open={!!startDateTarget}
        onOpenChange={(v) => !v && setStartDateTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change start date</DialogTitle>
          </DialogHeader>
          <Input
            type="date"
            value={startDateValue}
            onChange={(e) => setStartDateValue(e.target.value)}
            data-testid="mesocycle-start-date-input"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setStartDateTarget(null)}>
              Cancel
            </Button>
            <Button
              data-testid="mesocycle-start-date-save"
              onClick={() => {
                if (startDateTarget) {
                  onStartDate(
                    startDateTarget,
                    fromDateInputValue(startDateValue),
                  );
                }
                setStartDateTarget(null);
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!rename} onOpenChange={(v) => !v && setRename(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename mesocycle</DialogTitle>
          </DialogHeader>
          <Input
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRename(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (rename) onRename(rename, renameValue.trim() || rename.name);
                setRename(null);
              }}
            >
              Rename
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!notesTarget}
        onOpenChange={(v) => !v && setNotesTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mesocycle notes</DialogTitle>
            <DialogDescription>
              Notes are private to your account.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={6}
            value={notesValue}
            onChange={(e) => setNotesValue(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setNotesTarget(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (notesTarget) onNotes(notesTarget, notesValue);
                setNotesTarget(null);
              }}
            >
              Save notes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!progressTarget}
        onOpenChange={(v) => !v && setProgressTarget(null)}
      >
        <DialogContent className="max-w-2xl">
          {progressTarget && (
            <>
              <DialogHeader>
                <DialogTitle>Progressions</DialogTitle>
                <DialogDescription>
                  Automatic weekly targets inferred from each exercise's
                  starting rep count. Weekly ramp:{" "}
                  {progressTarget.intraJumpPercent}% · next-meso jump:{" "}
                  {progressTarget.interJumpPercent}% ({progressTarget.goal}).
                </DialogDescription>
              </DialogHeader>
              <div className="max-h-[60vh] space-y-3 overflow-y-auto">
                {progressTarget.days
                  .flatMap((d) => d.exercises)
                  .map((ex) => (
                    <div key={ex.id} className="rounded-lg border p-3">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-medium">{ex.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {ex.muscle} · {ex.intensityLabel || "Auto"} ·{" "}
                            {ex.repStart}-{ex.repEnd} reps · 10RM {ex.base10rm}{" "}
                            {progressTarget.units}
                          </div>
                        </div>
                        {ex.intensityTechnique && (
                          <Badge>{ex.intensityTechnique}</Badge>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {Array.from(
                          { length: progressTarget.weeks },
                          (_, wi) => {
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
                                  {s?.targetWeight ?? 0} {progressTarget.units}{" "}
                                  × {s?.targetReps ?? ex.repStart}
                                </div>
                              </div>
                            );
                          },
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
