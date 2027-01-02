// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import * as React from "react";
import { LogOut, Save } from "lucide-react";
import type { Settings, User } from "@/util/types";
import { MUSCLE_GROUPS } from "@/util/types";
import {
  DEFAULT_ADD_REP_MAX_JUMP_PERCENTS,
  DEFAULT_LINEAR_RAMP_PERCENT,
  MAX_LINEAR_RAMP_PERCENT,
} from "@/util/progression";
import { Button } from "@/comp/ui/button";
import { Input } from "@/comp/ui/input";
import { NumberInput } from "@/comp/ui/number-input";
import { Label } from "@/comp/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/comp/ui/card";
import { Checkbox } from "@/comp/ui/checkbox";
import { Switch } from "@/comp/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/comp/ui/select";

export function SettingsView({
  user,
  settings,
  onSave,
  onLogout,
}: {
  user: User;
  settings: Settings;
  onSave: (settings: Settings) => Promise<void>;
  onLogout: () => void;
}) {
  const [draft, setDraft] = React.useState<Settings>(settings);
  const [saved, setSaved] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => setDraft(settings), [settings]);

  function toggleMaintenance(muscle: string) {
    const current = draft.maintenanceMuscles || [];
    setDraft({
      ...draft,
      maintenanceMuscles: current.includes(muscle)
        ? current.filter((m) => m !== muscle)
        : [...current, muscle],
    });
  }

  async function save() {
    setBusy(true);
    try {
      await onSave(draft);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5" data-testid="settings-view">
      <h1 className="text-2xl font-bold sm:text-3xl">Settings</h1>
      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>{user.email}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label>Display name</Label>
            <Input
              value={draft.displayName || user.name || ""}
              onChange={(e) =>
                setDraft({ ...draft, displayName: e.target.value })
              }
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Default units</Label>
              <Select
                value={draft.units}
                onValueChange={(v) => setDraft({ ...draft, units: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="lb">LB</SelectItem>
                  <SelectItem value="kg">KG</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Default goal</Label>
              <Select
                value={draft.goal}
                onValueChange={(v) => setDraft({ ...draft, goal: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bulk">Bulk</SelectItem>
                  <SelectItem value="cut">Cut</SelectItem>
                  <SelectItem value="maintenance">Maintenance</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <div className="text-sm font-medium">Dark theme</div>
              <div className="text-xs text-muted-foreground">
                Apply the dark shadcn theme.
              </div>
            </div>
            <Switch
              checked={draft.theme !== "light"}
              onCheckedChange={(v) =>
                setDraft({ ...draft, theme: v ? "dark" : "light" })
              }
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Progression</CardTitle>
          <CardDescription>
            Mesocycle length, deload, RIR ranges, jumps, and rep cutoffs.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Card className="gap-3 py-4 shadow-none">
            <CardHeader className="px-4">
              <CardTitle className="text-base">
                Default mesocycle length
              </CardTitle>
              <CardDescription>
                Number of weeks for new mesocycles, including the deload week.
              </CardDescription>
            </CardHeader>
            <CardContent className="max-w-xs space-y-1.5 px-4">
              <Label>Weeks</Label>
              <NumberInput
                min={1}
                max={12}
                value={draft.mesocycleWeeks ?? 5}
                onChange={(value) =>
                  setDraft({ ...draft, mesocycleWeeks: value })
                }
                data-testid="settings-mesocycle-weeks"
              />
            </CardContent>
          </Card>

          <Card className="gap-3 py-4 shadow-none">
            <CardHeader className="px-4">
              <CardTitle className="text-base">Deload</CardTitle>
              <CardDescription>
                The final week of each mesocycle is a deload: it uses week 1
                sets and half of week 1 reps. Optionally cut target weight in
                half too.
              </CardDescription>
            </CardHeader>
            <CardContent className="max-w-xs space-y-1.5 px-4">
              <Label>Deload weight cut</Label>
              <Select
                value={draft.deloadWeightCut || "none"}
                onValueChange={(v) =>
                  setDraft({ ...draft, deloadWeightCut: v })
                }
              >
                <SelectTrigger data-testid="settings-deload-weight-cut">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  <SelectItem value="full">Entire deload week</SelectItem>
                  <SelectItem value="second-half">
                    Second half of deload week
                  </SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          <Card className="gap-3 py-4 shadow-none">
            <CardHeader className="px-4">
              <CardTitle className="text-base">Set progression</CardTitle>
              <CardDescription>
                When set progression is disabled, set counts default to staying
                fixed across the mesocycle while weight and rep progression
                continue.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-4">
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox
                  checked={!!draft.disableSetProgression}
                  onCheckedChange={(v) =>
                    setDraft({ ...draft, disableSetProgression: !!v })
                  }
                  data-testid="settings-disable-set-progression"
                />
                Disable set progression
              </label>
            </CardContent>
          </Card>

          <Card className="gap-3 py-4 shadow-none">
            <CardHeader className="px-4">
              <CardTitle className="text-base">RIR ranges</CardTitle>
              <CardDescription>
                Target RIR progresses from start to end across a mesocycle. Use
                0 RIR for a completed last rep without failure, and -1 for an
                actual failed rep. Compounds and isolations can differ (e.g. 4-1
                RIR for compounds and 3 RIR-failure for isolations). New
                mesocycles derive their starting rep ranges from these targets:
                harder targets (lower RIR) start with more reps.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 px-4 sm:grid-cols-2">
              {[
                ["compoundRir", "Compounds (e.g. squat, bench, RDL)"],
                ["isolationRir", "Isolations (e.g. curls, skullcrushers)"],
              ].map(([key, label]) => {
                const range =
                  key === "compoundRir"
                    ? draft.compoundRir
                    : draft.isolationRir;
                const update = (
                  patch: Partial<{ start: number; end: number }>,
                ) =>
                  setDraft({
                    ...draft,
                    [key]: { ...range, ...patch },
                  });
                return (
                  <div key={key} className="space-y-2 rounded-lg border p-3">
                    <div className="text-sm font-medium">{label}</div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Start RIR</Label>
                        <NumberInput
                          min={-1}
                          max={4}
                          value={range.start}
                          onChange={(value) => update({ start: value })}
                          data-testid={`settings-${key}-start`}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">End RIR</Label>
                        <NumberInput
                          min={-1}
                          max={4}
                          value={range.end}
                          onChange={(value) => update({ end: value })}
                          data-testid={`settings-${key}-end`}
                        />
                      </div>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {range.start} RIR →{" "}
                      {range.end < 0 ? "Failure" : `${range.end} RIR`}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card className="gap-3 py-4 shadow-none">
            <CardHeader className="px-4">
              <CardTitle className="text-base">Intra-mesocycle jumps</CardTitle>
              <CardDescription>
                Weekly starting-load ramp within a mesocycle for each goal.
                Exercises with rep progression disabled ramp linearly by the
                Linear (%) value instead of their goal&apos;s intra jump.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 px-4 sm:grid-cols-4">
              {[
                ["bulk", "Bulk"],
                ["cut", "Cut"],
                ["maintenance", "Maintenance"],
              ].map(([key, label]) => (
                <div key={key} className="space-y-1.5">
                  <Label>{label} (%)</Label>
                  <NumberInput
                    step="0.5"
                    value={draft.intraJumpPercents?.[key] ?? 0}
                    onChange={(value) =>
                      setDraft({
                        ...draft,
                        intraJumpPercents: {
                          ...draft.intraJumpPercents,
                          [key]: value,
                        },
                      })
                    }
                    data-testid={`settings-intra-${key}`}
                  />
                </div>
              ))}
              <div className="space-y-1.5">
                <Label>Linear (%)</Label>
                <NumberInput
                  min={0.5}
                  max={MAX_LINEAR_RAMP_PERCENT}
                  step={0.5}
                  value={draft.linearRampPercent ?? DEFAULT_LINEAR_RAMP_PERCENT}
                  onChange={(value) =>
                    setDraft({ ...draft, linearRampPercent: value })
                  }
                  data-testid="settings-linear-ramp"
                />
              </div>
            </CardContent>
          </Card>

          <Card className="gap-3 py-4 shadow-none">
            <CardHeader className="px-4">
              <CardTitle className="text-base">Inter-mesocycle jumps</CardTitle>
              <CardDescription>
                Starting-load jump when generating the next mesocycle for each
                goal.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 px-4 sm:grid-cols-3">
              {[
                ["bulk", "Bulk"],
                ["cut", "Cut"],
                ["maintenance", "Maintenance"],
              ].map(([key, label]) => (
                <div key={key} className="space-y-1.5">
                  <Label>{label} (%)</Label>
                  <NumberInput
                    step="0.5"
                    value={draft.interJumpPercents?.[key] ?? 0}
                    onChange={(value) =>
                      setDraft({
                        ...draft,
                        interJumpPercents: {
                          ...draft.interJumpPercents,
                          [key]: value,
                        },
                      })
                    }
                    data-testid={`settings-inter-${key}`}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="gap-3 py-4 shadow-none">
            <CardHeader className="px-4">
              <CardTitle className="text-base">
                Rep progression cutoff
              </CardTitle>
              <CardDescription>
                Only add a planned rep when the week-over-week target weight
                increase is at most this percentage for the exercise&apos;s
                intensity level. Larger jumps add weight only.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 px-4 sm:grid-cols-3">
              {[
                ["heavy", "Heavy"],
                ["moderate", "Moderate"],
                ["light", "Light"],
              ].map(([key, label]) => (
                <div key={key} className="space-y-1.5">
                  <Label>{label} (%)</Label>
                  <NumberInput
                    min={0.5}
                    max={100}
                    step={0.5}
                    value={
                      draft.addRepMaxJumpPercents?.[key] ??
                      DEFAULT_ADD_REP_MAX_JUMP_PERCENTS[key]
                    }
                    onChange={(value) =>
                      setDraft({
                        ...draft,
                        addRepMaxJumpPercents: {
                          ...draft.addRepMaxJumpPercents,
                          [key]: value,
                        },
                      })
                    }
                    data-testid={`settings-add-rep-max-jump-${key}`}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Maintenance muscle groups</CardTitle>
          <CardDescription>
            Keep weight, reps, and sets unchanged for these muscles across
            mesocycles.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {MUSCLE_GROUPS.map((m) => (
            <label
              key={m}
              className="flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm"
            >
              <Checkbox
                checked={(draft.maintenanceMuscles || []).includes(m)}
                onCheckedChange={() => toggleMaintenance(m)}
              />
              {m}
            </label>
          ))}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button onClick={save} disabled={busy} data-testid="save-settings">
          <Save className="size-4" />{" "}
          {saved ? "Saved!" : busy ? "Saving…" : "Save settings"}
        </Button>
        <Button
          variant="outline"
          onClick={onLogout}
          data-testid="logout-button"
        >
          <LogOut className="size-4" /> Sign out
        </Button>
      </div>
    </div>
  );
}
