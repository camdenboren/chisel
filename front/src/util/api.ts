// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import type {
  Biofeedback,
  BootstrapData,
  CreateMesocycleRequest,
  Exercise,
  Mesocycle,
  Settings,
  State,
  Template,
} from "@/util/types";

const TOKEN_KEY = "chisel-token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(path, {
    ...options,
    headers,
    cache: "no-store",
  });
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) {
    const msg =
      typeof data === "object" && data && "error" in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

export const api = {
  login(email: string, password: string) {
    return request<{ token: string; user: BootstrapData["user"] }>(
      "/api/app/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ email, password }),
      },
    );
  },
  register(email: string, password: string, name: string) {
    return request<{ token: string; user: BootstrapData["user"] }>(
      "/api/app/auth/register",
      {
        method: "POST",
        body: JSON.stringify({ email, password, name }),
      },
    );
  },
  bootstrap() {
    return request<BootstrapData>("/api/app/bootstrap");
  },
  saveState(state: State) {
    return request<{ state: State }>("/api/app/state", {
      method: "PUT",
      body: JSON.stringify(state),
    });
  },
  saveSettings(settings: Settings) {
    return request<{ settings: Settings }>("/api/app/settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    });
  },
  createExercise(ex: Partial<Exercise>) {
    return request<{ exercise: Exercise; state: State }>("/api/app/exercises", {
      method: "POST",
      body: JSON.stringify(ex),
    });
  },
  updateExercise(id: string, ex: Partial<Exercise>) {
    return request<{ exercise: Exercise; state: State }>(
      `/api/app/exercises/${id}`,
      {
        method: "PUT",
        body: JSON.stringify(ex),
      },
    );
  },
  deleteExercise(id: string) {
    return request<{ state: State }>(`/api/app/exercises/${id}`, {
      method: "DELETE",
    });
  },
  createTemplate(tpl: Partial<Template>) {
    return request<{ template: Template; state: State }>("/api/app/templates", {
      method: "POST",
      body: JSON.stringify(tpl),
    });
  },
  updateTemplate(id: string, tpl: Partial<Template>) {
    return request<{ template: Template; state: State }>(
      `/api/app/templates/${id}`,
      {
        method: "PUT",
        body: JSON.stringify(tpl),
      },
    );
  },
  deleteTemplate(id: string) {
    return request<{ state: State }>(`/api/app/templates/${id}`, {
      method: "DELETE",
    });
  },
  createMesocycle(req: CreateMesocycleRequest) {
    return request<{ mesocycle: Mesocycle; state: State }>(
      "/api/app/mesocycles",
      {
        method: "POST",
        body: JSON.stringify(req),
      },
    );
  },
  updateMesocycle(m: Mesocycle) {
    return request<{ mesocycle: Mesocycle; state: State }>(
      `/api/app/mesocycles/${m.id}`,
      {
        method: "PUT",
        body: JSON.stringify(m),
      },
    );
  },
  deleteMesocycle(id: string) {
    return request<{ state: State }>(`/api/app/mesocycles/${id}`, {
      method: "DELETE",
    });
  },
  nextMesocycle(id: string) {
    return request<{ mesocycle: Mesocycle; state: State }>(
      `/api/app/mesocycles/${id}/next`,
      {
        method: "POST",
      },
    );
  },
  calculateSets(payload: { sets: number; feedback: Biofeedback }) {
    return request<{ sets: number; recommendedSets: number }>(
      "/api/app/calculate-sets",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
  },
};
