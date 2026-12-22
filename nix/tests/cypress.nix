# SPDX-FileCopyrightText: Camden Boren
# SPDX-License-Identifier: GPL-3.0-or-later

{
  nixosModule,
  pkgs,
}:

let
  base = import ./base.nix { inherit nixosModule; };
  support = import ./support.nix { inherit pkgs; };
in
pkgs.testers.runNixOSTest {
  name = "chisel-cypress";

  nodes.machine = {
    imports = [ base ];

    users.users.cypress = {
      isNormalUser = true;
      group = "users";
    };
  };

  testScript = ''
    machine.start()
    machine.wait_for_unit("chisel.service")
    machine.wait_for_open_port(9090)

    machine.wait_until_succeeds(
      "${pkgs.curl}/bin/curl --fail --silent http://127.0.0.1:9090/api/app/health"
    )

    machine.succeed(
      "runuser -u cypress -- ${support.cypress}/bin/chisel-cypress"
    )
  '';
}
