# SPDX-FileCopyrightText: Camden Boren
# SPDX-License-Identifier: GPL-3.0-or-later

{
  nixosModule,
  pkgs,
}:

let
  base = import ./base.nix { inherit nixosModule; };
in
pkgs.testers.runNixOSTest {
  name = "chisel-module";

  nodes.machine = {
    imports = [ base ];
  };

  testScript = ''
    machine.start()
    machine.wait_for_unit("chisel.service")
    machine.wait_for_open_port(9090)

    machine.wait_until_succeeds(
      "${pkgs.curl}/bin/curl --fail --silent http://127.0.0.1:9090/api/app/health"
    )

    service_user = machine.succeed(
      "systemctl show chisel.service --property User --value"
    ).strip()
    assert service_user == "chisel", service_user

    data_owner_mode = machine.succeed(
      "stat -c '%U:%G:%a' /var/lib/chisel"
    ).strip()
    assert data_owner_mode == "chisel:chisel:750", data_owner_mode

    machine.succeed(
      "runuser -u chisel -- /run/current-system/sw/bin/chisel "
      "superuser upsert admin@example.com test-password-123"
    )
    db_owner = machine.succeed(
      "stat -c '%U' /var/lib/chisel/data.db"
    ).strip()
    assert db_owner == "chisel", db_owner
  '';
}
