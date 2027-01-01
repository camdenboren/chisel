// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import * as React from "react";
import {
  Dumbbell,
  FolderKanban,
  LayoutGrid,
  Weight,
  PlusCircle,
  Settings as SettingsIcon,
  Menu,
  PanelLeft,
} from "lucide-react";
import type {
  CreateMesocycleRequest,
  Exercise,
  Mesocycle,
  RIRRange,
  Settings,
  State,
  Template,
  User,
} from "@/util/types";
import { api, ApiError, getToken, setToken } from "@/util/api";
import {
  countTrainingDays,
  createMesocycleFromDraft,
  nextMesocycle,
  normalizeSettings,
  normalizeState,
  resetMesocycle,
  uid,
  updateMesocycleFromDraft,
} from "@/util/progression";
import { Button } from "@/comp/ui/button";
import { Badge } from "@/comp/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/comp/ui/dialog";
import { AuthView } from "@/view/auth";
import { WorkoutView } from "@/view/workout";
import { MesocyclesView } from "@/view/mesocycles";
import { TemplatesView } from "@/view/templates";
import { ExercisesView } from "@/view/exercises";
import { PlanView } from "@/view/plan";
import { SettingsView } from "@/view/settings";
import { SummaryDialog } from "@/comp/summary-dialog";
import { BuilderView } from "@/view/builder";
import { Logo } from "@/comp/logo";
import { mesocycleToDraftDays, templateToDraftDays } from "@/util/templates";
import { deepClone } from "@/util/utils";

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

type ViewName =
  | "workout"
  | "mesocycles"
  | "templates"
  | "custom"
  | "plan"
  | "settings";

type SyncStatus = "synced" | "syncing" | "pending" | "offline";

type BuilderState = {
  mode: "mesocycle" | "template";
  returnView: ViewName;
  name: string;
  days?: ReturnType<typeof templateToDraftDays>;
  sourceTemplate?: string;
  weeks: number;
  units: string;
  goal: string;
  editingTemplateId?: string;
  editingMesoId?: string;
  initialStartDate?: string;
  initialDeloadWeightCut?: string;
  initialDisableSetProgression?: boolean;
  initialCompoundRir?: RIRRange;
  initialIsolationRir?: RIRRange;
  initialCustomRir?: boolean;
  templateCategory?: string;
  templateSex?: string;
  templateDescription?: string;
  key: number;
};

type CacheShape = {
  user: User;
  state: State;
};

type CatalogShape = {
  library: Exercise[];
  templates: Template[];
};

const CACHE_KEY = "chisel-cache";
const CATALOG_KEY = "chisel-catalog";
const CONFLICT_KEY = "chisel-conflict";
const SIDEBAR_KEY = "chisel-sidebar-collapsed";

function applyTheme(theme: string) {
  if (theme === "light") document.documentElement.classList.remove("dark");
  else document.documentElement.classList.add("dark");
}

const NAV: {
  id: ViewName;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "workout", label: "Workout", icon: Dumbbell },
  { id: "mesocycles", label: "Mesocycles", icon: FolderKanban },
  { id: "plan", label: "Plan", icon: PlusCircle },
  { id: "templates", label: "Templates", icon: LayoutGrid },
  { id: "custom", label: "Exercises", icon: Weight },
  { id: "settings", label: "Settings", icon: SettingsIcon },
];

function readCache(): (CacheShape & CatalogShape) | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CacheShape & CatalogShape>;
    if (!parsed?.user || !parsed?.state) return null;
    let library = parsed.library || [];
    let templates = parsed.templates || [];
    if (!parsed.library && !parsed.templates) {
      const catalogRaw = localStorage.getItem(CATALOG_KEY);
      if (catalogRaw) {
        const catalog = JSON.parse(catalogRaw) as Partial<CatalogShape>;
        library = catalog.library || [];
        templates = catalog.templates || [];
      }
    }
    const state = normalizeState(parsed.state);
    return { user: parsed.user, state, library, templates };
  } catch {
    return null;
  }
}

export default function App() {
  const [loading, setLoading] = React.useState(true);
  const [user, setUser] = React.useState<User | null>(null);
  const [state, setState] = React.useState<State | null>(null);
  const [library, setLibrary] = React.useState<Exercise[]>([]);
  const [builtinTemplates, setBuiltinTemplates] = React.useState<Template[]>(
    [],
  );
  const [view, setView] = React.useState<ViewName>("workout");
  const [selectedMesoId, setSelectedMesoId] = React.useState<string | null>(
    null,
  );
  const [builder, setBuilder] = React.useState<BuilderState | null>(null);
  const [summaryMesoId, setSummaryMesoId] = React.useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [toast, setToast] = React.useState("");
  const [syncStatus, setSyncStatus] = React.useState<SyncStatus>("synced");

  const stateRef = React.useRef<State | null>(null);
  const userRef = React.useRef<User | null>(null);
  const libraryRef = React.useRef<Exercise[]>([]);
  const templatesRef = React.useRef<Template[]>([]);
  const dirtyRef = React.useRef(false);
  const syncingRef = React.useRef(false);
  const syncTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const persistTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingCacheState = React.useRef<State | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3000);
  }

  function flushCache() {
    if (!userRef.current || !pendingCacheState.current) return;
    const cachedState = pendingCacheState.current;
    pendingCacheState.current = null;
    try {
      const payload: CacheShape = { user: userRef.current, state: cachedState };
      localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
    } catch {
      // Storage can be unavailable in private mode; offline caching is best-effort.
    }
  }

  function persistCache(nextState: State, immediate = false) {
    if (!userRef.current) return;
    pendingCacheState.current = nextState;
    if (immediate) {
      flushCache();
      return;
    }
    if (persistTimer.current) return;
    persistTimer.current = setTimeout(() => {
      persistTimer.current = null;
      flushCache();
    }, 250);
  }

  function persistCatalog() {
    try {
      const catalog: CatalogShape = {
        library: libraryRef.current,
        templates: templatesRef.current,
      };
      localStorage.setItem(CATALOG_KEY, JSON.stringify(catalog));
    } catch {
      // Storage can be unavailable in private mode; offline caching is best-effort.
    }
  }

  function selectDefaultMeso(mesocycles: Mesocycle[]) {
    if (mesocycles.length > 0) {
      setSelectedMesoId((prev) =>
        prev && mesocycles.some((m) => m.id === prev) ? prev : mesocycles[0].id,
      );
    } else {
      setSelectedMesoId(null);
    }
  }

  async function syncFullState() {
    const current = stateRef.current;
    if (!current || !getToken()) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setSyncStatus("offline");
      return;
    }
    if (syncingRef.current) {
      dirtyRef.current = true;
      return;
    }
    syncingRef.current = true;
    setSyncStatus("syncing");
    const snapshot = current;
    try {
      const res = await api.saveState(snapshot);
      const serverState = normalizeState(res.state);
      if (stateRef.current === snapshot) {
        stateRef.current = serverState;
        setState(serverState);
        persistCache(serverState, true);
        dirtyRef.current = false;
        setSyncStatus("synced");
      } else {
        // Snapshot was persisted; keep newer local edits but adopt the new
        // server revision so the next sync does not look stale.
        const latest = stateRef.current;
        if (latest) {
          const rebased = normalizeState({
            ...latest,
            schemaVersion: serverState.schemaVersion,
            revision: serverState.revision,
          });
          stateRef.current = rebased;
          setState(rebased);
          persistCache(rebased);
        }
        dirtyRef.current = true;
        setSyncStatus("pending");
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        logout();
        return;
      }
      if (e instanceof ApiError && e.status === 409) {
        try {
          localStorage.setItem(
            CONFLICT_KEY,
            JSON.stringify({
              at: new Date().toISOString(),
              state: stateRef.current || snapshot,
            }),
          );
        } catch {
          // Best-effort local backup.
        }
        const conflict = e.data as { state?: State } | null;
        if (conflict?.state) {
          const serverState = normalizeState(conflict.state);
          stateRef.current = serverState;
          setState(serverState);
          persistCache(serverState, true);
        }
        dirtyRef.current = false;
        setSyncStatus("synced");
        showToast(
          "Sync conflict — loaded latest server state (local copy backed up)",
        );
        return;
      }
      if (e instanceof ApiError && e.status === 400) {
        dirtyRef.current = true;
        setSyncStatus("pending");
        showToast(`Sync failed: ${e.message}`);
        return;
      }
      dirtyRef.current = true;
      setSyncStatus("offline");
    } finally {
      syncingRef.current = false;
      if (
        dirtyRef.current &&
        stateRef.current !== snapshot &&
        navigator.onLine
      ) {
        syncTimer.current = setTimeout(() => void syncFullState(), 400);
      }
    }
  }

  function commitState(
    next: State,
    syncMode: "debounce" | "immediate" | "none" = "debounce",
  ) {
    const normalized = normalizeState(next);
    stateRef.current = normalized;
    setState(normalized);
    persistCache(normalized);
    dirtyRef.current = true;
    if (syncMode === "none") {
      setSyncStatus(navigator.onLine ? "pending" : "offline");
      return;
    }
    if (syncTimer.current) clearTimeout(syncTimer.current);
    if (syncMode === "immediate") {
      void syncFullState();
    } else {
      setSyncStatus(navigator.onLine ? "pending" : "offline");
      syncTimer.current = setTimeout(() => void syncFullState(), 600);
    }
  }

  async function bootstrap() {
    setLoading(true);
    try {
      const data = await api.bootstrap();
      const nextState = normalizeState(data.state);
      userRef.current = data.user;
      libraryRef.current = data.library;
      templatesRef.current = data.templates;
      stateRef.current = nextState;
      setUser(data.user);
      setState(nextState);
      setLibrary(data.library);
      setBuiltinTemplates(data.templates);
      selectDefaultMeso(nextState.mesocycles);
      applyTheme(nextState.settings.theme);
      dirtyRef.current = false;
      setSyncStatus("synced");
      persistCatalog();
      persistCache(nextState, true);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setToken(null);
        userRef.current = null;
        stateRef.current = null;
        setUser(null);
        setState(null);
      } else {
        const cached = readCache();
        if (cached && getToken()) {
          userRef.current = cached.user;
          libraryRef.current = cached.library;
          templatesRef.current = cached.templates;
          stateRef.current = cached.state;
          setUser(cached.user);
          setState(cached.state);
          setLibrary(cached.library);
          setBuiltinTemplates(cached.templates);
          persistCatalog();
          selectDefaultMeso(cached.state.mesocycles);
          applyTheme(cached.state.settings.theme);
          dirtyRef.current = true;
          setSyncStatus("offline");
          showToast("Offline — loaded cached data");
        } else {
          setToken(null);
          setUser(null);
          setState(null);
        }
      }
    } finally {
      setLoading(false);
    }
  }

  React.useEffect(() => {
    if (getToken()) void bootstrap();
    else setLoading(false);
  }, []);

  const theme = state?.settings.theme;
  React.useEffect(() => {
    if (theme) applyTheme(theme);
  }, [theme]);

  React.useEffect(() => {
    const onOnline = () => {
      setSyncStatus(dirtyRef.current ? "pending" : "synced");
      if (dirtyRef.current) void syncFullState();
    };
    const onOffline = () => setSyncStatus("offline");
    const onPageHide = () => {
      if (persistTimer.current) {
        clearTimeout(persistTimer.current);
        persistTimer.current = null;
      }
      flushCache();
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onPageHide);
    if (!navigator.onLine) setSyncStatus("offline");
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onPageHide);
      if (syncTimer.current) clearTimeout(syncTimer.current);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (persistTimer.current) clearTimeout(persistTimer.current);
    };
  }, []);

  function navigate(v: ViewName) {
    setView(v);
    setBuilder(null);
    setMobileNavOpen(false);
  }

  function toggleSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0");
      } catch {
        // Storage can be unavailable in private mode; the preference is best-effort.
      }
      return next;
    });
  }

  function logout() {
    setToken(null);
    if (persistTimer.current) {
      clearTimeout(persistTimer.current);
      persistTimer.current = null;
    }
    pendingCacheState.current = null;
    try {
      localStorage.removeItem(CACHE_KEY);
      localStorage.removeItem(CATALOG_KEY);
      localStorage.removeItem(CONFLICT_KEY);
    } catch {
      // ignore
    }
    userRef.current = null;
    stateRef.current = null;
    dirtyRef.current = false;
    setUser(null);
    setState(null);
    setBuilder(null);
    setView("workout");
    setSyncStatus("synced");
  }

  function updateMesocycle(next: Mesocycle, immediate = false) {
    const current = stateRef.current;
    if (!current) return;
    commitState(
      {
        ...current,
        mesocycles: current.mesocycles.map((m) =>
          m.id === next.id ? next : m,
        ),
      },
      immediate ? "immediate" : "debounce",
    );
  }

  function createMesocycle(req: CreateMesocycleRequest): Promise<void> {
    const current = stateRef.current;
    if (!current) return Promise.resolve();
    const meso = createMesocycleFromDraft(req, current, libraryRef.current);
    commitState(
      { ...current, mesocycles: [meso, ...current.mesocycles] },
      "immediate",
    );
    setSelectedMesoId(meso.id);
    setBuilder(null);
    setView("workout");
    showToast("Mesocycle created");
    return Promise.resolve();
  }

  function updateExistingMesocycle(req: CreateMesocycleRequest): Promise<void> {
    const current = stateRef.current;
    if (!current || !builder?.editingMesoId) return Promise.resolve();
    const existing = current.mesocycles.find(
      (m) => m.id === builder.editingMesoId,
    );
    if (!existing) return Promise.resolve();
    const updated = updateMesocycleFromDraft(
      existing,
      req,
      current,
      libraryRef.current,
    );
    commitState(
      {
        ...current,
        mesocycles: current.mesocycles.map((m) =>
          m.id === updated.id ? updated : m,
        ),
      },
      "immediate",
    );
    setBuilder(null);
    showToast("Mesocycle updated");
    return Promise.resolve();
  }

  function openMesoEditor(meso: Mesocycle, returnView: ViewName = "workout") {
    setBuilder({
      mode: "mesocycle",
      returnView,
      name: meso.name,
      days: mesocycleToDraftDays(meso),
      sourceTemplate: meso.sourceTemplate,
      weeks: meso.weeks,
      units: meso.units,
      goal: meso.goal,
      initialStartDate: meso.startedAt,
      initialDeloadWeightCut: meso.deloadWeightCut,
      // Editing honors the mesocycle's own state; only the create flow
      // (no initial value) falls back to the settings default.
      initialDisableSetProgression: meso.disableSetProgression ?? false,
      initialCompoundRir: meso.compoundRir,
      initialIsolationRir: meso.isolationRir,
      initialCustomRir: meso.customRir,
      editingMesoId: meso.id,
      key: Date.now(),
    });
  }

  function saveTemplate(tpl: Partial<Template>): Promise<void> {
    const current = stateRef.current;
    if (!current) return Promise.resolve();
    const base: Template = {
      id: builder?.editingTemplateId || uid("tpl"),
      name: tpl.name?.trim() || "Untitled template",
      category: tpl.category || "Custom",
      sex: tpl.sex || "All",
      daysPerWeek:
        tpl.daysPerWeek || countTrainingDays(tpl.workouts || []) || 1,
      weeks: tpl.weeks || current.settings.mesocycleWeeks || 5,
      description: tpl.description,
      builtIn: false,
      workouts: tpl.workouts || [],
    };
    const templates = builder?.editingTemplateId
      ? current.templates.map((t) =>
          t.id === builder.editingTemplateId ? base : t,
        )
      : [...current.templates, base];
    commitState({ ...current, templates }, "immediate");
    showToast(
      builder?.editingTemplateId ? "Template updated" : "Template saved",
    );
    setBuilder(null);
    setView("templates");
    return Promise.resolve();
  }

  function openTemplateBuilder(tpl?: Template, duplicate = false) {
    setBuilder({
      mode: "template",
      returnView: "templates",
      name: tpl ? (duplicate ? `${tpl.name} (copy)` : tpl.name) : "",
      days: tpl
        ? templateToDraftDays(tpl, library, state?.customExercises || [])
        : undefined,
      weeks: tpl?.weeks || state?.settings.mesocycleWeeks || 5,
      units: state?.settings.units || "lb",
      goal: state?.settings.goal || "bulk",
      editingTemplateId: duplicate ? undefined : tpl?.id,
      templateCategory: tpl?.category,
      templateSex: tpl?.sex,
      templateDescription: tpl?.description,
      key: Date.now(),
    });
  }

  function useTemplate(tpl: Template) {
    setBuilder({
      mode: "mesocycle",
      returnView: "plan",
      name: tpl.name,
      days: templateToDraftDays(tpl, library, state?.customExercises || []),
      sourceTemplate: tpl.name,
      weeks: tpl.weeks || state?.settings.mesocycleWeeks || 5,
      units: state?.settings.units || "lb",
      goal: state?.settings.goal || "bulk",
      key: Date.now(),
    });
    setView("plan");
  }

  function buildScratch() {
    setBuilder({
      mode: "mesocycle",
      returnView: "plan",
      name: "Untitled mesocycle",
      days: [{ name: "Monday", label: "", muscleGroups: [] }],
      weeks: state?.settings.mesocycleWeeks || 5,
      units: state?.settings.units || "lb",
      goal: state?.settings.goal || "bulk",
      key: Date.now(),
    });
    setView("plan");
  }

  function handleDeleteMeso(m: Mesocycle) {
    if (!confirm(`Delete "${m.name}"?`)) return;
    const current = stateRef.current;
    if (!current) return;
    const mesocycles = current.mesocycles.filter((x) => x.id !== m.id);
    commitState({ ...current, mesocycles }, "immediate");
    if (selectedMesoId === m.id) {
      setSelectedMesoId(mesocycles[0]?.id || null);
    }
    showToast("Mesocycle deleted");
  }

  function handleNextMeso(m: Mesocycle) {
    const current = stateRef.current;
    if (!current) return;
    const next = nextMesocycle(m, current.settings);
    commitState(
      { ...current, mesocycles: [next, ...current.mesocycles] },
      "immediate",
    );
    setSelectedMesoId(next.id);
    setView("workout");
    showToast("Next mesocycle generated");
  }

  async function saveSettings(settings: Settings) {
    const current = stateRef.current;
    if (!current) return;
    const normalized = normalizeSettings(settings);
    commitState({ ...current, settings: normalized }, "none");
    applyTheme(normalized.theme);
    showToast("Settings saved");
    await syncFullState();
  }

  function createCustomExercise(ex: Partial<Exercise>): Promise<void> {
    const current = stateRef.current;
    if (!current) return Promise.resolve();
    const created: Exercise = {
      id: uid("cex"),
      name: ex.name?.trim() || "Custom exercise",
      muscle: ex.muscle || "Chest",
      secondaryMuscles: ex.secondaryMuscles || [],
      equipment: ex.equipment || "Other",
      videoUrl: ex.videoUrl,
      notes: ex.notes,
      repStart: ex.repStart || 13,
      repEnd: ex.repEnd || 16,
      base10rm: ex.base10rm || 0,
      weightIncrement: ex.weightIncrement || 5,
      isCompound: !!ex.isCompound,
      custom: true,
    };
    commitState(
      { ...current, customExercises: [...current.customExercises, created] },
      "immediate",
    );
    showToast("Custom exercise created");
    return Promise.resolve();
  }

  function updateCustomExercise(
    id: string,
    ex: Partial<Exercise>,
  ): Promise<void> {
    const current = stateRef.current;
    if (!current) return Promise.resolve();
    commitState(
      {
        ...current,
        customExercises: current.customExercises.map((e) =>
          e.id === id ? { ...e, ...ex, id, custom: true } : e,
        ),
      },
      "immediate",
    );
    showToast("Custom exercise updated");
    return Promise.resolve();
  }

  function deleteCustomExercise(id: string): Promise<void> {
    const current = stateRef.current;
    if (!current) return Promise.resolve();
    const ex = current.customExercises.find((e) => e.id === id);
    if (!confirm(`Delete exercise "${ex?.name ?? id}"?`)) {
      return Promise.resolve();
    }
    commitState(
      {
        ...current,
        customExercises: current.customExercises.filter((e) => e.id !== id),
      },
      "immediate",
    );
    showToast("Custom exercise deleted");
    return Promise.resolve();
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Loading…
      </div>
    );
  }
  if (!user || !state) {
    return <AuthView onAuthed={bootstrap} />;
  }

  const selectedMeso =
    state.mesocycles.find((m) => m.id === selectedMesoId) ||
    state.mesocycles[0] ||
    null;
  const summaryMeso =
    state.mesocycles.find((m) => m.id === summaryMesoId) || null;
  const displayName =
    state.settings.displayName?.trim() || user.name?.trim() || user.email;
  const syncLabel =
    syncStatus === "syncing"
      ? "Syncing…"
      : syncStatus === "pending"
        ? "Pending sync"
        : syncStatus === "offline"
          ? "Offline"
          : "Synced";
  const syncDotClass =
    syncStatus === "synced"
      ? "bg-emerald-500"
      : syncStatus === "syncing"
        ? "animate-pulse bg-sky-400"
        : "bg-amber-400";

  const renderNav = (collapsed: boolean) => (
    <nav className="flex w-full flex-col gap-0.5">
      {NAV.map((item) => {
        const Icon = item.icon;
        const active = view === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => navigate(item.id)}
            data-testid={`nav-${item.id}`}
            title={collapsed ? item.label : undefined}
            aria-label={collapsed ? item.label : undefined}
            className={`flex items-center rounded-lg text-left text-sm font-medium transition-colors ${
              collapsed ? "justify-center px-0 py-2" : "gap-3 px-3 py-2"
            } ${
              active
                ? "bg-accent text-accent-foreground"
                : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
            }`}
          >
            <Icon className="size-4" />
            {!collapsed && item.label}
          </button>
        );
      })}
    </nav>
  );

  const githubLink = (
    <a
      href="https://github.com/camdenboren/chisel"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="GitHub repository"
      title={sidebarCollapsed ? "GitHub repository" : undefined}
      className="justify-self-center text-muted-foreground transition-colors hover:text-foreground"
      data-testid="github-link"
    >
      <GitHubIcon className="size-3.5" />
    </a>
  );

  let content: React.ReactNode;
  if (builder) {
    const isTemplate = builder.mode === "template";
    content = (
      <BuilderView
        key={builder.key}
        mode={builder.mode}
        title={
          isTemplate
            ? builder.editingTemplateId
              ? "Edit template"
              : "Create a template"
            : builder.editingMesoId
              ? "Edit mesocycle"
              : "Plan a mesocycle"
        }
        initialName={builder.name}
        initialDays={builder.days}
        sourceTemplate={builder.sourceTemplate}
        initialWeeks={builder.weeks}
        initialUnits={builder.units}
        initialGoal={builder.goal}
        initialCategory={builder.templateCategory}
        initialSex={builder.templateSex}
        initialDescription={builder.templateDescription}
        initialStartDate={builder.initialStartDate}
        initialDeloadWeightCut={builder.initialDeloadWeightCut}
        initialDisableSetProgression={builder.initialDisableSetProgression}
        initialCompoundRir={builder.initialCompoundRir}
        initialIsolationRir={builder.initialIsolationRir}
        initialCustomRir={builder.initialCustomRir}
        editingMesocycle={!!builder.editingMesoId}
        settings={state.settings}
        library={library}
        customExercises={state.customExercises}
        onBack={() => {
          setBuilder(null);
          setView(builder.returnView);
        }}
        onSaveTemplate={saveTemplate}
        onCreateMesocycle={createMesocycle}
        onUpdateMesocycle={updateExistingMesocycle}
      />
    );
  } else if (view === "workout") {
    content = selectedMeso ? (
      <WorkoutView
        key={selectedMeso.id}
        meso={selectedMeso}
        settings={state.settings}
        library={library}
        customExercises={state.customExercises}
        onUpdate={updateMesocycle}
      />
    ) : (
      <div className="space-y-5">
        <h1 className="text-2xl font-bold sm:text-3xl">Workout</h1>
        <div className="rounded-xl border border-dashed p-10 text-center">
          <h2 className="mb-2 text-xl font-semibold">No active mesocycle</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Plan a mesocycle or pick a template to start training.
          </p>
          <Button onClick={() => navigate("plan")}>
            <PlusCircle className="size-4" /> Plan a new mesocycle
          </Button>
        </div>
      </div>
    );
  } else if (view === "mesocycles") {
    content = (
      <MesocyclesView
        mesocycles={state.mesocycles}
        onOpen={(id) => {
          setSelectedMesoId(id);
          setView("workout");
        }}
        onNew={() => navigate("plan")}
        onSummary={(m) => setSummaryMesoId(m.id)}
        onNext={handleNextMeso}
        onDelete={handleDeleteMeso}
        onRename={(m, name) => updateMesocycle({ ...m, name }, true)}
        onStartDate={(m, startedAt) =>
          updateMesocycle({ ...m, startedAt }, true)
        }
        onReset={(m) => {
          const next = deepClone(m);
          resetMesocycle(next);
          updateMesocycle(next, true);
          showToast("Mesocycle reset");
        }}
        onEdit={(m) => openMesoEditor(m, "mesocycles")}
        onNotes={(m, notes) => updateMesocycle({ ...m, notes }, true)}
        onEnd={(m) => updateMesocycle({ ...m, status: "completed" }, true)}
      />
    );
  } else if (view === "templates") {
    content = (
      <TemplatesView
        builtinTemplates={builtinTemplates}
        savedTemplates={state.templates}
        library={library}
        onUseTemplate={useTemplate}
        onCreate={() => openTemplateBuilder()}
        onEdit={(tpl) => openTemplateBuilder(tpl)}
        onDuplicate={(tpl) => openTemplateBuilder(tpl, true)}
        onDelete={(tpl) => {
          if (!confirm(`Delete template "${tpl.name}"?`)) return;
          const current = stateRef.current;
          if (!current) return;
          commitState(
            {
              ...current,
              templates: current.templates.filter((t) => t.id !== tpl.id),
            },
            "immediate",
          );
          showToast("Template deleted");
        }}
      />
    );
  } else if (view === "custom") {
    content = (
      <ExercisesView
        builtinExercises={library}
        customExercises={state.customExercises}
        onCreate={createCustomExercise}
        onUpdate={updateCustomExercise}
        onDelete={deleteCustomExercise}
      />
    );
  } else if (view === "plan") {
    content = (
      <PlanView
        builtinTemplates={builtinTemplates}
        savedTemplates={state.templates}
        library={library}
        onUseTemplate={useTemplate}
        onFindTemplate={() => navigate("templates")}
        onBuildScratch={buildScratch}
      />
    );
  } else {
    content = (
      <SettingsView
        user={user}
        settings={state.settings}
        onSave={saveSettings}
        onLogout={logout}
      />
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside
        className={`fixed inset-y-0 left-0 hidden flex-col border-r bg-sidebar transition-[width] md:flex ${
          sidebarCollapsed ? "w-16 px-2 py-4" : "w-60 p-4"
        }`}
      >
        <div
          className={`mb-6 ${
            sidebarCollapsed
              ? "flex flex-col items-center gap-1"
              : "flex items-center justify-between gap-2 px-2"
          }`}
        >
          <div className="flex items-center gap-2 text-lg font-bold">
            <Logo className="size-6" />
            {!sidebarCollapsed && " chisel"}
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={toggleSidebar}
            aria-label="Toggle Sidebar"
            title="Toggle Sidebar"
            data-testid="sidebar-toggle"
          >
            <PanelLeft className="size-4" />
          </Button>
        </div>
        {renderNav(sidebarCollapsed)}
        {sidebarCollapsed && (
          <div className="mt-auto flex flex-col items-center gap-4 pt-2">
            {githubLink}
            <span
              role="img"
              aria-label={syncLabel}
              title={syncLabel}
              data-testid="sync-status"
              className={`size-2 rounded-full ${syncDotClass}`}
            />
          </div>
        )}
        {!sidebarCollapsed && (
          <div className="mt-auto flex justify-center px-2 pt-2 text-xs text-muted-foreground">
            <div className="grid w-fit grid-cols-[auto_auto] items-center gap-x-4 gap-y-1 rounded-lg border bg-muted/20 px-3 py-2">
              {githubLink}
              <Badge variant="outline" className="justify-self-center">
                v0.1.0
              </Badge>
              <div className="max-w-28 truncate justify-self-start">
                {displayName}
              </div>
              <Badge
                variant={syncStatus === "synced" ? "secondary" : "outline"}
                className="justify-self-center"
                data-testid="sync-status"
              >
                <span
                  aria-hidden="true"
                  className={`size-1.5 rounded-full ${syncDotClass}`}
                />
                {syncLabel}
              </Badge>
            </div>
          </div>
        )}
      </aside>

      <div
        className={`transition-[padding] ${
          sidebarCollapsed ? "md:pl-16" : "md:pl-60"
        }`}
      >
        <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-background/90 pt-[calc(0.75rem_+_env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-3 pl-[max(1rem,env(safe-area-inset-left))] backdrop-blur-sm md:hidden">
          <div className="flex items-center gap-2 font-semibold">
            <Logo className="size-6" /> chisel
          </div>
          <div className="flex items-center gap-2">
            {syncStatus === "offline" && (
              <Badge variant="destructive">{syncLabel}</Badge>
            )}
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="size-5" />
            </Button>
          </div>
        </header>
        <main
          className={`mx-auto px-4 pt-5 pb-[calc(4rem_+_env(safe-area-inset-bottom))] sm:px-6 md:py-8 ${
            builder ? "max-w-[85rem]" : "max-w-6xl"
          }`}
        >
          {content}
        </main>
      </div>

      <Dialog open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>Menu</DialogTitle>
          </DialogHeader>
          {renderNav(false)}
        </DialogContent>
      </Dialog>

      <SummaryDialog
        meso={summaryMeso}
        open={!!summaryMesoId}
        onOpenChange={(v) => !v && setSummaryMesoId(null)}
      />

      {syncStatus === "offline" && (
        <div
          className="pointer-events-none select-none fixed top-[calc(1rem_+_env(safe-area-inset-top))] left-1/2 z-100 w-[min(92vw,32rem)] -translate-x-1/2 rounded-lg border border-amber-500/40 bg-popover px-3 py-2 text-xs text-amber-200 shadow-lg"
          data-testid="offline-banner"
        >
          You are offline. Changes are saved on this device and will sync when
          you reconnect.
        </div>
      )}

      {toast && (
        <div
          className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-100 rounded-lg border bg-popover px-4 py-2 text-sm text-popover-foreground shadow-lg"
          data-testid="toast"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
