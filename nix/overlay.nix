# SPDX-FileCopyrightText: Camden Boren
# SPDX-License-Identifier: GPL-3.0-or-later

final: prev:
let
  writePatchedScript =
    name:
    (prev.writeScriptBin name (builtins.readFile ../script/${name})).overrideAttrs (old: {
      buildCommand = "${old.buildCommand}\n patchShebangs $out";
    });
  availableBinaries = {
    x86_64-linux = {
      platform = "linux-x64";
      hash = "sha256-zELSx/th2R4Zs8FYndGWk2a+gDxiP/yeDF1B4AbhdKI=";
    };
    aarch64-linux = {
      platform = "linux-arm64";
      hash = "sha256-ssm4WVzDMTo5cWDJaPoEddUmpHK1oh1453El5xexzrQ=";
    };
  };
  inherit (prev.stdenv.hostPlatform) system;
  binary =
    availableBinaries.${system} or (throw "cypress: No binaries available for system ${system}");
  inherit (binary) platform hash;
in
{
  build = writePatchedScript "build";
  e2e = writePatchedScript "e2e";
  format = writePatchedScript "format";
  launch = writePatchedScript "launch";
  update-hashes = prev.writeScriptBin "update-hashes" ''
    #!${prev.runtimeShell}
    exec ${prev.nodejs}/bin/node ${../script/update-hashes.ts} "$@"
  '';

  cypress = prev.cypress.overrideAttrs (o: rec {
    version = "16.3.0";
    meta = o.meta // {
      knownVulnerabilities = [ ];
    };
    src = prev.fetchzip {
      url = "https://cdn.cypress.io/desktop/${version}/${platform}/cypress.zip";
      inherit hash;
      stripRoot = true;
    };
  });
}
