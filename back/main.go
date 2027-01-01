// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

package main

import (
	"embed"
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/pocketbase/pocketbase"
	"github.com/pocketbase/pocketbase/apis"
	"github.com/pocketbase/pocketbase/core"
	"github.com/pocketbase/pocketbase/tools/hook"
	"github.com/pocketbase/pocketbase/tools/osutils"
)

//go:embed all:web/dist
var embeddedFront embed.FS

const contentSecurityPolicy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; frame-src https://www.youtube-nocookie.com https://www.youtube.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"

func configureLogging() {
	level := slog.LevelInfo
	switch strings.ToLower(strings.TrimSpace(os.Getenv("CHISEL_LOG_LEVEL"))) {
	case "debug":
		level = slog.LevelDebug
	case "warn", "warning":
		level = slog.LevelWarn
	case "error":
		level = slog.LevelError
	}
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: level})))
}

func shouldLogRequest(e *core.RequestEvent, status int) bool {
	if status >= http.StatusBadRequest {
		return true
	}
	if e.Request.URL.Path == "/api/app/health" {
		return false
	}
	return strings.HasPrefix(e.Request.URL.Path, "/api/")
}

// logRequests writes concise app/API audit logs to stderr (journald under
// systemd). It intentionally omits headers, query strings, bodies, tokens and
// passwords; only method, path, status, timing, client IP and auth identity are
// recorded.
func logRequests(e *core.RequestEvent) error {
	start := time.Now()
	err := e.Next()

	status := e.Status()
	if status == 0 {
		if err != nil {
			status = http.StatusInternalServerError
		} else {
			status = http.StatusOK
		}
	}

	if shouldLogRequest(e, status) {
		attrs := []any{
			"method", e.Request.Method,
			"path", e.Request.URL.Path,
			"status", status,
			"durationMs", time.Since(start).Milliseconds(),
			"ip", e.RealIP(),
		}
		if e.Auth != nil {
			attrs = append(attrs,
				"authCollection", e.Auth.Collection().Name,
				"authId", e.Auth.Id,
			)
		}
		if err != nil && status >= http.StatusInternalServerError {
			attrs = append(attrs, "error", err.Error())
		}
		switch {
		case status >= http.StatusInternalServerError:
			slog.Error("request", attrs...)
		case status >= http.StatusBadRequest:
			slog.Warn("request", attrs...)
		default:
			slog.Info("request", attrs...)
		}
	}

	return err
}

func setSecurityHeaders(e *core.RequestEvent) error {
	h := e.Response.Header()
	h.Set("Content-Security-Policy", contentSecurityPolicy)
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
	h.Set("X-Frame-Options", "DENY")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Cross-Origin-Opener-Policy", "same-origin")
	h.Set("Cross-Origin-Resource-Policy", "same-origin")
	if e.Request.TLS != nil {
		h.Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
	}
	return e.Next()
}

func staticCacheHeaders(dist fs.FS) func(e *core.RequestEvent) error {
	return func(e *core.RequestEvent) error {
		path := e.Request.URL.Path
		h := e.Response.Header()
		switch {
		case strings.HasPrefix(path, "/assets/"):
			if _, err := fs.Stat(dist, strings.TrimPrefix(path, "/")); err == nil {
				h.Set("Cache-Control", "public, max-age=31536000, immutable")
			} else {
				h.Set("Cache-Control", "no-cache")
			}
		case path == "/sw.js" || path == "/" || path == "/index.html" || !strings.Contains(path, "."):
			h.Set("Cache-Control", "no-cache")
		default:
			h.Set("Cache-Control", "public, max-age=86400")
		}
		return e.Next()
	}
}

// By default chisel is same-origin only. Operators that need a separate
// frontend origin can pass the standard PocketBase --origins flag.
func configureDefaultOrigins() {
	hasServe, hasOrigins := false, false
	for _, arg := range os.Args[1:] {
		if arg == "serve" {
			hasServe = true
		}
		if arg == "--origins" || strings.HasPrefix(arg, "--origins=") {
			hasOrigins = true
		}
	}
	if hasServe && !hasOrigins {
		os.Args = append(os.Args, "--origins", "chisel.invalid")
	}
}

// defaultDataDir avoids PocketBase's default of placing pb_data next to the
// executable, which is a read-only Nix store path for packaged installs.
func defaultDataDir() string {
	if dir := strings.TrimSpace(os.Getenv("CHISEL_DATA_DIR")); dir != "" {
		return dir
	}
	if wd, err := os.Getwd(); err == nil {
		return filepath.Join(wd, "pb_data")
	}
	return "pb_data"
}

// configureTrustedProxy lets reverse-proxy deployments restore real client IPs
// for the app auth limiter and PocketBase's superuser admin rate limits/audit
// logs. It is opt-in because trusting headers without a proxy is spoofable.
func configureTrustedProxy(app core.App) error {
	raw := strings.TrimSpace(os.Getenv("CHISEL_TRUSTED_PROXY_HEADERS"))
	if raw == "" {
		return nil
	}

	headers := make([]string, 0)
	for _, header := range strings.Split(raw, ",") {
		header = strings.TrimSpace(header)
		if header != "" {
			headers = append(headers, header)
		}
	}
	if len(headers) == 0 {
		return nil
	}

	settings := app.Settings()
	if slices.Equal(settings.TrustedProxy.Headers, headers) && !settings.TrustedProxy.UseLeftmostIP {
		return nil
	}
	settings.TrustedProxy.Headers = headers
	settings.TrustedProxy.UseLeftmostIP = false
	return app.Save(settings)
}

// configurePublicInstallerURL overrides the origin of PocketBase's first-run
// superuser installer link (printed after a successful TCP bind when no
// superuser exists yet). By default PocketBase derives it from the listen
// address, which is loopback in most deployments; behind a reverse proxy the
// operator should set CHISEL_PUBLIC_URL (e.g. https://chisel.example.com) so
// the printed link is actually reachable from a browser.
func configurePublicInstallerURL(app *pocketbase.PocketBase) {
	publicURL := strings.TrimRight(strings.TrimSpace(os.Getenv("CHISEL_PUBLIC_URL")), "/")
	if publicURL == "" {
		return
	}
	app.OnServe().Bind(&hook.Handler[*core.ServeEvent]{
		Func: func(se *core.ServeEvent) error {
			se.InstallerFunc = func(app core.App, systemSuperuser *core.Record, _ string) error {
				token, err := systemSuperuser.NewStaticAuthToken(30 * time.Minute)
				if err != nil {
					return err
				}
				url := publicURL + "/_/#/pbinstall/" + token
				slog.Info("launch the URL below in the browser to create your first superuser account", "url", url)
				return nil
			}
			return se.Next()
		},
	})
}

func main() {
	configureLogging()

	app := pocketbase.NewWithConfig(pocketbase.Config{
		DefaultDev:     osutils.IsProbablyGoRun(),
		DefaultDataDir: defaultDataDir(),
	})

	app.OnBootstrap().BindFunc(func(e *core.BootstrapEvent) error {
		if err := e.Next(); err != nil {
			return err
		}
		if err := ensureCollections(e.App); err != nil {
			return err
		}
		return configureTrustedProxy(e.App)
	})

	registerAuthRoutes(app)

	// Serve the embedded shadcn/React SPA after all API routes.
	app.OnServe().Bind(&hook.Handler[*core.ServeEvent]{
		Func: func(se *core.ServeEvent) error {
			se.Router.BindFunc(logRequests)
			se.Router.BindFunc(setSecurityHeaders)
			dist, err := fs.Sub(embeddedFront, "web/dist")
			if err != nil {
				return err
			}
			if !se.Router.HasRoute(http.MethodGet, "/{path...}") {
				staticRoute := se.Router.GET("/{path...}", apis.Static(dist, true))
				staticRoute.Bind(apis.GzipWithConfig(apis.GzipConfig{Level: 5, MinLength: 1024}))
				staticRoute.BindFunc(staticCacheHeaders(dist))
			}
			return se.Next()
		},
		Priority: 999,
	})

	if len(os.Args) == 1 {
		os.Args = append(os.Args, "serve", "--http=0.0.0.0:8090")
	}
	configureDefaultOrigins()
	configurePublicInstallerURL(app)
	slog.Info("starting chisel", "dataDir", app.DataDir())
	if err := app.Start(); err != nil {
		slog.Error("chisel exited", "error", err)
		os.Exit(1)
	}
}
