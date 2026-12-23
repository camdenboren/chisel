# SPDX-FileCopyrightText: Camden Boren
# SPDX-License-Identifier: GPL-3.0-or-later

{
  description = "chisel Development Environment, Package and NixOS Module";

  nixConfig.bash-prompt = ''\n\[\033[1;31m\][devShell:\w]\$\[\033[0m\] '';

  inputs = {
    nixpkgs = {
      url = "github:nixos/nixpkgs/nixos-unstable";
    };
  };

  outputs =
    { self, nixpkgs, ... }:
    let
      supportedSystems = [
        "x86_64-linux"
        "aarch64-linux"
      ];
      forEachSupportedSystem =
        function:
        nixpkgs.lib.genAttrs supportedSystems (
          system:
          function rec {
            pkgs = nixpkgs.legacyPackages.${system}.extend (import ./nix/overlay.nix);
            deps = (import ./nix/deps.nix { inherit pkgs; });
          }
        );
    in
    {
      devShells = forEachSupportedSystem (import ./nix/shell.nix);
      packages = forEachSupportedSystem (import ./nix/package.nix);
      nixosModules = rec {
        default = chisel;
        chisel = import ./nix/module.nix { inherit self; };
      };
      checks = forEachSupportedSystem (
        { pkgs, ... }:
        let
          nixosModule = self.nixosModules.default;
        in
        {
          nixosModule = import ./nix/tests/module.nix {
            inherit pkgs nixosModule;
          };
          nixosNginx = import ./nix/tests/nginx.nix {
            inherit pkgs nixosModule;
          };
          nixosCypress = import ./nix/tests/cypress.nix {
            inherit pkgs nixosModule;
          };
        }
      );
    };
}
