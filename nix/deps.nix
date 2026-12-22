# SPDX-FileCopyrightText: Camden Boren
# SPDX-License-Identifier: GPL-3.0-or-later

{ pkgs }:

{
  build = with pkgs; [
    go
  ];

  dev = with pkgs; [
    go
    gopls
    nodejs
    cypress
    ungoogled-chromium
    xvfb-run
    nixfmt
    shfmt
    podman
    podman-compose

    # scripts
    build
    e2e
    format
    launch
    update-hashes
  ];
}
