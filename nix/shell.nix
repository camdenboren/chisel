# SPDX-FileCopyrightText: Camden Boren
# SPDX-License-Identifier: GPL-3.0-or-later

{ pkgs, deps }:

{
  default = pkgs.mkShell {
    packages = deps.dev;
    buildInputs = deps.build;

    shellHook = ''
      export CYPRESS_RUN_BINARY=${pkgs.cypress}/bin/Cypress
      export CHISEL_CYPRESS_BROWSER="${pkgs.lib.getExe pkgs.ungoogled-chromium}"
      export CYPRESS_INSTALL_BINARY=0
      export GOTOOLCHAIN=local
      alias docker=podman
      echo -e "\nchisel DevShell via Nix Flake\n"
      echo "Launch:   launch"
      echo "Backend:  cd back && go run . serve --http=127.0.0.1:8090 --dir=./pb_data"
      echo "Frontend: cd front && npm run dev"
      echo "Unit:     cd back && go test ./..."
      echo "E2E:      e2e"
      echo "Build:    build"
      echo "Format:   format"
      echo "Hashes:   update-hashes"
    '';
  };
}
