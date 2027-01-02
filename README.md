<h1 align="center">
    <img src="./front/public/logo.svg" width="100" alt="Logo"><br/>
    chisel
</h1>

<div align="center">
    <p>
        <strong>Selfhosted web app for biofeedback-driven hypertrophy training.</strong><br/>
        Single-binary PocketBase + Go backend with an embedded shadcn/React frontend.
    </p>

![Dynamic Badge](https://img.shields.io/github/actions/workflow/status/camdenboren/chisel/build.yaml?branch=main&style=for-the-badge)
![Dynamic Badge](https://img.shields.io/github/actions/workflow/status/camdenboren/chisel/test.yaml?branch=main&style=for-the-badge&label=Tests)
![Static Badge](https://img.shields.io/badge/Powered_by_Nix-grey?logo=nixOS&logoColor=white&logoSize=auto&style=for-the-badge)

</div>

> [!NOTE]
> `chisel` is built for **hypertrophy**. Powerlifting meet prep / 1RM peaking and nutrition tracking are out of scope.

## Features

- **Workout logging** with automatic targets, exercise menus, notes, progression previews, and summaries.
- **Biofeedback** (joint pain, soreness, pump, effort) drives set recommendations.
- **Automatic intensity and weekly targets** from starting reps: heavy `<10`, moderate `10–19`, light `20+`; later sets drop 1/2/3 reps respectively.
- **Configurable progression**: per-goal intra-mesocycle weight ramps and inter-mesocycle jumps, per-exercise increments, intensity techniques, maintenance muscles, and a per-exercise option to freeze reps so the load ramps linearly by the configurable `Linear (%)` setting instead (default `12.5%`).
- **Mesocycles** of 1–12 weeks (default 5) with snapshotted compound/isolation RIR ranges, maintenance muscles, and rep-progression cutoffs, optional per-mesocycle RIR overrides, and per-set rep autoregulation. The final week is a deload (week 1 sets, half week 1 reps, optional weight cut).
- **Offline PWA** with local caching and sync, plus per-user isolation for exercises, templates, mesocycles, and settings.

## Quick start

Requirements: Go 1.27+, Node 24+, and optionally Nix.

```bash
# Terminal 1 — backend on :8090
cd back && go run . serve --http=127.0.0.1:8090 --dir=./pb_data

# Terminal 2 — Vite dev server
cd front && npm install && npm run dev
```

Production binary:

```bash
cd front && npm run build
cd ../back && rm -rf web/dist && cp -r ../front/dist web/dist
go build -o ../dist/chisel .
cd .. && ./dist/chisel serve --http=127.0.0.1:8090 --dir=./pb_data
```

With Nix:

```bash
nix develop
launch          # backend + Vite dev servers
build           # tests, lint, frontend, binary, Cypress e2e, Nix build
e2e             # headless Chromium e2e
format          # Go, Nix, TS/TSX, JSON, CSS, Markdown, YAML
update-hashes   # refresh Nix hashes after lockfile updates
```

The scripts also work directly via `./script/{launch,build,e2e,format}` and `node script/update-hashes.ts`.

### Binary cache

CI pushes to the [`camdenboren` Cachix cache](https://camdenboren.cachix.org) using the `CACHIX_AUTH_TOKEN` secret. To use it locally:

```nix
nix.settings.substituters = [ "https://camdenboren.cachix.org" ];
nix.settings.trusted-public-keys = [ "camdenboren.cachix.org-1:gjOBUYw06+i6CJIjfmVJ+ASrVLoEoOOn/2d6XcQkiFA=" ];
```

For plain `nix.conf`, use the same values as `substituters` and `trusted-public-keys`.

Implementation notes: [front/README.md](./front/README.md) and [back/README.md](./back/README.md).

## Tests & CI

- Go unit tests: `cd back && go test ./...`
- Frontend unit/contract tests: `cd front && npm run test:unit`
- Frontend lint/format: `cd front && npm run lint` / `npm run format`
- Cypress e2e: `./script/e2e`
- NixOS tests: `nix build .#checks.x86_64-linux.{nixosModule,nixosNginx,nixosCypress}`

GitHub Actions uses `build.yaml` for app/package/Docker builds, unit tests, and the Nix devShell check, and `test.yaml` for vanilla Cypress and NixOS module/Cypress VM tests. Cachix caches Nix builds; Docker builds and smoke-tests the image. Dependabot runs quarterly per toolchain (flake inputs, TypeScript/npm, Go modules, GitHub Actions, Docker); `dependabot-hashes.yaml` refreshes Nix hashes when lockfiles change.

## Self-hosting

### Bare metal

Build the binary, then run it as a dedicated user:

```bash
sudo useradd --system --home /var/lib/chisel --shell /usr/sbin/nologin chisel
sudo install -d -o chisel -g chisel -m 0750 /var/lib/chisel
sudo install -m 0755 dist/chisel /usr/local/bin/chisel

sudo systemd-run --unit=chisel --uid=chisel --gid=chisel \
  --working-directory=/var/lib/chisel \
  /usr/local/bin/chisel serve --http=127.0.0.1:8090 --dir=/var/lib/chisel
```

Example systemd unit:

```ini
[Unit]
Description=chisel
After=network.target

[Service]
User=chisel
Group=chisel
ExecStart=/usr/local/bin/chisel serve --http=127.0.0.1:8090 --dir=/var/lib/chisel
WorkingDirectory=/var/lib/chisel
Restart=on-failure
NoNewPrivileges=true
PrivateDevices=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=strict
ReadWritePaths=/var/lib/chisel

[Install]
WantedBy=multi-user.target
```

Security defaults: same-origin CORS (pass `--origins` for a separate frontend origin), `no-store` API responses, CSP/security headers, bearer-only auth, and per-IP auth rate limiting.

Chisel writes startup, auth, and API request logs to stderr (captured by journald under systemd). Set `CHISEL_LOG_LEVEL=debug`, `warn`, or `error` to adjust verbosity. Headers, query strings, request bodies, tokens, and passwords are not logged.

On a fresh install, chisel prints a link to create the first PocketBase superuser on each startup until one exists. By default the link is derived from the listen address; set `CHISEL_PUBLIC_URL` (e.g. `https://chisel.example.com`) to make it point at the public URL instead — the NixOS module sets this automatically when `nginx.enable` is set, using `https` when the vhost enables ACME or `forceSSL`.

All state lives in `--dir`. Create a PocketBase admin for `/_/` with:

```bash
sudo -u chisel /usr/local/bin/chisel superuser upsert \
  admin@example.com 'a-strong-password' --dir=/var/lib/chisel
```

### Docker

```bash
docker compose -f docker/docker-compose.yaml up -d --build
# or
docker build -f docker/Dockerfile -t chisel .
docker run -d --name chisel -p 8090:8090 -v chisel-data:/data chisel
```

The container listens on `8090` and stores state in `/data`.

### NixOS

```nix
# in your `flake.nix`
inputs.chisel.url = "github:camdenboren/chisel";
inputs.chisel.inputs.nixpkgs.follows = "nixpkgs";

# somewhere in your configuration
imports = [ inputs.chisel.nixosModules.default ];
services.chisel = {
  enable = true;
  host = "127.0.0.1";
  port = 8090;

  domain = "chisel.home.local";
  nginx = {
    enable = true;
    virtualHost = {
      forceSSL = true;
      enableACME = true;
    };
  };
};
```

The module runs as the `chisel` user and stores data in `/var/lib/chisel`. With `nginx.enable`, it also sets `CHISEL_PUBLIC_URL` to the vhost (https when the vhost enables ACME or `forceSSL`) so the first-run superuser setup link points at the vhost rather than the loopback listen address. It also
puts a `chisel` CLI wrapper on `PATH` that defaults `--dir` to `/var/lib/chisel`,
so you can create a PocketBase admin for `/_/` with:

```bash
sudo -u chisel chisel superuser upsert admin@example.com 'a-strong-password'
```

With `nginx.enable`, the generated virtual host proxies all paths to the backend,
covering both the standard app login (`/` and `/api/app/auth/*`) and the
PocketBase superuser dashboard (`/_/` and `/api/collections/_superusers/*`). The
service also trusts nginx's `X-Real-IP`/`X-Forwarded-For` headers so both login
flows rate-limit and log by real client IP. The vhost keeps `host` bound to
loopback by default so clients cannot bypass nginx and spoof those headers.

## Backup & restore

State is PocketBase SQLite data in the data directory. Use the dashboard's **Backups** feature, or stop the service and copy the directory.

```bash
# Bare metal / NixOS backup
sudo systemctl stop chisel
sudo tar -C /var/lib -czf "chisel-$(date +%F).tar.gz" chisel
sudo systemctl start chisel

# Restore
sudo systemctl stop chisel
sudo rm -rf /var/lib/chisel
sudo tar -C /var/lib -xzf chisel-YYYY-MM-DD.tar.gz
sudo chown -R chisel:chisel /var/lib/chisel && sudo chmod 0750 /var/lib/chisel
sudo systemctl start chisel
```

```bash
# Docker backup
docker compose -f docker/docker-compose.yaml stop chisel
docker run --rm -v chisel-data:/data -v "$PWD":/backup alpine \
  tar -czf /backup/chisel-$(date +%F).tar.gz -C /data .
docker compose -f docker/docker-compose.yaml start chisel

# Docker restore
docker compose -f docker/docker-compose.yaml stop chisel
docker run --rm -v chisel-data:/data -v "$PWD":/backup alpine \
  sh -c 'rm -rf /data/* && tar -xzf /backup/chisel-YYYY-MM-DD.tar.gz -C /data'
docker compose -f docker/docker-compose.yaml start chisel
```

Backups are portable across bare metal, Docker, and NixOS when the data directory is restored intact.

## Disclaimers

**I am not a doctor.** Biofeedback can help guide normal aches and pains, but consult a medical professional before making notable lifestyle changes or when dealing with injuries or health issues.

**This project's codebase is largely AI-generated.** However, the set and weight progression algorithms are human-adapted from RPStrength's training recommendations and tuned over several years of personal hypertrophy training. Additionally, the architecture heavily borrows from my previous (human-developed) OSS projects and leverages established tooling (PocketBase, shadcn/ui + Radix).

_With this in mind, I plan on leveraging this app w/ my own workouts for the foreseeable future, so it's unlikely that it will become another piece of abandoned slopware anytime soon :)_

## License

GPL-3.0-or-later. See [COPYING](./COPYING).
