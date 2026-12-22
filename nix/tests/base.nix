# SPDX-FileCopyrightText: Camden Boren
# SPDX-License-Identifier: GPL-3.0-or-later

{ nixosModule }:

{
  imports = [ nixosModule ];

  virtualisation = {
    cores = 2;
    diskSize = 4096;
    memorySize = 4096;
  };

  services.chisel = {
    enable = true;
    host = "0.0.0.0";
    port = 9090;
  };
}
