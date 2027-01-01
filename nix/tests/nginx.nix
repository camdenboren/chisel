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
  name = "chisel-nginx";

  nodes.machine =
    { lib, ... }:
    {
      imports = [ base ];

      services.chisel = {
        host = lib.mkForce "127.0.0.1";
        domain = "localhost";
        nginx.enable = true;
      };
    };

  testScript = ''
    machine.start()
    machine.wait_for_unit("chisel.service")
    machine.wait_for_unit("nginx.service")
    machine.wait_for_open_port(80)

    machine.wait_until_succeeds(
      "${pkgs.curl}/bin/curl --fail --silent http://localhost/api/app/health"
    )

    # On a fresh install (no superuser yet) the first-run installer link
    # should point at the configured public vhost (plain HTTP here, since the
    # vhost has no ACME/forceSSL), not the listen address. The link is
    # printed from a goroutine after the listener binds, so retry.
    machine.wait_until_succeeds(
      "journalctl -u chisel.service -o cat | grep -q pbinstall"
    )
    installer = machine.succeed(
      "journalctl -u chisel.service -o cat | grep pbinstall"
    )
    assert "http://localhost/_/#/pbinstall/" in installer, installer

    # Standard app registration and login through nginx.
    machine.succeed(
      "${pkgs.curl}/bin/curl --fail --silent --show-error "
      "-X POST http://localhost/api/app/auth/register "
      "-H 'Content-Type: application/json' "
      "--data '{\"email\":\"user@example.com\",\"password\":\"password123\",\"name\":\"User\"}'"
    )
    machine.succeed(
      "${pkgs.curl}/bin/curl --fail --silent --show-error "
      "-X POST http://localhost/api/app/auth/login "
      "-H 'Content-Type: application/json' "
      "--data '{\"email\":\"user@example.com\",\"password\":\"password123\"}'"
    )

    # PocketBase superuser admin login and dashboard through nginx.
    machine.succeed(
      "runuser -u chisel -- /run/current-system/sw/bin/chisel "
      "superuser upsert admin@example.com test-password-123"
    )
    admin_login = machine.succeed(
      "${pkgs.curl}/bin/curl --fail --silent --show-error "
      "-X POST http://localhost/api/collections/_superusers/auth-with-password "
      "-H 'Content-Type: application/json' "
      "--data '{\"identity\":\"admin@example.com\",\"password\":\"test-password-123\"}'"
    )
    assert '"token"' in admin_login, admin_login
    machine.succeed(
      "${pkgs.curl}/bin/curl --fail --silent --show-error http://localhost/_/ >/dev/null"
    )
  '';
}
