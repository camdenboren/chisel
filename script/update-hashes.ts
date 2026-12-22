#!/usr/bin/env node
// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

function findRoot(): string {
  let dir = process.cwd();
  while (dir !== dirname(dir) && !existsSync(join(dir, "flake.nix"))) {
    dir = dirname(dir);
  }
  return dir;
}

const root = findRoot();

function nixBuild(attr: string) {
  return spawnSync("nix", ["build", `path:${root}#${attr}`, "--no-link"], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, NIX_CONFIG: "warn-dirty = false" },
  });
}

function updateHashes(attr: string) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = nixBuild(attr);
    if (res.status === 0) return;
    const output = `${res.stdout ?? ""}\n${res.stderr ?? ""}`;
    const regex =
      /hash mismatch in fixed-output derivation '[^']*?\/([^/'"]+?)\.drv':[\s\S]*?got:\s+(sha256-[A-Za-z0-9+/=]+)/g;
    let didUpdate = false;
    for (const match of output.matchAll(regex)) {
      const drv = match[1] ?? "";
      const hash = match[2];
      if (!hash) continue;
      if (drv.includes("go-modules")) {
        const file = join(root, "nix/package.nix");
        const next = readFileSync(file, "utf8").replace(
          /vendorHash = "sha256-[^"]+"/,
          `vendorHash = "${hash}"`,
        );
        writeFileSync(file, next);
        console.log(`updated vendorHash -> ${hash}`);
        didUpdate = true;
      } else if (drv.includes("front") && drv.includes("npm-deps")) {
        const file = join(root, "nix/package.nix");
        const next = readFileSync(file, "utf8").replace(
          /npmDepsHash = "sha256-[^"]+"/,
          `npmDepsHash = "${hash}"`,
        );
        writeFileSync(file, next);
        console.log(`updated frontend npmDepsHash -> ${hash}`);
        didUpdate = true;
      } else if (drv.includes("cypress-runner")) {
        const file = join(root, "nix/tests/support.nix");
        const next = readFileSync(file, "utf8").replace(
          /npmDepsHash = "sha256-[^"]+"/,
          `npmDepsHash = "${hash}"`,
        );
        writeFileSync(file, next);
        console.log(`updated cypress runner npmDepsHash -> ${hash}`);
        didUpdate = true;
      }
    }
    if (!didUpdate && output.includes("npmDepsHash is out of date")) {
      const fake = "sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
      const file = output.includes("cypress-runner")
        ? join(root, "nix/tests/support.nix")
        : join(root, "nix/package.nix");
      const current = readFileSync(file, "utf8");
      const next = current.replace(
        /npmDepsHash = "sha256-[^"]+"/g,
        `npmDepsHash = "${fake}"`,
      );
      if (next !== current) writeFileSync(file, next);
      console.log(
        `reset npmDepsHash in ${file} to placeholder; retrying to read new hash`,
      );
      didUpdate = true;
    }
    if (!didUpdate) {
      console.error(output);
      throw new Error(`nix build failed for ${attr}`);
    }
  }
  throw new Error(`could not converge hashes for ${attr}`);
}

updateHashes("default");
updateHashes("checks.x86_64-linux.nixosModule");
console.log("nix hashes up to date");
