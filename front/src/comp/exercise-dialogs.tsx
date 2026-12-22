// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import * as React from "react";
import { ExternalLink, PlayCircle, Pin } from "lucide-react";
import type { Exercise, MesoExercise } from "@/util/types";
import { MUSCLE_GROUPS } from "@/util/types";
import { Button } from "@/comp/ui/button";
import { Input } from "@/comp/ui/input";
import { Badge } from "@/comp/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/comp/ui/dialog";
import { ScrollArea } from "@/comp/ui/scroll-area";

function safeHttpUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.toString()
      : "";
  } catch {
    return "";
  }
}

function youtubeEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    const host = parsed.hostname.replace(/^www\./, "");
    let id = "";
    if (host === "youtu.be") {
      id = parsed.pathname.slice(1).split("/")[0];
    } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
      if (parsed.pathname.startsWith("/embed/")) {
        id = parsed.pathname.split("/")[2] || "";
      } else if (parsed.pathname.startsWith("/shorts/")) {
        id = parsed.pathname.split("/")[2] || "";
      } else {
        id = parsed.searchParams.get("v") || "";
      }
    }
    return id
      ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`
      : null;
  } catch {
    return null;
  }
}

export function ExerciseDetailDialog({
  exercise,
  open,
  onOpenChange,
}: {
  exercise: Exercise | MesoExercise | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  if (!exercise) return null;
  const videoUrl = safeHttpUrl(exercise.videoUrl?.trim() || "");
  const embedUrl = videoUrl ? youtubeEmbedUrl(videoUrl) : null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-xl">{exercise.name}</DialogTitle>
          <DialogDescription>
            {exercise.muscle} · {exercise.equipment} · {exercise.repStart}-
            {exercise.repEnd} reps
            {exercise.secondaryMuscles?.length
              ? ` · secondary: ${exercise.secondaryMuscles.join(", ")}`
              : ""}
          </DialogDescription>
        </DialogHeader>
        {embedUrl ? (
          <div className="relative aspect-video overflow-hidden rounded-lg border bg-black">
            <iframe
              src={embedUrl}
              title={`${exercise.name} demonstration`}
              className="absolute inset-0 h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        ) : videoUrl ? (
          <div className="overflow-hidden rounded-lg border bg-black">
            <video
              controls
              src={videoUrl}
              className="aspect-video w-full"
              aria-label={`${exercise.name} demonstration`}
            />
          </div>
        ) : (
          <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-lg border bg-muted/40 p-6 text-center">
            <PlayCircle className="size-12 text-muted-foreground" />
            <p className="font-medium">No demonstration video yet</p>
            <p className="max-w-sm text-xs text-muted-foreground">
              Add a video URL to this exercise to show a demonstration here.
            </p>
          </div>
        )}
        {videoUrl && (
          <div className="flex justify-end">
            <Button asChild size="sm" variant="secondary">
              <a href={videoUrl} target="_blank" rel="noopener noreferrer">
                Open on YouTube <ExternalLink className="size-3.5" />
              </a>
            </Button>
          </div>
        )}
        <div className="rounded-lg border bg-muted/30 p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-medium">
            <Pin className="size-4" /> Pinned notes
          </div>
          {"notes" in exercise && exercise.notes ? (
            <p className="text-sm text-muted-foreground">{exercise.notes}</p>
          ) : (
            <div className="text-sm text-muted-foreground">
              <p className="font-medium text-foreground">No pinned notes</p>
              <p>Your pinned exercise notes will appear here.</p>
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-md border p-3">
            <div className="text-xs text-muted-foreground">10RM</div>
            <div className="font-semibold">{exercise.base10rm} lb</div>
          </div>
          <div className="rounded-md border p-3">
            <div className="text-xs text-muted-foreground">Load increment</div>
            <div className="font-semibold">{exercise.weightIncrement} lb</div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ExercisePickerDialog({
  open,
  onOpenChange,
  library,
  customExercises,
  initialMuscle,
  onSelect,
  title = "Exercises",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  library: Exercise[];
  customExercises: Exercise[];
  initialMuscle?: string;
  onSelect: (exercise: Exercise) => void;
  title?: string;
}) {
  const [search, setSearch] = React.useState("");
  const [muscle, setMuscle] = React.useState(initialMuscle || "all");
  const [detail, setDetail] = React.useState<Exercise | null>(null);

  React.useEffect(() => {
    if (open) {
      setSearch("");
      setMuscle(initialMuscle || "all");
    }
  }, [open, initialMuscle]);

  const all = React.useMemo(() => {
    const seen = new Set<string>();
    return [...customExercises, ...library].filter((e) => {
      if (seen.has(e.id)) return false;
      seen.add(e.id);
      return true;
    });
  }, [library, customExercises]);

  const filtered = all.filter((e) => {
    if (muscle !== "all" && e.muscle !== muscle) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        e.name.toLowerCase().includes(q) ||
        e.muscle.toLowerCase().includes(q) ||
        e.equipment.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              Search the exercise library or your custom exercises.
            </DialogDescription>
          </DialogHeader>
          <Input
            placeholder="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={muscle === "all" ? "default" : "outline"}
              className="cursor-pointer"
              onClick={() => setMuscle("all")}
            >
              All
            </Badge>
            {MUSCLE_GROUPS.map((m) => (
              <Badge
                key={m}
                variant={muscle === m ? "default" : "outline"}
                className="cursor-pointer"
                onClick={() => setMuscle(m)}
              >
                {m}
              </Badge>
            ))}
          </div>
          <ScrollArea className="max-h-[52vh] rounded-md border">
            {filtered.length === 0 && (
              <div className="p-6 text-center text-sm text-muted-foreground">
                No exercises found.
              </div>
            )}
            {filtered.map((ex) => (
              <div
                key={ex.id}
                className="flex items-center gap-3 border-b px-3 py-3 last:border-b-0"
              >
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  onClick={() => {
                    onSelect(ex);
                    onOpenChange(false);
                  }}
                >
                  <span className="size-4 shrink-0 rounded-full border" />
                  <span className="min-w-0">
                    <span className="block text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                      {ex.muscle} - {ex.equipment}
                    </span>
                    <span className="block truncate text-sm font-medium">
                      {ex.name}
                    </span>
                  </span>
                </button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDetail(ex);
                  }}
                  aria-label={`${ex.name} details`}
                >
                  <ExternalLink className="size-4" />
                </Button>
              </div>
            ))}
          </ScrollArea>
        </DialogContent>
      </Dialog>
      <ExerciseDetailDialog
        exercise={detail}
        open={!!detail}
        onOpenChange={(v) => !v && setDetail(null)}
      />
    </>
  );
}
