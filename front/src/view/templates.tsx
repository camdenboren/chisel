// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import * as React from "react";
import { Plus, MoreVertical, Trash2, Pencil, Copy } from "lucide-react";
import type { Template } from "@/util/types";
import { Button } from "@/comp/ui/button";
import { Badge } from "@/comp/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/comp/ui/dropdown-menu";
import { TemplateDetailDialog } from "@/comp/template-detail-dialog";

function FilterChip({
  active,
  onClick,
  testId,
  children,
}: {
  active: boolean;
  onClick: () => void;
  testId: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      aria-pressed={active}
      className="cursor-pointer select-none"
    >
      <Badge variant={active ? "default" : "outline"}>{children}</Badge>
    </button>
  );
}

function FilterGroup({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </div>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function TemplateCard({
  tpl,
  builtIn = !!tpl.builtIn,
  onOpen,
  onDelete,
  onEdit,
  onDuplicate,
}: {
  tpl: Template;
  builtIn?: boolean;
  onOpen: () => void;
  onDelete?: () => void;
  onEdit?: () => void;
  onDuplicate?: () => void;
}) {
  return (
    <div
      className="flex items-start justify-between gap-3 border-b p-4 last:border-b-0"
      data-testid="template-card"
    >
      <button
        type="button"
        className="min-w-0 flex-1 text-left"
        onClick={onOpen}
      >
        <div className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          {tpl.category}
        </div>
        <div className="truncate font-medium">{tpl.name}</div>
        <div className="mt-1 flex flex-wrap gap-1.5">
          <Badge variant="muted">{tpl.daysPerWeek}/WEEK</Badge>
          <Badge variant="muted">{tpl.sex.toUpperCase()}</Badge>
          <Badge variant="outline">{builtIn ? "Built-in" : "Saved"}</Badge>
        </div>
      </button>
      {(onDelete || onEdit || onDuplicate) && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`${tpl.name} actions`}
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
                <Copy className="size-4" /> Create new from template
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

export function TemplatesView({
  builtinTemplates,
  savedTemplates,
  onUseTemplate,
  onCreate,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  builtinTemplates: Template[];
  savedTemplates: Template[];
  onUseTemplate: (tpl: Template) => void;
  onCreate: () => void;
  onEdit: (tpl: Template) => void;
  onDuplicate: (tpl: Template) => void;
  onDelete: (tpl: Template) => void;
}) {
  const [sex, setSex] = React.useState("All");
  const [daysPerWeek, setDaysPerWeek] = React.useState("All");
  const [type, setType] = React.useState<"all" | "builtin" | "saved">("all");
  const [detail, setDetail] = React.useState<Template | null>(null);
  const allTemplates = React.useMemo(
    () => [
      ...builtinTemplates.map((tpl) => ({ tpl, builtIn: true })),
      ...savedTemplates.map((tpl) => ({ tpl, builtIn: false })),
    ],
    [builtinTemplates, savedTemplates],
  );
  const dayOptions = React.useMemo(
    () =>
      Array.from(new Set(allTemplates.map(({ tpl }) => tpl.daysPerWeek)))
        .filter((n) => Number.isFinite(n) && n > 0)
        .reduce<number[]>((sorted, n) => {
          const index = sorted.findIndex((x) => x > n);
          if (index === -1) sorted.push(n);
          else sorted.splice(index, 0, n);
          return sorted;
        }, []),
    [allTemplates],
  );
  const filteredTemplates = allTemplates.filter(({ tpl, builtIn }) => {
    if (sex !== "All" && tpl.sex !== sex && tpl.sex !== "All") return false;
    if (daysPerWeek !== "All" && tpl.daysPerWeek !== Number(daysPerWeek))
      return false;
    if (type === "builtin" && !builtIn) return false;
    if (type === "saved" && builtIn) return false;
    return true;
  });

  function clearFilters() {
    setSex("All");
    setDaysPerWeek("All");
    setType("all");
  }

  return (
    <div className="space-y-5" data-testid="templates-view">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold sm:text-3xl">Templates</h1>
        <Button onClick={onCreate} data-testid="new-template-button">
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
            data-testid="clear-template-filters"
          >
            CLEAR
          </button>
        </div>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
          <FilterGroup label="Sex">
            {["All", "Male", "Female"].map((s) => (
              <FilterChip
                key={s}
                active={sex === s}
                onClick={() => setSex(s)}
                testId={`filter-sex-${s.toLowerCase()}`}
              >
                {s.toUpperCase()}
              </FilterChip>
            ))}
          </FilterGroup>
          <FilterGroup label="Days / week">
            <FilterChip
              active={daysPerWeek === "All"}
              onClick={() => setDaysPerWeek("All")}
              testId="filter-days-all"
            >
              ALL
            </FilterChip>
            {dayOptions.map((d) => (
              <FilterChip
                key={d}
                active={daysPerWeek === String(d)}
                onClick={() => setDaysPerWeek(String(d))}
                testId={`filter-days-${d}`}
              >
                {d}/WEEK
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
                testId={`filter-type-${value}`}
              >
                {label}
              </FilterChip>
            ))}
          </FilterGroup>
        </div>
      </div>
      <div className="rounded-xl border bg-card" data-testid="templates-list">
        {filteredTemplates.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No templates match your filters.
          </div>
        ) : (
          filteredTemplates.map(({ tpl, builtIn }) => (
            <TemplateCard
              key={tpl.id}
              tpl={tpl}
              builtIn={builtIn}
              onOpen={() => setDetail(tpl)}
              onEdit={builtIn ? undefined : () => onEdit(tpl)}
              onDuplicate={() => onDuplicate(tpl)}
              onDelete={builtIn ? undefined : () => onDelete(tpl)}
            />
          ))
        )}
      </div>
      <TemplateDetailDialog
        template={detail}
        open={!!detail}
        onOpenChange={(v) => !v && setDetail(null)}
        onUse={onUseTemplate}
      />
    </div>
  );
}
