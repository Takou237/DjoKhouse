"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Activity } from "lucide-react";
import { apiFetch, type HealthResponse } from "@/lib/api";

export function ApiStatusBadge() {
  const t = useTranslations("common");
  const { data, isLoading, isError } = useQuery({
    queryKey: ["health"],
    queryFn: () => apiFetch<HealthResponse>("/health"),
    refetchInterval: 30_000,
  });

  if (isLoading) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-djk-gray-light px-3 py-1 text-xs font-medium text-djk-gray">
        <Activity className="h-3.5 w-3.5 animate-pulse" aria-hidden />
        {t("loading")}
      </span>
    );
  }

  if (isError || !data) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-djk-red-light px-3 py-1 text-xs font-semibold text-djk-red">
        <span className="h-2 w-2 rounded-full bg-djk-red" />
        {t("apiStatus")}: {t("offline")}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-djk-green-light px-3 py-1 text-xs font-semibold text-djk-green">
      <span className="h-2 w-2 rounded-full bg-djk-green" />
      {t("apiStatus")}: {t("online")} (v{data.version})
    </span>
  );
}
