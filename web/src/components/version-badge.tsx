"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { APP_VERSION } from "@/lib/version";

interface VersionBadgeProps {
  variant?: "compact" | "sidebar";
  className?: string;
}

export function VersionBadge({ variant = "compact", className = "" }: VersionBadgeProps) {
  const { t } = useI18n();
  const [apiVersion, setApiVersion] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.system
      .version()
      .then((res) => {
        if (active && typeof res?.version === "string" && res.version.trim()) {
          setApiVersion(res.version.trim());
        }
      })
      .catch(() => {
        // Leave apiVersion as null when backend is temporarily unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  const hasApiVersion = apiVersion !== null;
  const isSynced = hasApiVersion && apiVersion === APP_VERSION;
  const isMismatch = hasApiVersion && apiVersion !== APP_VERSION;

  const dotClass = isMismatch
    ? "bg-amber-400"
    : isSynced
    ? "bg-emerald-400"
    : "bg-slate-500";

  const tooltip = isMismatch
    ? `${t("common.versionMismatch", "Frontend and backend versions differ")} — Web v${APP_VERSION} / API v${apiVersion}`
    : isSynced
    ? `${t("common.versionSynced", "Frontend and server are on the same version")} — v${APP_VERSION}`
    : `Web v${APP_VERSION}`;

  if (variant === "sidebar") {
    return (
      <div
        title={tooltip}
        className={`px-3 py-2 mb-2 rounded-lg bg-slate-950 border border-slate-800/80 flex items-center justify-between gap-2 text-xs ${className}`}
      >
        <span className="text-slate-400 flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${dotClass}`} />
          <span>{t("common.versionLabel", "Version")}</span>
        </span>
        <span
          dir="ltr"
          className={`font-mono font-medium ${
            isMismatch ? "text-amber-400" : isSynced ? "text-emerald-400" : "text-slate-300"
          }`}
        >
          {isMismatch ? `v${APP_VERSION} / API v${apiVersion}` : `v${APP_VERSION}`}
        </span>
      </div>
    );
  }

  return (
    <span
      dir="ltr"
      title={tooltip}
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono border ${
        isMismatch
          ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
          : isSynced
          ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-300"
          : "bg-slate-800/80 border-slate-700/80 text-slate-300"
      } ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
      <span>{isMismatch ? `v${APP_VERSION} · API v${apiVersion}` : `v${APP_VERSION}`}</span>
    </span>
  );
}
