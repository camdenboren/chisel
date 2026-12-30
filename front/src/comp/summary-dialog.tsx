// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import * as React from "react";
import {
  CheckCircle2,
  CircleDashed,
  ChevronRight,
  RotateCcw,
  ArrowLeft,
} from "lucide-react";
import type { Mesocycle } from "@/util/types";
import { MUSCLE_GROUPS } from "@/util/types";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/comp/ui/dialog";
import { Button } from "@/comp/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/comp/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/comp/ui/tabs";
import { Badge } from "@/comp/ui/badge";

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

export function SummaryDialog({
  meso,
  open,
  onOpenChange,
}: {
  meso: Mesocycle | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [page, setPage] = React.useState<"main" | "muscles" | "exercises">(
    "main",
  );
  const [dayIndex, setDayIndex] = React.useState(0);
  const [weekTab, setWeekTab] = React.useState("1");

  React.useEffect(() => {
    if (open) {
      setPage("main");
      setDayIndex(0);
      setWeekTab("1");
    }
  }, [open, meso?.id]);

  if (!meso) return null;

  let completed = 0;
  let incomplete = 0;
  for (let w = 0; w < meso.weeks; w++) {
    for (const day of meso.days) {
      const allSets = day.exercises.flatMap((ex) => ex.weeks[w]?.sets || []);
      if (allSets.length > 0 && allSets.every((s) => s.done)) completed++;
      else incomplete++;
    }
  }

  const muscleStats = MUSCLE_GROUPS.map((muscle) => {
    const perWeek = Array.from({ length: meso.weeks }, () => {
      let sets = 0;
      for (const day of meso.days) {
        for (const ex of day.exercises) {
          if (ex.muscle === muscle) sets += ex.sets;
          else if (ex.secondaryMuscles?.includes(muscle)) sets += 0.5;
        }
      }
      return Math.round(sets * 10) / 10;
    });
    const avg = perWeek.length
      ? Math.round((perWeek.reduce((a, b) => a + b, 0) / perWeek.length) * 10) /
        10
      : 0;
    return { muscle, perWeek, avg };
  }).filter((s) => s.perWeek.some((v) => v > 0));

  const maxMuscleSets = Math.max(1, ...muscleStats.flatMap((s) => s.perWeek));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        {page === "main" && (
          <>
            <DialogHeader>
              <DialogTitle className="text-2xl">Mesocycle summary</DialogTitle>
              <DialogDescription className="uppercase">
                {meso.name}
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-center gap-2">
              <Badge variant="success">{fmtDate(meso.startedAt)}</Badge>
              <span className="text-xs text-muted-foreground">
                {meso.weeks} weeks · {meso.daysPerWeek || meso.days.length}{" "}
                days/week · {meso.goal}
              </span>
            </div>
            <div>
              <h3 className="mb-2 font-medium">Workouts</h3>
              <div className="divide-y rounded-lg border">
                <div className="flex items-center justify-between p-3">
                  <span className="flex items-center gap-2 text-sm">
                    <CheckCircle2 className="size-4" /> Completed
                  </span>
                  <span
                    className="font-medium"
                    data-testid="completed-workouts"
                  >
                    {completed}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3">
                  <span className="flex items-center gap-2 text-sm">
                    <RotateCcw className="size-4" /> Skipped
                  </span>
                  <span className="font-medium">0</span>
                </div>
                <div className="flex items-center justify-between p-3">
                  <span className="flex items-center gap-2 text-sm">
                    <CircleDashed className="size-4" /> Incomplete
                  </span>
                  <span className="font-medium">{incomplete}</span>
                </div>
              </div>
            </div>
            <div>
              <h3 className="mb-2 font-medium">Stats</h3>
              <div className="divide-y rounded-lg border">
                <button
                  className="flex w-full items-center justify-between p-3 text-left text-sm hover:bg-accent"
                  onClick={() => setPage("muscles")}
                >
                  Muscle groups <ChevronRight className="size-4" />
                </button>
                <button
                  className="flex w-full items-center justify-between p-3 text-left text-sm hover:bg-accent"
                  onClick={() => setPage("exercises")}
                >
                  Exercises <ChevronRight className="size-4" />
                </button>
              </div>
            </div>
          </>
        )}

        {page === "muscles" && (
          <>
            <DialogHeader>
              <Button
                variant="ghost"
                size="sm"
                className="w-fit px-0"
                onClick={() => setPage("main")}
              >
                <ArrowLeft className="size-4" /> Mesocycle summary
              </Button>
              <DialogTitle className="text-2xl">Muscle group stats</DialogTitle>
              <DialogDescription>
                Weekly working sets per muscle group.
              </DialogDescription>
            </DialogHeader>
            <div className="overflow-x-auto">
              <div className="min-w-130">
                <div className="grid grid-cols-[120px_repeat(auto-fit,minmax(44px,1fr))] gap-1 text-center text-xs text-muted-foreground">
                  <div />
                  {Array.from({ length: meso.weeks }, (_, i) => (
                    <div key={i}>wk {i + 1}</div>
                  ))}
                  <div>DL</div>
                </div>
                {muscleStats.map((stat) => (
                  <div key={stat.muscle} className="mt-3">
                    <div className="mb-1 flex items-baseline justify-between">
                      <div>
                        <div className="text-sm font-medium">{stat.muscle}</div>
                        <div className="text-xs text-muted-foreground">
                          {stat.avg} avg sets
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-[120px_repeat(auto-fit,minmax(44px,1fr))] items-center gap-1">
                      <div />
                      {stat.perWeek.map((v, i) => (
                        <div
                          key={i}
                          className="flex h-9 items-center justify-center rounded-sm text-sm font-medium text-white"
                          style={{
                            backgroundColor: `rgba(63, 63, 70, ${0.25 + 0.65 * (v / maxMuscleSets)})`,
                            color:
                              v / maxMuscleSets > 0.55
                                ? "white"
                                : "rgb(212 212 216)",
                          }}
                        >
                          {v}
                        </div>
                      ))}
                      <div className="flex h-9 items-center justify-center rounded-sm bg-muted text-sm text-muted-foreground">
                        {stat.perWeek[Math.max(0, stat.perWeek.length - 2)] ??
                          0}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {page === "exercises" && (
          <>
            <DialogHeader>
              <Button
                variant="ghost"
                size="sm"
                className="w-fit px-0"
                onClick={() => setPage("main")}
              >
                <ArrowLeft className="size-4" /> Mesocycle summary
              </Button>
              <DialogTitle className="text-2xl">Exercise stats</DialogTitle>
            </DialogHeader>
            <Select
              value={String(dayIndex)}
              onValueChange={(v) => setDayIndex(Number(v))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {meso.days.map((d, i) => (
                  <SelectItem key={d.id || i} value={String(i)}>
                    {d.name} · {d.label || `Workout ${i + 1}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Tabs value={weekTab} onValueChange={setWeekTab}>
              <TabsList className="w-full">
                {Array.from({ length: meso.weeks }, (_, i) => (
                  <TabsTrigger key={i} value={String(i + 1)} className="flex-1">
                    wk {i + 1}
                  </TabsTrigger>
                ))}
              </TabsList>
              {Array.from({ length: meso.weeks }, (_, wi) => (
                <TabsContent key={wi} value={String(wi + 1)}>
                  <div className="divide-y rounded-lg border">
                    {(meso.days[dayIndex]?.exercises || []).map((ex, idx) => {
                      const sets = ex.weeks[wi]?.sets || [];
                      const reps = sets
                        .map((s) => (s.done ? s.reps : s.targetReps))
                        .join(", ");
                      const weight = sets[0]
                        ? sets[0].done
                          ? sets[0].weight
                          : sets[0].targetWeight
                        : 0;
                      return (
                        <div key={ex.id} className="p-3">
                          <div className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                            {ex.muscle}
                          </div>
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-sm font-medium">
                                <span className="mr-1 text-muted-foreground">
                                  {idx + 1}
                                </span>
                                {ex.name}
                              </div>
                              <div className="mt-1 text-sm text-muted-foreground">
                                {reps || ex.repStart} reps
                              </div>
                            </div>
                            <div className="text-sm font-medium">
                              {weight} {meso.units}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </TabsContent>
              ))}
            </Tabs>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
