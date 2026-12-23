# SPDX-FileCopyrightText: Camden Boren
# SPDX-License-Identifier: GPL-3.0-or-later

{ self }:
{
  config,
  lib,
  pkgs,
  ...
}:

let
  defaultUser = "chisel";
  defaultGroup = "chisel";
  dataDir = "/var/lib/chisel";
  cfg = config.services.chisel;
  cli = pkgs.writeShellScriptBin "chisel" ''
    exec ${lib.escapeShellArg "${cfg.package}/bin/chisel"} --dir=${lib.escapeShellArg dataDir} "$@"
  '';
in
{
  options.services.chisel = {
    enable = lib.mkEnableOption "chisel (PocketBase + Go single binary)";

    package = lib.mkOption {
      type = lib.types.package;
      default = self.packages.${pkgs.stdenv.hostPlatform.system}.default;
      defaultText = lib.literalExpression "inputs.chisel.packages.\${pkgs.stdenv.hostPlatform.system}.default";
      description = "The chisel package to run.";
    };

    user = lib.mkOption {
      type = lib.types.nonEmptyStr;
      default = defaultUser;
      description = "User account under which chisel runs.";
    };

    group = lib.mkOption {
      type = lib.types.nonEmptyStr;
      default = defaultGroup;
      description = "Group under which chisel runs.";
    };

    host = lib.mkOption {
      type = lib.types.nonEmptyStr;
      default = "127.0.0.1";
      description = "Listening host for chisel.";
    };

    port = lib.mkOption {
      type = lib.types.port;
      default = 8090;
      description = "Listening port for chisel.";
    };

    openFirewall = lib.mkOption {
      type = lib.types.bool;
      default = false;
      description = "Open the configured port in the firewall.";
    };
  };

  config = lib.mkIf cfg.enable {
    users = {
      users = lib.mkIf (cfg.user == defaultUser) {
        ${defaultUser} = {
          description = "chisel service user";
          inherit (cfg) group;
          home = dataDir;
          isSystemUser = true;
        };
      };
      groups = lib.mkIf (cfg.group == defaultGroup) {
        ${defaultGroup} = { };
      };
    };

    networking.firewall.allowedTCPPorts = lib.mkIf cfg.openFirewall [ cfg.port ];

    environment.systemPackages = [ cli ];

    systemd.tmpfiles.rules = [
      "d ${dataDir} 0750 ${cfg.user} ${cfg.group} -"
    ];

    systemd.services.chisel = {
      description = "chisel web service";
      wantedBy = [ "multi-user.target" ];
      after = [ "network.target" ];

      serviceConfig = {
        ExecStart = "${cfg.package}/bin/chisel serve --http=${cfg.host}:${toString cfg.port} --dir=${dataDir}";
        User = cfg.user;
        Group = cfg.group;
        AmbientCapabilities = [ ];
        CapabilityBoundingSet = [ "" ];
        DevicePolicy = "closed";
        KeyringMode = "private";
        LockPersonality = true;
        MemoryDenyWriteExecute = true;
        NoNewPrivileges = true;
        PrivateDevices = true;
        PrivateTmp = true;
        ProtectClock = true;
        ProtectControlGroups = true;
        ProtectHome = true;
        ProtectHostname = true;
        ProtectKernelLogs = true;
        ProtectKernelModules = true;
        ProtectKernelTunables = true;
        ProtectProc = "invisible";
        ProtectSystem = "strict";
        ProcSubset = "pid";
        ReadWritePaths = [ dataDir ];
        RemoveIPC = true;
        RestrictAddressFamilies = [
          "AF_INET"
          "AF_INET6"
          "AF_UNIX"
        ];
        RestrictNamespaces = true;
        RestrictRealtime = true;
        RestrictSUIDSGID = true;
        SystemCallArchitectures = "native";
        SystemCallFilter = [
          "@system-service"
          "~@privileged"
        ];
        WorkingDirectory = dataDir;
        Restart = "on-failure";
        UMask = "0027";
      };
    };
  };
}
