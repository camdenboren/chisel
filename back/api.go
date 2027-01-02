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

func clampRIRRange(r RIRRange) RIRRange {
	r.Start = clamp(r.Start, -1, 4)
	r.End = clamp(r.End, -1, 4)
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

func normalizeAddRepMaxJumpPercents(current, defaults map[string]float64) map[string]float64 {
	out := make(map[string]float64, len(defaults))
	for k, v := range defaults {
		out[k] = v
	}
	for k, v := range current {
		if v <= 0 || v > 100 {
			continue
		}
		out[k] = v
	}
	return out
}

func normalizeState(s *State) {
	s.SchemaVersion = currentSchemaVersion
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
	s.Settings.LinearRampPercent = normalizeLinearRampPercent(s.Settings.LinearRampPercent)
	if s.Settings.MaintenanceMuscles == nil {
		s.Settings.MaintenanceMuscles = []string{}
	}
	if s.Settings.MesocycleWeeks < 1 || s.Settings.MesocycleWeeks > 12 {
		s.Settings.MesocycleWeeks = 5
	}
	s.Settings.DeloadWeightCut = normalizeDeloadWeightCut(s.Settings.DeloadWeightCut)
	s.Settings.AddRepMaxJumpPercents = normalizeAddRepMaxJumpPercents(s.Settings.AddRepMaxJumpPercents, def.AddRepMaxJumpPercents)
	s.Settings.CompoundRIR = clampRIRRange(s.Settings.CompoundRIR)
	s.Settings.IsolationRIR = clampRIRRange(s.Settings.IsolationRIR)
	for i := range s.Mesocycles {
		s.Mesocycles[i].CompoundRIR = clampRIRRange(s.Mesocycles[i].CompoundRIR)
		s.Mesocycles[i].IsolationRIR = clampRIRRange(s.Mesocycles[i].IsolationRIR)
		if s.Mesocycles[i].LinearRampPercent <= 0 {
			// Legacy mesocycles without a snapshot follow the global setting
			// until they are recreated.
			s.Mesocycles[i].LinearRampPercent = s.Settings.LinearRampPercent
		}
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
			state := DefaultState()
			normalizeState(&state)
			return state, rec, nil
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

func normalizeTemplate(t *Template) error {
	t.Name = strings.TrimSpace(t.Name)
	if t.Name == "" {
		return errors.New("template name is required")
	}
	if len(t.Workouts) > 0 {
		// Derive from workouts so multiple workouts on the same day count once.
		t.DaysPerWeek = countTrainingDays(t.Workouts, func(d TemplateDay) string { return d.Name })
	}
	if t.Weeks == 0 {
		t.Weeks = 4
	}
	if t.Category == "" {
		t.Category = "Custom"
	}
	if t.Sex == "" {
		t.Sex = "All"
	}
	t.BuiltIn = false
	return nil
}

// normalizeStateContent applies the same validation/defaults to custom exercises
// and templates regardless of whether they arrive through a full state sync.
func normalizeStateContent(s *State) error {
	for i := range s.CustomExercises {
		ex := s.CustomExercises[i]
		ex.Custom = true
		if err := normalizeExercise(&ex); err != nil {
			return fmt.Errorf("custom exercise %q: %w", ex.ID, err)
		}
		s.CustomExercises[i] = ex
	}
	for i := range s.Templates {
		tpl := s.Templates[i]
		if err := normalizeTemplate(&tpl); err != nil {
			return fmt.Errorf("template %q: %w", tpl.ID, err)
		}
		s.Templates[i] = tpl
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
			if state.SchemaVersion > currentSchemaVersion {
				return jsonError(e, http.StatusBadRequest, "unsupported state schema version")
			}
			if err := normalizeStateContent(&state); err != nil {
				return jsonError(e, http.StatusBadRequest, err.Error())
			}
			stored, rec, err := loadState(e.App, user.Id)
			if err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			if state.Revision != stored.Revision {
				return e.JSON(http.StatusConflict, map[string]any{
					"error": "state has changed on another device",
					"state": stored,
				})
			}
			normalizeState(&state)
			state.SchemaVersion = currentSchemaVersion
			state.Revision = stored.Revision + 1
			if err := saveState(e.App, rec, state); err != nil {
				return jsonError(e, http.StatusInternalServerError, err.Error())
			}
			return e.JSON(http.StatusOK, map[string]any{"state": state})
		}))

		return se.Next()
	})
}
