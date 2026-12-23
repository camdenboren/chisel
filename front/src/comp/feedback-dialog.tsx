// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import * as React from "react";
import type { Biofeedback, MesoExercise } from "@/util/types";
import {
  calculateSets,
  type MuscleSessionFeedbackParts,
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
      `How did your joints feel during ${muscle} training?`,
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

function defaultFeedback(
  showRecovery: boolean,
  showPumpVolume: boolean,
): Biofeedback {
  return {
    joint: 1,
    soreness: showRecovery ? 2 : 1,
    pump: showPumpVolume ? 2 : 0,
    volume: showPumpVolume ? 2 : 0,
  };
}

export function FeedbackDialog({
  open,
  onOpenChange,
  exercise,
  sets,
  initial,
  context,
  showRecovery = true,
  showPumpVolume = true,
  onSave,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  exercise: MesoExercise | null;
  sets: number;
  initial?: Biofeedback;
  context?: MuscleSessionFeedbackParts;
  showRecovery?: boolean;
  showPumpVolume?: boolean;
  onSave: (
    feedback: Biofeedback,
    recommendedSets: number,
    applySets: boolean,
  ) => void;
}) {
  const [feedback, setFeedback] = React.useState<Biofeedback>(() =>
    defaultFeedback(showRecovery, showPumpVolume),
  );
  const [applySets, setApplySets] = React.useState(false);
  const recommended = React.useMemo(() => {
    if (!showPumpVolume) return sets;
    const average = (values: number[], fallback = 2) => {
      if (values.length === 0) return fallback;
      const mean =
        values.reduce((sum, value) => sum + value, 0) / values.length;
      return Math.min(4, Math.max(1, Math.round(mean)));
    };
    const pumpValues = [...(context?.acutePump || [])];
    if (feedback.pump > 0) pumpValues.push(feedback.pump);
    const effortValues = [...(context?.acuteEffort || [])];
    const effort = feedback.effort || feedback.volume;
    if (effort > 0) effortValues.push(effort);
    return calculateSets(sets, [
      average(pumpValues),
      average(effortValues),
      average(context?.recoverySoreness || []),
      average(context?.recoveryJoint || []),
    ]);
  }, [sets, feedback, showPumpVolume, context]);

  React.useEffect(() => {
    if (open) {
      setFeedback(initial || defaultFeedback(showRecovery, showPumpVolume));
      setApplySets(false);
    }
  }, [open, initial, showRecovery, showPumpVolume]);

  if (!exercise) return null;
  const muscle = exercise.muscle;
  const visibleGroups = OPTION_SETS.filter((group) => {
    if (group.key === "joint" || group.key === "soreness") return showRecovery;
    return showPumpVolume;
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Feedback</DialogTitle>
          <DialogDescription>
            {exercise.name} · {sets} {sets === 1 ? "set" : "sets"} this week.{" "}
            {showPumpVolume
              ? "This drives automatic set progression."
              : "Record recovery from the previous training week."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          {visibleGroups.map((group) => (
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
                      onClick={() =>
                        setFeedback((f) => ({ ...f, [group.key]: opt.v }))
                      }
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
          ))}
        </div>
        {showPumpVolume && (
          <>
            <div className="flex items-center justify-between rounded-lg border bg-muted/40 p-3">
              <div className="text-sm">
                <div className="font-medium">
                  Set progression recommendation
                </div>
                <div className="text-xs text-muted-foreground">
                  Using the CalculateSets algorithm across this muscle group:
                  pump / volume from this session, soreness / joint from the
                  next session training it.
                </div>
              </div>
              <Badge
                variant={recommended !== sets ? "default" : "secondary"}
                data-testid="recommended-sets"
              >
                {sets} → {recommended} sets
              </Badge>
            </div>
            {recommended !== sets && (
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox
                  checked={applySets}
                  onCheckedChange={(v) => setApplySets(!!v)}
                />
                Apply recommended set count to this exercise
              </label>
            )}
          </>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              const savedFeedback = {
                ...feedback,
                ...(showRecovery ? {} : { joint: 1, soreness: 1 }),
                ...(showPumpVolume ? {} : { pump: 0, volume: 0 }),
              };
              onSave(
                savedFeedback,
                showPumpVolume ? recommended : 0,
                showPumpVolume && applySets,
              );
              onOpenChange(false);
            }}
          >
            Save feedback
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
