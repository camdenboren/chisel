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
} from "lucide-react";
import type { Mesocycle } from "@/util/types";
import { fromDateInputValue, toDateInputValue } from "@/util/date";
import { Button } from "@/comp/ui/button";
import { Badge } from "@/comp/ui/badge";
import { Input } from "@/comp/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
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
}) {
  const [rename, setRename] = React.useState<Mesocycle | null>(null);
  const [renameValue, setRenameValue] = React.useState("");
  const [startDateTarget, setStartDateTarget] =
    React.useState<Mesocycle | null>(null);
  const [startDateValue, setStartDateValue] = React.useState("");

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
                  <DropdownMenuItem onSelect={() => onSummary(m)}>
                    <ListChecks className="size-4" /> Summary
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
    </div>
  );
}
