# SPDX-FileCopyrightText: Camden Boren
# SPDX-License-Identifier: GPL-3.0-or-later

{ pkgs, ... }:

let
  pname = "chisel";
  version = "0.1.0";

  front = pkgs.buildNpmPackage {
    pname = "${pname}-front";
    inherit version;
    src = ../front;

    env.CYPRESS_INSTALL_BINARY = "0";
    npmDepsHash = "sha256-y0gXBMBckTJGnhhMoJCu6cahzPm20X6IDWRpEOewv7E=";
    installPhase = ''
      runHook preInstall
      mkdir -p $out/lib/${pname}
      cp -r dist $out/lib/${pname}/dist
      runHook postInstall
    '';
  };
in
{
  inherit front;
  default = pkgs.buildGoModule {
    pname = pname;
    inherit version;
    src = ../back;

    vendorHash = "sha256-q+07qfYmCKJXL1ppg9cVdjUy+A6Y8Xy1dR/HEOAqBnA=";
    preBuild = ''
      rm -rf web/dist
      mkdir -p web
      cp -r ${front}/lib/${pname}/dist web/dist
    '';
    ldflags = [
      "-s"
      "-w"
    ];
  };
}
