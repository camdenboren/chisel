// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/pocketbase/dbx"
	"github.com/pocketbase/pocketbase"
	"github.com/pocketbase/pocketbase/apis"
	"github.com/pocketbase/pocketbase/core"
)

const maxStateBytes = 16 << 20

func ensureCollections(app core.App) error {
	users, err := app.FindCollectionByNameOrId("users")
	if err != nil {
		users = core.NewAuthCollection("users")
		users.Fields.Add(&core.TextField{Name: "name", Max: 120})
		// The app uses its own /api/app/auth endpoints. Lock direct record CRUD.
		users.ListRule = nil
		users.ViewRule = nil
		users.CreateRule = nil
		users.UpdateRule = nil
		users.DeleteRule = nil
		if err := app.Save(users); err != nil {
			return fmt.Errorf("create users collection: %w", err)
		}
	}

	if _, err := app.FindCollectionByNameOrId("user_states"); err != nil {
		states := core.NewBaseCollection("user_states")
		states.Fields.Add(
			&core.RelationField{
				Name:         "owner",
				CollectionId: users.Id,
				MaxSelect:    1,
				Required:     true,
			},
			&core.JSONField{
				Name:    "data",
				MaxSize: maxStateBytes,
			},
		)
		// All access goes through authenticated /api/app routes, which always
		// scope by the authenticated owner.
		states.ListRule = nil
		states.ViewRule = nil
		states.CreateRule = nil
		states.UpdateRule = nil
		states.DeleteRule = nil
		states.Indexes = append(states.Indexes, "CREATE UNIQUE INDEX idx_user_states_owner ON user_states (owner)")
		if err := app.Save(states); err != nil {
			return fmt.Errorf("create user_states collection: %w", err)
		}
	}
	return nil
}

func normalizeRIRRange(r RIRRange) RIRRange {
	if !r.Configured && r.Start == 0 && r.End == 0 {
		r = RIRRange{Start: 3, End: 0}
	}
	r.Start = clamp(r.Start, -1, 4)
	r.End = clamp(r.End, -1, 4)
	r.Configured = true
	return r
}

func normalizeJumpPercents(current, defaults map[string]float64) map[string]float64 {
	out := make(map[string]float64, len(defaults))
	for k, v := range defaults {
		out[k] = v
	}
	for k, v := range current {
		out[k] = v
	}
	return out
}

func normalizeState(s *State) {
	if s.CustomExercises == nil {
		s.CustomExercises = []Exercise{}
	}
	if s.Templates == nil {
		s.Templates = []Template{}
	}
	if s.Mesocycles == nil {
		s.Mesocycles = []Mesocycle{}
	}
	if s.Settings.Units == "" {
		s.Settings.Units = "lb"
	}
	if s.Settings.Goal == "" {
		s.Settings.Goal = "bulk"
	}
	if s.Settings.Theme == "" {
		s.Settings.Theme = "dark"
	}
	def := DefaultSettings()
	s.Settings.IntraJumpPercents = normalizeJumpPercents(s.Settings.IntraJumpPercents, def.IntraJumpPercents)
	s.Settings.InterJumpPercents = normalizeJumpPercents(s.Settings.InterJumpPercents, def.InterJumpPercents)
	if s.Settings.MaintenanceMuscles == nil {
		s.Settings.MaintenanceMuscles = []string{}
	}
	if s.Settings.MesocycleWeeks < 1 || s.Settings.MesocycleWeeks > 12 {
		s.Settings.MesocycleWeeks = 5
	}
	s.Settings.DeloadWeightCut = normalizeDeloadWeightCut(s.Settings.DeloadWeightCut)
	if s.Settings.AddRepMaxJumpPercent <= 0 || s.Settings.AddRepMaxJumpPercent > 100 {
		s.Settings.AddRepMaxJumpPercent = def.AddRepMaxJumpPercent
	}
	s.Settings.CompoundRIR = normalizeRIRRange(s.Settings.CompoundRIR)
	s.Settings.IsolationRIR = normalizeRIRRange(s.Settings.IsolationRIR)
	for i := range s.Mesocycles {
		HydrateTargets(&s.Mesocycles[i], s.Settings)
	}
}

func loadState(app core.App, userID string) (State, *core.Record, error) {
	col, err := app.FindCollectionByNameOrId("user_states")
	if err != nil {
		return State{}, nil, err
	}
	rec, err := app.FindFirstRecordByFilter(col, "owner = {:owner}", dbx.Params{"owner": userID})
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			rec = core.NewRecord(col)
			rec.Set("owner", userID)
			rec.Set("data", "{}")
			if err := app.Save(rec); err != nil {
				return State{}, nil, err
			}
			return DefaultState(), rec, nil
		}
		return State{}, nil, err
	}
	state := DefaultState()
	raw := rec.GetString("data")
	if strings.TrimSpace(raw) != "" && raw != "{}" {
		if err := json.Unmarshal([]byte(raw), &state); err != nil {
			return State{}, nil, fmt.Errorf("decode state: %w", err)
		}
	}
	normalizeState(&state)
	return state, rec, nil
}

func normalizeExercise(ex *Exercise) error {
	ex.Name = strings.TrimSpace(ex.Name)
	ex.Muscle = strings.TrimSpace(ex.Muscle)
	if ex.Name == "" || ex.Muscle == "" {
		return errors.New("name and muscle are required")
	}
	ex.VideoURL = strings.TrimSpace(ex.VideoURL)
	if ex.VideoURL != "" {
		u, err := url.Parse(ex.VideoURL)
		if err != nil || u.Host == "" || (u.Scheme != "http" && u.Scheme != "https") {
			return errors.New("video URL must use http or https")
		}
	}
	if ex.RepStart <= 0 {
		ex.RepStart = 12
	}
	if ex.RepEnd < ex.RepStart {
		ex.RepEnd = ex.RepStart + 3
	}
	if ex.WeightIncrement <= 0 {
		ex.WeightIncrement = 5
	}
	return nil
}

func saveState(app core.App, rec *core.Record, state State) error {
	b, err := json.Marshal(state)
	if err != nil {
		return err
	}
	rec.Set("data", string(b))
	return app.Save(rec)
}

func jsonError(e *core.RequestEvent, status int, msg string) error {
	return e.JSON(status, map[string]any{"error": msg})
}

func authUser(e *core.RequestEvent) (*core.Record, error) {
	auth := strings.TrimSpace(e.Request.Header.Get("Authorization"))
	scheme, token, ok := strings.Cut(auth, " ")
	if !ok || !strings.EqualFold(scheme, "Bearer") {
		return nil, errors.New("missing auth token")
	}
	token = strings.TrimSpace(token)
	if token == "" {
		return nil, errors.New("missing auth token")
	}
	rec, err := e.App.FindAuthRecordByToken(token, core.TokenTypeAuth)
	if err != nil || rec == nil {
		return nil, errors.New("invalid or expired auth token")
	}
	if rec.Collection().Name != "users" {
		return nil, errors.New("invalid auth collection")
	}
	return rec, nil
}

type authHandler func(e *core.RequestEvent, user *core.Record) error

func withAuth(fn authHandler) func(e *core.RequestEvent) error {
	return func(e *core.RequestEvent) error {
		user, err := authUser(e)
		if err != nil {
			return jsonError(e, http.StatusUnauthorized, err.Error())
		}
		return fn(e, user)
	}
}

type authRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
	Name     string `json:"name"`
}

const (
	authRateLimit  = 30
	authRateWindow = 15 * time.Minute
)

type authRateEntry struct {
	count int
	reset time.Time
}

var authRateLimiter = struct {
	sync.Mutex
	entries map[string]authRateEntry
}{entries: make(map[string]authRateEntry)}

func checkAuthAttempt(e *core.RequestEvent) error {
	ip := e.RealIP()
	if allowAuthAttempt(ip) {
		return nil
	}
	slog.Warn("auth rate limited", "ip", ip, "path", e.Request.URL.Path)
	e.Response.Header().Set("Retry-After", "900")
	return jsonError(e, http.StatusTooManyRequests, "too many authentication attempts; try again later")
}

func allowAuthAttempt(ip string) bool {
	if ip == "" {
		ip = "unknown"
	}
	now := time.Now()
	authRateLimiter.Lock()
	defer authRateLimiter.Unlock()

	if len(authRateLimiter.entries) > 1024 {
		for key, entry := range authRateLimiter.entries {
			if now.After(entry.reset) {
				delete(authRateLimiter.entries, key)
			}
		}
	}

	entry, ok := authRateLimiter.entries[ip]
	if !ok || now.After(entry.reset) {
		authRateLimiter.entries[ip] = authRateEntry{count: 1, reset: now.Add(authRateWindow)}
		return true
	}
	if entry.count >= authRateLimit {
		return false
	}
	entry.count++
	authRateLimiter.entries[ip] = entry
	return true
}

func updateByID[T any](items []T, id string, replacement T, idOf func(T) string) bool {
	for i := range items {
		if idOf(items[i]) == id {
			items[i] = replacement
			return true
		}
	}
	return false
}

func deleteByID[T any](items []T, id string, idOf func(T) string) ([]T, bool) {
	out := items[:0]
	found := false
	for _, item := range items {
		if idOf(item) == id {
			found = true
			continue
		}
		out = append(out, item)
	}
	return out, found
}

func userPayload(rec *core.Record) map[string]any {
	return map[string]any{
		"id":    rec.Id,
		"email": rec.Email(),
		"name":  rec.GetString("name"),
	}
}

func registerAuthRoutes(app *pocketbase.PocketBase) {
	app.OnServe().BindFunc(func(se *core.ServeEvent) error {
		r := se.Router.Group("/api/app")
		r.Bind(apis.GzipWithConfig(apis.GzipConfig{Level: 5, MinLength: 1024}))
		r.Bind(apis.BodyLimit(maxStateBytes))
		r.BindFunc(func(e *core.RequestEvent) error {
			e.Response.Header().Set("Cache-Control", "no-store")
			return e.Next()
		})

		r.GET("/health", func(e *core.RequestEvent) error {
			return e.JSON(http.StatusOK, map[string]any{"ok": true})
		})

		r.POST("/auth/register", func(e *core.RequestEvent) error {
			if err := checkAuthAttempt(e); err != nil {
				return err
			}
			var body authRequest
			if err := e.BindBody(&body); err != nil {
				return jsonError(e, http.StatusBadRequest, "invalid body")
			}
			body.Email = strings.ToLower(strings.TrimSpace(body.Email))
			passwordLen := utf8.RuneCountInString(body.Password)
			if body.Email == "" || passwordLen < 8 || passwordLen > 71 {
				return jsonError(e, http.StatusBadRequest, "valid email and password (8-71 chars) required")
			}
			usersCol, err := e.App.FindCollectionByNameOrId("users")
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, "users collection missing")
			}
			if _, err := e.App.FindAuthRecordByEmail(usersCol, body.Email); err == nil {
				slog.Warn("auth register rejected", "reason", "email_in_use", "email", body.Email, "ip", e.RealIP())
				return jsonError(e, http.StatusConflict, "an account with this email already exists")
			}
			rec := core.NewRecord(usersCol)
			rec.SetEmail(body.Email)
			rec.SetPassword(body.Password)
			rec.Set("name", strings.TrimSpace(body.Name))
			rec.SetVerified(true)
			if err := e.App.Save(rec); err != nil {
				return jsonError(e, http.StatusBadRequest, err.Error())
			}
			// ensure user state exists
			_, _, _ = loadState(e.App, rec.Id)
			token, err := rec.NewAuthToken()
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			slog.Info("auth register succeeded", "userId", rec.Id, "email", rec.Email(), "ip", e.RealIP())
			return e.JSON(http.StatusCreated, map[string]any{"token": token, "user": userPayload(rec)})
		})

		r.POST("/auth/login", func(e *core.RequestEvent) error {
			if err := checkAuthAttempt(e); err != nil {
				return err
			}
			var body authRequest
			if err := e.BindBody(&body); err != nil {
				return jsonError(e, http.StatusBadRequest, "invalid body")
			}
			body.Email = strings.ToLower(strings.TrimSpace(body.Email))
			usersCol, err := e.App.FindCollectionByNameOrId("users")
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, "users collection missing")
			}
			rec, err := e.App.FindAuthRecordByEmail(usersCol, body.Email)
			if err != nil || rec == nil || !rec.ValidatePassword(body.Password) {
				slog.Warn("auth login failed", "email", body.Email, "ip", e.RealIP())
				return jsonError(e, http.StatusUnauthorized, "invalid email or password")
			}
			token, err := rec.NewAuthToken()
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			slog.Info("auth login succeeded", "userId", rec.Id, "email", rec.Email(), "ip", e.RealIP())
			return e.JSON(http.StatusOK, map[string]any{"token": token, "user": userPayload(rec)})
		})

		r.GET("/me", withAuth(func(e *core.RequestEvent, user *core.Record) error {
			return e.JSON(http.StatusOK, map[string]any{"user": userPayload(user)})
		}))

		r.GET("/bootstrap", withAuth(func(e *core.RequestEvent, user *core.Record) error {
			state, _, err := loadState(e.App, user.Id)
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			return e.JSON(http.StatusOK, map[string]any{
				"user":         userPayload(user),
				"state":        state,
				"library":      BuiltinExercises(),
				"templates":    BuiltinTemplates(),
				"muscleGroups": MuscleGroups,
				"serverTime":   nowISO(),
			})
		}))

		r.GET("/library", withAuth(func(e *core.RequestEvent, user *core.Record) error {
			return e.JSON(http.StatusOK, map[string]any{
				"library":      BuiltinExercises(),
				"muscleGroups": MuscleGroups,
			})
		}))

		r.GET("/state", withAuth(func(e *core.RequestEvent, user *core.Record) error {
			state, _, err := loadState(e.App, user.Id)
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			return e.JSON(http.StatusOK, map[string]any{"state": state})
		}))

		r.PUT("/state", withAuth(func(e *core.RequestEvent, user *core.Record) error {
			var state State
			if err := e.BindBody(&state); err != nil {
				return jsonError(e, http.StatusBadRequest, "invalid state")
			}
			_, rec, err := loadState(e.App, user.Id)
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			normalizeState(&state)
			if err := saveState(e.App, rec, state); err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			return e.JSON(http.StatusOK, map[string]any{"state": state})
		}))

		r.PUT("/settings", withAuth(func(e *core.RequestEvent, user *core.Record) error {
			var settings Settings
			if err := e.BindBody(&settings); err != nil {
				return jsonError(e, http.StatusBadRequest, "invalid settings")
			}
			state, rec, err := loadState(e.App, user.Id)
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			state.Settings = settings
			normalizeState(&state)
			if err := saveState(e.App, rec, state); err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			return e.JSON(http.StatusOK, map[string]any{"settings": state.Settings})
		}))

		// ---- Custom exercises ----
		r.POST("/exercises", withAuth(func(e *core.RequestEvent, user *core.Record) error {
			var ex Exercise
			if err := e.BindBody(&ex); err != nil {
				return jsonError(e, http.StatusBadRequest, "invalid exercise")
			}
			ex.ID = newID("cex")
			ex.Custom = true
			if err := normalizeExercise(&ex); err != nil {
				return jsonError(e, http.StatusBadRequest, err.Error())
			}
			state, rec, err := loadState(e.App, user.Id)
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			state.CustomExercises = append(state.CustomExercises, ex)
			if err := saveState(e.App, rec, state); err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			return e.JSON(http.StatusCreated, map[string]any{"exercise": ex, "state": state})
		}))

		r.PUT("/exercises/{id}", withAuth(func(e *core.RequestEvent, user *core.Record) error {
			id := e.Request.PathValue("id")
			var ex Exercise
			if err := e.BindBody(&ex); err != nil {
				return jsonError(e, http.StatusBadRequest, "invalid exercise")
			}
			ex.ID = id
			ex.Custom = true
			if err := normalizeExercise(&ex); err != nil {
				return jsonError(e, http.StatusBadRequest, err.Error())
			}
			state, rec, err := loadState(e.App, user.Id)
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			if !updateByID(state.CustomExercises, id, ex, func(e Exercise) string { return e.ID }) {
				return jsonError(e, http.StatusNotFound, "exercise not found")
			}
			if err := saveState(e.App, rec, state); err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			return e.JSON(http.StatusOK, map[string]any{"exercise": ex, "state": state})
		}))

		r.DELETE("/exercises/{id}", withAuth(func(e *core.RequestEvent, user *core.Record) error {
			id := e.Request.PathValue("id")
			state, rec, err := loadState(e.App, user.Id)
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			var found bool
			state.CustomExercises, found = deleteByID(state.CustomExercises, id, func(e Exercise) string { return e.ID })
			if !found {
				return jsonError(e, http.StatusNotFound, "exercise not found")
			}
			if err := saveState(e.App, rec, state); err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			return e.JSON(http.StatusOK, map[string]any{"state": state})
		}))

		// ---- Templates ----
		r.POST("/templates", withAuth(func(e *core.RequestEvent, user *core.Record) error {
			var tpl Template
			if err := e.BindBody(&tpl); err != nil {
				return jsonError(e, http.StatusBadRequest, "invalid template")
			}
			tpl.ID = newID("tpl")
			tpl.BuiltIn = false
			if strings.TrimSpace(tpl.Name) == "" {
				return jsonError(e, http.StatusBadRequest, "template name is required")
			}
			if tpl.DaysPerWeek == 0 {
				tpl.DaysPerWeek = len(tpl.Workouts)
			}
			if tpl.Weeks == 0 {
				tpl.Weeks = 4
			}
			if tpl.Category == "" {
				tpl.Category = "Custom"
			}
			if tpl.Sex == "" {
				tpl.Sex = "All"
			}
			state, rec, err := loadState(e.App, user.Id)
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			state.Templates = append(state.Templates, tpl)
			if err := saveState(e.App, rec, state); err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			return e.JSON(http.StatusCreated, map[string]any{"template": tpl, "state": state})
		}))

		r.PUT("/templates/{id}", withAuth(func(e *core.RequestEvent, user *core.Record) error {
			id := e.Request.PathValue("id")
			var tpl Template
			if err := e.BindBody(&tpl); err != nil {
				return jsonError(e, http.StatusBadRequest, "invalid template")
			}
			state, rec, err := loadState(e.App, user.Id)
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			tpl.ID = id
			tpl.BuiltIn = false
			if !updateByID(state.Templates, id, tpl, func(t Template) string { return t.ID }) {
				return jsonError(e, http.StatusNotFound, "template not found")
			}
			if err := saveState(e.App, rec, state); err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			return e.JSON(http.StatusOK, map[string]any{"template": tpl, "state": state})
		}))

		r.DELETE("/templates/{id}", withAuth(func(e *core.RequestEvent, user *core.Record) error {
			id := e.Request.PathValue("id")
			state, rec, err := loadState(e.App, user.Id)
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			var found bool
			state.Templates, found = deleteByID(state.Templates, id, func(t Template) string { return t.ID })
			if !found {
				return jsonError(e, http.StatusNotFound, "template not found")
			}
			if err := saveState(e.App, rec, state); err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			return e.JSON(http.StatusOK, map[string]any{"state": state})
		}))

		// ---- Mesocycles ----
		r.POST("/mesocycles", withAuth(func(e *core.RequestEvent, user *core.Record) error {
			var req CreateMesocycleRequest
			if err := e.BindBody(&req); err != nil {
				return jsonError(e, http.StatusBadRequest, "invalid mesocycle request")
			}
			state, rec, err := loadState(e.App, user.Id)
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			m := CreateMesocycleFromDraft(req, state)
			state.Mesocycles = append([]Mesocycle{m}, state.Mesocycles...)
			if err := saveState(e.App, rec, state); err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			return e.JSON(http.StatusCreated, map[string]any{"mesocycle": m, "state": state})
		}))

		r.PUT("/mesocycles/{id}", withAuth(func(e *core.RequestEvent, user *core.Record) error {
			id := e.Request.PathValue("id")
			var m Mesocycle
			if err := e.BindBody(&m); err != nil {
				return jsonError(e, http.StatusBadRequest, "invalid mesocycle")
			}
			state, rec, err := loadState(e.App, user.Id)
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			m.ID = id
			HydrateTargets(&m, state.Settings)
			if !updateByID(state.Mesocycles, id, m, func(m Mesocycle) string { return m.ID }) {
				return jsonError(e, http.StatusNotFound, "mesocycle not found")
			}
			if err := saveState(e.App, rec, state); err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			return e.JSON(http.StatusOK, map[string]any{"mesocycle": m, "state": state})
		}))

		r.DELETE("/mesocycles/{id}", withAuth(func(e *core.RequestEvent, user *core.Record) error {
			id := e.Request.PathValue("id")
			state, rec, err := loadState(e.App, user.Id)
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			var found bool
			state.Mesocycles, found = deleteByID(state.Mesocycles, id, func(m Mesocycle) string { return m.ID })
			if !found {
				return jsonError(e, http.StatusNotFound, "mesocycle not found")
			}
			if err := saveState(e.App, rec, state); err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			return e.JSON(http.StatusOK, map[string]any{"state": state})
		}))

		r.POST("/mesocycles/{id}/next", withAuth(func(e *core.RequestEvent, user *core.Record) error {
			id := e.Request.PathValue("id")
			state, rec, err := loadState(e.App, user.Id)
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			var prev *Mesocycle
			for i := range state.Mesocycles {
				if state.Mesocycles[i].ID == id {
					prev = &state.Mesocycles[i]
					break
				}
			}
			if prev == nil {
				return jsonError(e, http.StatusNotFound, "mesocycle not found")
			}
			next := NextMesocycle(*prev, state.Settings)
			state.Mesocycles = append([]Mesocycle{next}, state.Mesocycles...)
			if err := saveState(e.App, rec, state); err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			return e.JSON(http.StatusCreated, map[string]any{"mesocycle": next, "state": state})
		}))

		// ---- Biofeedback / set calculator ----
		r.POST("/calculate-sets", withAuth(func(e *core.RequestEvent, user *core.Record) error {
			var body struct {
				Sets     int         `json:"sets"`
				Feedback Biofeedback `json:"feedback"`
			}
			if err := e.BindBody(&body); err != nil {
				return jsonError(e, http.StatusBadRequest, "invalid feedback")
			}
			if body.Sets < 1 {
				body.Sets = 1
			}
			newSets := CalculateSets(body.Sets, MapBiofeedback(body.Feedback))
			return e.JSON(http.StatusOK, map[string]any{"sets": newSets, "recommendedSets": newSets})
		}))

		return se.Next()
	})
}
