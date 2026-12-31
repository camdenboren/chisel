// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import * as React from "react";
import type { Exercise, Template } from "@/util/types";
import { Badge } from "@/comp/ui/badge";
import { Button } from "@/comp/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/comp/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/comp/ui/tabs";

export function TemplateDetailDialog({
  template,
  exercises,
  open,
  onOpenChange,
  onUse,
  actionLabel = "Use template",
}: {
  template: Template | null;
  exercises?: Exercise[];
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onUse?: (tpl: Template) => void;
  actionLabel?: string;
}) {
  const [day, setDay] = React.useState("0");
  React.useEffect(() => {
    if (open) setDay("0");
  }, [open, template?.id]);
  if (!template) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-2xl">{template.name}</DialogTitle>
          <DialogDescription>
            {template.category} · {template.sex} · {template.daysPerWeek}{" "}
            days/week · {template.weeks} weeks
          </DialogDescription>
        </DialogHeader>
        {template.description && (
          <p className="text-sm text-muted-foreground">
            {template.description}
          </p>
        )}
        <Tabs value={day} onValueChange={setDay}>
          <TabsList className="w-full overflow-x-auto">
            {template.workouts.map((w, i) => (
              <TabsTrigger key={w.id || i} value={String(i)} className="flex-1">
                {w.label || w.name.slice(0, 3)}
              </TabsTrigger>
            ))}
          </TabsList>
          {template.workouts.map((w, i) => (
            <TabsContent key={w.id || i} value={String(i)}>
              <div className="divide-y rounded-lg border">
                {(w.muscleGroups || []).map((g, gi) => {
                  const def = exercises?.find((e) => e.id === g.exerciseId);
                  return (
                    <div
                      key={g.id || gi}
                      className="flex items-center justify-between gap-3 p-3"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">{g.muscle}</span>
                        {g.secondary && (
                          <Badge variant="muted">secondary</Badge>
                        )}
                      </div>
                      <span className="text-sm text-muted-foreground">
                        {def?.name ||
                          g.exerciseName ||
                          g.exerciseId?.replace(/-/g, " ") ||
                          "Choose an exercise"}{" "}
                        · {g.sets} sets
                      </span>
                    </div>
                  );
                })}
              </div>
            </TabsContent>
          ))}
        </Tabs>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {onUse && (
            <Button
              onClick={() => {
                onUse(template);
                onOpenChange(false);
              }}
            >
              {actionLabel}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
