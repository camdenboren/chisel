# SPDX-FileCopyrightText: Camden Boren
# SPDX-License-Identifier: GPL-3.0-or-later

{ pkgs }:

let
  browser = pkgs.lib.getExe pkgs.ungoogled-chromium;

  cypressCli = pkgs.buildNpmPackage {
    pname = "chisel-cypress-runner";
    version = "1.0.0";
    src = ./cypress;

    env.CYPRESS_INSTALL_BINARY = 0;
    npmDepsHash = "sha256-EIvK0wYQH2eFfVr/2gMR6roFYuClEmSWkaR41mxVQ78=";
    dontNpmBuild = true;

    installPhase = ''
      runHook preInstall

      runner="$out/lib/node_modules/chisel-cypress-runner"
      mkdir -p "$runner/cypress"
      cp -r node_modules "$runner/"
      cp ${./cypress/package.json} "$runner/package.json"
      cp ${./cypress/package-lock.json} "$runner/package-lock.json"
      cp -r ${../../front/cypress/e2e} "$runner/cypress/e2e"
      cp -r ${../../front/cypress/fixtures} "$runner/cypress/fixtures"
      cp -r ${../../front/cypress/support} "$runner/cypress/support"
      cp ${../../front/cypress.config.ts} "$runner/cypress.config.ts"
      cp ${../../front/tsconfig.json} "$runner/tsconfig.json"
      cp ${../../front/tsconfig.app.json} "$runner/tsconfig.app.json"
      cp ${../../front/tsconfig.node.json} "$runner/tsconfig.node.json"

      runHook postInstall
    '';
  };

  cypressBinary = "${pkgs.cypress}/bin/Cypress";

  cypress = pkgs.writeShellApplication {
    name = "chisel-cypress";
    runtimeInputs = [
      pkgs.coreutils
      pkgs.nodejs
      pkgs.xvfb-run
    ];
    text = ''
      test_home=$(mktemp -d)
      trap 'rm -rf "$test_home"' EXIT

      export CI=1
      export CYPRESS_INSTALL_BINARY=0
      export CYPRESS_RUN_BINARY=${cypressBinary}
      export HOME="$test_home"

      runner=${cypressCli}/lib/node_modules/chisel-cypress-runner
      test_project="$test_home/project"
      mkdir -p "$test_project"
      cp -r "$runner/cypress" "$test_project/cypress"
      cp "$runner/cypress.config.ts" "$test_project/cypress.config.ts"
      cp "$runner"/tsconfig*.json "$test_project/"
      chmod -R u+w "$test_project"
      ln -s "$runner/node_modules" "$test_project/node_modules"

      xvfb-run --auto-servernum node \
        "$runner/node_modules/cypress/bin/cypress" \
        run \
        --browser ${pkgs.lib.escapeShellArg browser} \
        --config baseUrl=http://127.0.0.1:9090 \
        --project "$test_project"
    '';
  };
in
{
  inherit cypress browser cypressCli;
}
