// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import * as React from "react";
import { Plus, MoreVertical, Trash2, Pencil, Copy } from "lucide-react";
import type { Template } from "@/util/types";
import { Button } from "@/comp/ui/button";
import { Badge } from "@/comp/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/comp/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/comp/ui/dropdown-menu";
import { TemplateDetailDialog } from "@/comp/template-detail-dialog";

function TemplateCard({
  tpl,
  onOpen,
  onDelete,
  onEdit,
  onDuplicate,
}: {
  tpl: Template;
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
          {!tpl.builtIn && <Badge variant="outline">Saved</Badge>}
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
  tab,
  onTabChange,
}: {
  builtinTemplates: Template[];
  savedTemplates: Template[];
  onUseTemplate: (tpl: Template) => void;
  onCreate: () => void;
  onEdit: (tpl: Template) => void;
  onDuplicate: (tpl: Template) => void;
  onDelete: (tpl: Template) => void;
  tab?: string;
  onTabChange?: (v: string) => void;
}) {
  const [sex, setSex] = React.useState("All");
  const [detail, setDetail] = React.useState<Template | null>(null);
  const filteredBuiltin = builtinTemplates.filter(
    (t) => sex === "All" || t.sex === sex || t.sex === "All",
  );
  const filteredSaved = savedTemplates.filter(
    (t) => sex === "All" || t.sex === sex || t.sex === "All",
  );

  return (
    <div className="space-y-5" data-testid="templates-view">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold sm:text-3xl">Templates</h1>
        <Button onClick={onCreate} data-testid="new-template-button">
          <Plus className="size-4" /> New
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {["All", "Male", "Female"].map((s) => (
          <Badge
            key={s}
            variant={sex === s ? "default" : "outline"}
            className="cursor-pointer"
            onClick={() => setSex(s)}
          >
            {s.toUpperCase()}
          </Badge>
        ))}
        <button
          type="button"
          className="ml-auto text-xs font-medium text-muted-foreground"
          onClick={() => setSex("All")}
        >
          CLEAR
        </button>
      </div>
      <Tabs
        value={tab}
        onValueChange={onTabChange}
        defaultValue={tab ? undefined : "builtin"}
      >
        <TabsList className="w-full">
          <TabsTrigger value="builtin" className="flex-1">
            Built-in templates
          </TabsTrigger>
          <TabsTrigger value="saved" className="flex-1">
            Saved templates
          </TabsTrigger>
        </TabsList>
        <TabsContent value="builtin">
          <div className="rounded-xl border bg-card">
            {filteredBuiltin.map((tpl) => (
              <TemplateCard
                key={tpl.id}
                tpl={tpl}
                onOpen={() => setDetail(tpl)}
                onDuplicate={() => onDuplicate(tpl)}
              />
            ))}
          </div>
        </TabsContent>
        <TabsContent value="saved">
          <div className="rounded-xl border bg-card">
            {filteredSaved.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No saved templates yet.
              </div>
            ) : (
              filteredSaved.map((tpl) => (
                <TemplateCard
                  key={tpl.id}
                  tpl={tpl}
                  onOpen={() => setDetail(tpl)}
                  onEdit={() => onEdit(tpl)}
                  onDuplicate={() => onDuplicate(tpl)}
                  onDelete={() => onDelete(tpl)}
                />
              ))
            )}
          </div>
        </TabsContent>
      </Tabs>
      <TemplateDetailDialog
        template={detail}
        open={!!detail}
        onOpenChange={(v) => !v && setDetail(null)}
        onUse={onUseTemplate}
      />
    </div>
  );
}
