// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import * as React from "react";
import type { Biofeedback, MesoExercise } from "@/util/types";
import {
  calculateSets,
  type PreviousWorkoutFeedbackContext,
} from "@/util/progression";
import { Button } from "@/comp/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/comp/ui/dialog";
import { Badge } from "@/comp/ui/badge";
import { Checkbox } from "@/comp/ui/checkbox";

const OPTION_SETS = [
  {
    key: "joint" as const,
    title: "Joint pain",
    help: (muscle: string) =>
      `How did your joints feel during your last ${muscle.toLowerCase()} workout?`,
    options: [
      { v: 1, label: "None" },
      { v: 2, label: "Low pain" },
      { v: 3, label: "Moderate pain" },
      { v: 4, label: "A lot of pain" },
    ],
  },
  {
    key: "soreness" as const,
    title: "Soreness",
    help: (muscle: string) =>
      `How sore did you get in your ${muscle.toLowerCase()} after training last time?`,
    options: [
      { v: 1, label: "Never got sore" },
      { v: 2, label: "Healed a while ago" },
      { v: 3, label: "Healed just on time" },
      { v: 4, label: "I'm still sore!" },
    ],
  },
  {
    key: "pump" as const,
    title: "Pump",
    help: (muscle: string) =>
      `How much of a pump did you get today in your ${muscle.toLowerCase()}?`,
    options: [
      { v: 1, label: "Low pump" },
      { v: 2, label: "Moderate pump" },
      { v: 3, label: "Amazing pump" },
      { v: 4, label: "Too much pump" },
    ],
  },
  {
    key: "volume" as const,
    title: "Volume",
    help: (muscle: string) =>
      `How was the volume of work (number of hard sets) for your ${muscle.toLowerCase()}?`,
    options: [
      { v: 1, label: "Not enough" },
      { v: 2, label: "Just right" },
      { v: 3, label: "Pushed my limit" },
      { v: 4, label: "Too much" },
    ],
  },
];

const EMPTY_FEEDBACK: Biofeedback = {
  joint: 0,
  soreness: 0,
  pump: 0,
  volume: 0,
};

function sanitizeFeedback(
  feedback: Biofeedback,
  showRecovery: boolean,
  showPumpVolume: boolean,
): Biofeedback {
  return {
    ...feedback,
    ...(showRecovery ? {} : { joint: 0, soreness: 0 }),
    ...(showPumpVolume ? {} : { pump: 0, volume: 0 }),
  };
}

export function FeedbackDialog({
  open,
  onOpenChange,
  exercise,
  sets,
  initial,
  previousContext,
  showRecovery = true,
  showPumpVolume = true,
  onSave,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  exercise: MesoExercise | null;
  sets: number;
  initial?: Biofeedback;
  previousContext?: PreviousWorkoutFeedbackContext;
  showRecovery?: boolean;
  showPumpVolume?: boolean;
  onSave: (
    feedback: Biofeedback,
    recommendedSets: number,
    applySets: boolean,
  ) => void;
}) {
  const [feedback, setFeedback] = React.useState<Biofeedback>(EMPTY_FEEDBACK);
  const [applySets, setApplySets] = React.useState(true);
  const wasOpen = React.useRef(false);
  const computeRecommended = React.useCallback(
    (current: Biofeedback): number | null => {
      if (!showRecovery || !showPumpVolume || !previousContext) return null;
      const average = (values: number[]) => {
        const mean =
          values.reduce((sum, value) => sum + value, 0) / values.length;
        return Math.min(4, Math.max(1, Math.round(mean)));
      };
      const pumpValues = previousContext.pump;
      const effortValues = previousContext.effort;
      const sorenessValues = [...previousContext.soreness];
      if (current.soreness > 0) sorenessValues.push(current.soreness);
      const jointValues = [...previousContext.joint];
      if (current.joint > 0) jointValues.push(current.joint);
      if (
        pumpValues.length === 0 ||
        effortValues.length === 0 ||
        sorenessValues.length === 0 ||
        jointValues.length === 0
      ) {
        return null;
      }
      return calculateSets(previousContext.sets, [
        average(pumpValues),
        average(effortValues),
        average(sorenessValues),
        average(jointValues),
      ]);
    },
    [previousContext, showRecovery, showPumpVolume],
  );
  const recommended = React.useMemo(
    () => computeRecommended(feedback),
    [computeRecommended, feedback],
  );

  React.useEffect(() => {
    if (open && !wasOpen.current) {
      setFeedback(
        initial
          ? sanitizeFeedback(initial, showRecovery, showPumpVolume)
          : EMPTY_FEEDBACK,
      );
      setApplySets(true);
    }
    wasOpen.current = open;
  }, [open, initial, showRecovery, showPumpVolume]);

  if (!exercise) return null;
  const muscle = exercise.muscle;
  const recoveryGroups = OPTION_SETS.filter(
    (group) => group.key === "joint" || group.key === "soreness",
  );
  const currentGroups = OPTION_SETS.filter(
    (group) => group.key === "pump" || group.key === "volume",
  );
  const renderGroup = (group: (typeof OPTION_SETS)[number]) => (
    <div key={group.key} className="space-y-2">
      <div>
        <div className="text-sm font-medium">{group.title}</div>
        <div className="text-xs text-muted-foreground">
          {group.help(muscle)}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {group.options.map((opt) => {
          const selected = feedback[group.key] === opt.v;
          return (
            <button
              key={opt.v}
              type="button"
              onClick={() => {
                const next = sanitizeFeedback(
                  { ...feedback, [group.key]: opt.v },
                  showRecovery,
                  showPumpVolume,
                );
                setFeedback(next);
                const nextRecommended = computeRecommended(next);
                onSave(next, nextRecommended ?? 0, applySets);
              }}
              className={`rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                selected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background hover:bg-accent"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Feedback</DialogTitle>
          <DialogDescription>
            {exercise.name} · {sets} {sets === 1 ? "set" : "sets"} this week.{" "}
            {showPumpVolume
              ? "Selections save automatically."
              : "Selections save automatically. Record recovery from the previous training week."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {showRecovery && (
            <section
              className="space-y-4 rounded-lg border bg-muted/20 p-3"
              data-testid="feedback-previous"
            >
              <div>
                <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Previous workout · lagging proxies
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Soreness and joint pain finalize the biofeedback for your last{" "}
                  {muscle.toLowerCase()} workout. Setting all four indicators
                  produces a recommendation for that previous workout's future
                  weeks, never the session you already completed.
                </p>
              </div>
              {recoveryGroups.map(renderGroup)}
              {recommended !== null && previousContext && (
                <div
                  className="space-y-3 rounded-lg border bg-background/60 p-3"
                  data-testid="previous-set-recommendation"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-sm">
                      <div className="font-medium">
                        Set progression recommendation
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Based on the previous {muscle.toLowerCase()} workout's
                        pump/volume plus the soreness/joint above. Applying only
                        changes its future weeks, not the completed workout.
                      </div>
                    </div>
                    <Badge
                      variant={
                        recommended !== previousContext.sets
                          ? "default"
                          : "secondary"
                      }
                      data-testid="recommended-sets"
                    >
                      {previousContext.sets} → {recommended} sets
                    </Badge>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-sm">
                    <Checkbox
                      checked={applySets}
                      onCheckedChange={(v) => {
                        const nextApply = !!v;
                        setApplySets(nextApply);
                        onSave(
                          sanitizeFeedback(
                            feedback,
                            showRecovery,
                            showPumpVolume,
                          ),
                          recommended ?? 0,
                          nextApply,
                        );
                      }}
                      data-testid="apply-recommended-sets"
                    />
                    Apply recommended set count to previous workout's future
                    weeks
                  </label>
                </div>
              )}
            </section>
          )}
          {showPumpVolume && (
            <section
              className="space-y-4 rounded-lg border bg-muted/20 p-3"
              data-testid="feedback-current"
            >
              <div>
                <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Current workout · immediate feedback
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Pump and volume describe today's {muscle.toLowerCase()}{" "}
                  session. They adjust this workout's sets for later weeks,
                  never the workout you are logging right now.
                </p>
              </div>
              {currentGroups.map(renderGroup)}
            </section>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
