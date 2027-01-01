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
  upstreamHost =
    if cfg.host == "0.0.0.0" || cfg.host == "" then
      "127.0.0.1"
    else if cfg.host == "::" || cfg.host == "[::]" then
      "[::1]"
    else if lib.hasInfix ":" cfg.host && !(lib.hasPrefix "[" cfg.host) then
      "[${cfg.host}]"
    else
      cfg.host;
  # The vhost serves TLS when the user opts into ACME or forceSSL; otherwise
  # the public URL is plain HTTP.
  publicScheme =
    if cfg.nginx.virtualHost.forceSSL || cfg.nginx.virtualHost.enableACME then "https" else "http";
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

    domain = lib.mkOption {
      type = lib.types.str;
      default = "";
      description = "Domain to use for the nginx virtual host. Required when nginx.enable is true.";
    };

    nginx = {
      enable = lib.mkEnableOption "a virtualhost to serve chisel through nginx";

      virtualHost = lib.mkOption {
        type = lib.types.submodule (
          import "${pkgs.path}/nixos/modules/services/web-servers/nginx/vhost-options.nix" {
            inherit config lib;
          }
        );
        default = { };
        example = lib.literalExpression ''
          {
            serverAliases = [ "chisel.\${config.networking.domain}" ];
          }
        '';
        description = "Extra configuration for the nginx virtual host of chisel.";
      };
    };

    openFirewall = lib.mkOption {
      type = lib.types.bool;
      default = false;
      description = "Open the configured port in the firewall.";
    };
  };

  config = lib.mkIf cfg.enable {
    assertions = [
      {
        assertion = !cfg.nginx.enable || cfg.domain != "";
        message = "services.chisel.domain must be set when services.chisel.nginx.enable is true.";
      }
    ];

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

    services.nginx = lib.mkIf (cfg.nginx.enable && cfg.domain != "") {
      enable = lib.mkDefault true;
      virtualHosts.${cfg.domain} = lib.mkMerge [
        (lib.mapAttrsRecursive (_: lib.mkDefault) cfg.nginx.virtualHost)
        {
          locations."/" = {
            proxyPass = "http://${upstreamHost}:${toString cfg.port}";
            # PocketBase streams realtime events over SSE.
            proxyWebsockets = true;
            extraConfig = ''
              proxy_buffering off;
              # Matches the backend's 16 MiB state/API body limit.
              client_max_body_size 16m;
            '';
          };
        }
      ];
    };

    systemd.tmpfiles.rules = [
      "d ${dataDir} 0750 ${cfg.user} ${cfg.group} -"
    ];

    systemd.services.chisel = {
      description = "chisel web service";
      wantedBy = [ "multi-user.target" ];
      after = [ "network.target" ];

      serviceConfig = {
        ExecStart = "${cfg.package}/bin/chisel serve --http=${cfg.host}:${toString cfg.port} --dir=${dataDir}";
        Environment = lib.mkIf cfg.nginx.enable [
          "CHISEL_TRUSTED_PROXY_HEADERS=X-Real-IP,X-Forwarded-For"
          # Point PocketBase's first-run superuser installer link at the
          # public vhost instead of the loopback listen address.
          "CHISEL_PUBLIC_URL=${publicScheme}://${cfg.domain}"
        ];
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
