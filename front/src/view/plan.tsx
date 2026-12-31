// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import * as React from "react";
import { Sparkles } from "lucide-react";
import type { Exercise, Template } from "@/util/types";
import { Button } from "@/comp/ui/button";
import { Badge } from "@/comp/ui/badge";
import { TemplateDetailDialog } from "@/comp/template-detail-dialog";

export function PlanView({
  builtinTemplates,
  savedTemplates,
  library,
  onUseTemplate,
  onFindTemplate,
  onBuildScratch,
}: {
  builtinTemplates: Template[];
  savedTemplates: Template[];
  library: Exercise[];
  onUseTemplate: (tpl: Template) => void;
  onFindTemplate: () => void;
  onBuildScratch: () => void;
}) {
  const [detail, setDetail] = React.useState<Template | null>(null);
  const picks = builtinTemplates;

  return (
    <div className="space-y-5" data-testid="plan-view">
      <h1 className="text-2xl font-bold sm:text-3xl">Plan</h1>
      <div className="space-y-2">
        <Button
          className="w-full"
          onClick={onFindTemplate}
          data-testid="find-template-button"
        >
          Find a template
        </Button>
        <Button
          variant="secondary"
          className="w-full"
          onClick={onBuildScratch}
          data-testid="build-scratch-button"
        >
          Build a meso from scratch
        </Button>
      </div>
      <div className="space-y-3 rounded-xl border bg-card p-4">
        <h2 className="text-lg font-semibold">Saved templates</h2>
        {savedTemplates.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No saved templates yet. Build one from scratch or save a template
            from the Templates page.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {savedTemplates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                className="space-y-1 rounded-lg p-2 text-left transition-colors hover:bg-accent"
                onClick={() => setDetail(tpl)}
              >
                <div className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  {tpl.category}
                </div>
                <div className="flex items-center gap-2 font-medium">
                  <Sparkles className="size-3.5 text-primary" /> {tpl.name}
                </div>
                <div className="flex gap-1.5 pt-1">
                  <Badge variant="muted">{tpl.daysPerWeek}/WEEK</Badge>
                  <Badge variant="muted">
                    {(tpl.sex || "All").toUpperCase()}
                  </Badge>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
      <div
        id="featured-templates"
        className="space-y-3 rounded-xl border bg-card p-4"
      >
        <div>
          <h2 className="text-lg font-semibold">Featured templates</h2>
          <p className="text-sm text-muted-foreground">
            Start from a balanced split or emphasis template
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {picks.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              className="space-y-1 rounded-lg p-2 text-left transition-colors hover:bg-accent"
              onClick={() => setDetail(tpl)}
            >
              <div className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                {tpl.category}
              </div>
              <div className="flex items-center gap-2 font-medium">
                <Sparkles className="size-3.5 text-primary" /> {tpl.name}
              </div>
              <div className="flex gap-1.5 pt-1">
                <Badge variant="muted">{tpl.daysPerWeek}/WEEK</Badge>
                <Badge variant="muted">{tpl.sex.toUpperCase()}</Badge>
              </div>
            </button>
          ))}
        </div>
      </div>
      <TemplateDetailDialog
        template={detail}
        exercises={library}
        open={!!detail}
        onOpenChange={(v) => !v && setDetail(null)}
        onUse={onUseTemplate}
        actionLabel="Use this template"
      />
    </div>
  );
}
