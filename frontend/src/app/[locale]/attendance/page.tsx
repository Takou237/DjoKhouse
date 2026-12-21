"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Clock,
  Download,
  LogIn,
  LogOut,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  apiFetch,
  type AttendanceMeResponse,
  type AttendanceMode,
  type AttendanceStatus,
  type AttendanceTeamResponse,
} from "@/lib/api";
import { cn } from "@/lib/utils";

type Tab = "mine" | "team";

const STATUS_META: Record<
  AttendanceStatus,
  { fr: string; en: string; variant: "success" | "warning" | "error" | "brand" | "neutral" }
> = {
  present: { fr: "Présent", en: "Present", variant: "success" },
  late: { fr: "Retard", en: "Late", variant: "warning" },
  absent: { fr: "Absent", en: "Absent", variant: "error" },
  leave: { fr: "Congé", en: "Leave", variant: "neutral" },
  field_mission: { fr: "Mission terrain", en: "Field mission", variant: "brand" },
  remote: { fr: "Télétravail", en: "Remote", variant: "brand" },
};

const MODE_LABELS: Record<AttendanceMode, { fr: string; en: string }> = {
  office: { fr: "Bureau", en: "Office" },
  field: { fr: "Terrain", en: "Field" },
  remote: { fr: "Télétravail", en: "Remote" },
};

function formatTime(iso: string | null, locale: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString(locale === "fr" ? "fr-FR" : "en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Douala",
  });
}

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h${String(m).padStart(2, "0")}`;
}

export default function AttendancePage() {
  const locale = useLocale();
  const t = useTranslations();
  const { user } = useAuth();

  const canViewTeam =
    user?.roles?.includes("dg_super_admin") ||
    user?.roles?.includes("admin_systeme") ||
    false;

  const [tab, setTab] = useState<Tab>("mine");
  const [meData, setMeData] = useState<AttendanceMeResponse | null>(null);
  const [teamData, setTeamData] = useState<AttendanceTeamResponse | null>(null);
  const [dateFilter, setDateFilter] = useState("");
  const [mode, setMode] = useState<AttendanceMode>("office");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadMe = useCallback(async () => {
    try {
      const res = await apiFetch<AttendanceMeResponse>("/attendance/me");
      setMeData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    }
  }, []);

  const loadTeam = useCallback(async () => {
    if (!canViewTeam) return;
    try {
      const qs = new URLSearchParams();
      if (dateFilter) qs.set("date", dateFilter);
      const res = await apiFetch<AttendanceTeamResponse>(
        `/attendance${qs.toString() ? `?${qs.toString()}` : ""}`,
      );
      setTeamData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    }
  }, [canViewTeam, dateFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadMe();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadMe]);

  useEffect(() => {
    if (tab !== "team") return;
    const timer = setTimeout(() => {
      void loadTeam();
    }, 0);
    return () => clearTimeout(timer);
  }, [tab, loadTeam]);

  async function handleCheckIn() {
    setSubmitting(true);
    setError(null);
    setNotice(null);

    const submit = async (lat?: number, lng?: number) => {
      try {
        await apiFetch("/attendance/check-in", {
          method: "POST",
          body: JSON.stringify({
            work_mode: mode,
            note: note.trim() || null,
            latitude: lat ?? null,
            longitude: lng ?? null,
          }),
        });
        setNote("");
        setNotice(locale === "fr" ? "Arrivée enregistrée !" : "Check-in recorded!");
        await loadMe();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Erreur");
      } finally {
        setSubmitting(false);
      }
    };

    if (mode === "field" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => void submit(pos.coords.latitude, pos.coords.longitude),
        () => void submit(),
        { timeout: 4000 },
      );
    } else {
      await submit();
    }
  }

  async function handleCheckOut() {
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/attendance/check-out", {
        method: "POST",
        body: JSON.stringify({ note: note.trim() || null }),
      });
      setNote("");
      setNotice(locale === "fr" ? "Départ enregistré. Bonne fin de journée !" : "Check-out recorded!");
      await loadMe();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleExport() {
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";
      const token =
        typeof window !== "undefined" ? window.localStorage.getItem("djokhouse_token") : null;
      const res = await fetch(`${apiBase}/attendance/export`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Export échoué");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "djokhouse-pointages.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    }
  }

  const today = meData?.today ?? null;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              {t("attendance.title")}
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {t("attendance.subtitle")}
            </p>
          </div>
          {canViewTeam && tab === "team" && (
            <Button variant="outline" onClick={() => void handleExport()} className="gap-1.5">
              <Download className="h-4 w-4" />
              {locale === "fr" ? "Exporter CSV" : "Export CSV"}
            </Button>
          )}
        </div>

        {error && <Alert variant="error">{error}</Alert>}
        {notice && <Alert variant="success">{notice}</Alert>}

        {canViewTeam && (
          <div className="inline-flex rounded-xl border border-gray-200 bg-gray-100 p-1 dark:border-gray-700 dark:bg-gray-800">
            <button
              type="button"
              onClick={() => setTab("mine")}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition",
                tab === "mine"
                  ? "bg-white text-gray-900 shadow-xs dark:bg-gray-900 dark:text-white"
                  : "text-gray-600 dark:text-gray-300",
              )}
            >
              <Clock className="h-3.5 w-3.5" />
              {t("attendance.tabMine")}
            </button>
            <button
              type="button"
              onClick={() => setTab("team")}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition",
                tab === "team"
                  ? "bg-white text-gray-900 shadow-xs dark:bg-gray-900 dark:text-white"
                  : "text-gray-600 dark:text-gray-300",
              )}
            >
              <Users className="h-3.5 w-3.5" />
              {t("attendance.tabTeam")}
            </button>
          </div>
        )}

        {tab === "mine" ? (
          <>
            <div className="grid gap-6 lg:grid-cols-3">
              {/* Today check-in/out card */}
              <div className="rounded-2xl border border-gray-100 bg-white p-6 lg:col-span-2 dark:border-gray-800 dark:bg-gray-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-gray-900 dark:text-white">
                      {locale === "fr" ? "Pointage du jour" : "Today's attendance"}
                    </h2>
                    <p className="text-xs text-gray-500">
                      {new Date().toLocaleDateString(locale === "fr" ? "fr-FR" : "en-GB", {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                  {today && (
                    <Badge variant={STATUS_META[today.status].variant}>
                      {locale === "fr" ? STATUS_META[today.status].fr : STATUS_META[today.status].en}
                    </Badge>
                  )}
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl bg-gray-50 p-4 dark:bg-gray-800/60">
                    <p className="text-[11px] uppercase text-gray-500">{locale === "fr" ? "Arrivée" : "Check-in"}</p>
                    <p className="mt-1 font-mono text-xl font-bold text-gray-900 dark:text-white">
                      {formatTime(today?.check_in_at ?? null, locale)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-gray-50 p-4 dark:bg-gray-800/60">
                    <p className="text-[11px] uppercase text-gray-500">{locale === "fr" ? "Départ" : "Check-out"}</p>
                    <p className="mt-1 font-mono text-xl font-bold text-gray-900 dark:text-white">
                      {formatTime(today?.check_out_at ?? null, locale)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-gray-50 p-4 dark:bg-gray-800/60">
                    <p className="text-[11px] uppercase text-gray-500">{locale === "fr" ? "Durée" : "Duration"}</p>
                    <p className="mt-1 font-mono text-xl font-bold text-brand-700 dark:text-brand-400">
                      {today?.worked_minutes ? formatDuration(today.worked_minutes) : "—"}
                    </p>
                  </div>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  {!today?.check_in_at && (
                    <select
                      value={mode}
                      onChange={(e) => setMode(e.target.value as AttendanceMode)}
                      className="h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                    >
                      {(Object.keys(MODE_LABELS) as AttendanceMode[]).map((m) => (
                        <option key={m} value={m}>
                          {locale === "fr" ? MODE_LABELS[m].fr : MODE_LABELS[m].en}
                        </option>
                      ))}
                    </select>
                  )}
                  <Input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={locale === "fr" ? "Note / lieu de mission (optionnel)..." : "Note / mission site (optional)..."}
                    className={today?.check_in_at ? "sm:col-span-2" : ""}
                  />
                  {!today?.check_in_at ? (
                    <Button isLoading={submitting} onClick={() => void handleCheckIn()} className="gap-1.5">
                      <LogIn className="h-4 w-4" />
                      {locale === "fr" ? "Pointer mon arrivée" : "Check in"}
                    </Button>
                  ) : !today?.check_out_at ? (
                    <Button variant="outline" isLoading={submitting} onClick={() => void handleCheckOut()} className="gap-1.5">
                      <LogOut className="h-4 w-4" />
                      {locale === "fr" ? "Pointer mon départ" : "Check out"}
                    </Button>
                  ) : (
                    <div className="flex items-center justify-center rounded-lg bg-success-50 px-3 text-xs font-semibold text-success-700">
                      {locale === "fr" ? "Journée clôturée" : "Day completed"}
                    </div>
                  )}
                </div>
              </div>

              {/* Monthly stats */}
              <div className="space-y-4">
                <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                  <p className="text-xs uppercase text-gray-500">{locale === "fr" ? "Heures ce mois" : "Hours this month"}</p>
                  <p className="mt-2 font-mono text-3xl font-bold text-brand-700 dark:text-brand-400">
                    {meData?.stats.month_hours ?? 0} h
                  </p>
                </div>
                <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                  <p className="text-xs uppercase text-gray-500">{locale === "fr" ? "Jours pointés" : "Days logged"}</p>
                  <p className="mt-2 font-mono text-3xl font-bold text-gray-900 dark:text-white">
                    {meData?.stats.days_logged ?? 0}
                  </p>
                </div>
              </div>
            </div>

            {/* History table */}
            <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
              <div className="border-b border-gray-100 px-4 py-3 text-xs font-semibold uppercase text-gray-500 dark:border-gray-800">
                {locale === "fr" ? "Historique récent" : "Recent history"}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500 dark:bg-gray-800/50">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">{locale === "fr" ? "Arrivée" : "In"}</th>
                      <th className="px-4 py-3">{locale === "fr" ? "Départ" : "Out"}</th>
                      <th className="px-4 py-3">{locale === "fr" ? "Durée" : "Duration"}</th>
                      <th className="px-4 py-3">{locale === "fr" ? "Mode" : "Mode"}</th>
                      <th className="px-4 py-3">{locale === "fr" ? "Statut" : "Status"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {(meData?.history ?? []).length === 0 ? (
                      <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-500">{locale === "fr" ? "Aucun pointage enregistré." : "No records yet."}</td></tr>
                    ) : (
                      (meData?.history ?? []).map((r) => (
                        <tr key={r.id}>
                          <td className="px-4 py-3 font-medium">{r.work_date}</td>
                          <td className="px-4 py-3 font-mono text-xs">{formatTime(r.check_in_at, locale)}</td>
                          <td className="px-4 py-3 font-mono text-xs">{formatTime(r.check_out_at, locale)}</td>
                          <td className="px-4 py-3 font-mono text-xs">{r.worked_minutes ? formatDuration(r.worked_minutes) : "—"}</td>
                          <td className="px-4 py-3 text-xs">{locale === "fr" ? MODE_LABELS[r.work_mode].fr : MODE_LABELS[r.work_mode].en}</td>
                          <td className="px-4 py-3">
                            <Badge variant={STATUS_META[r.status].variant}>
                              {locale === "fr" ? STATUS_META[r.status].fr : STATUS_META[r.status].en}
                            </Badge>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                <p className="text-xs uppercase text-gray-500">{locale === "fr" ? "Pointages" : "Records"}</p>
                <p className="mt-1 text-2xl font-bold">{teamData?.stats.total ?? 0}</p>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                <p className="text-xs uppercase text-gray-500">{locale === "fr" ? "Présents" : "Present"}</p>
                <p className="mt-1 text-2xl font-bold text-success-600">{teamData?.stats.present ?? 0}</p>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                <p className="text-xs uppercase text-gray-500">{locale === "fr" ? "Retards" : "Late"}</p>
                <p className="mt-1 text-2xl font-bold text-warning-600">{teamData?.stats.late ?? 0}</p>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                <p className="text-xs uppercase text-gray-500">{locale === "fr" ? "Total heures" : "Total hours"}</p>
                <p className="mt-1 font-mono text-2xl font-bold text-brand-700">{teamData?.stats.total_hours ?? 0} h</p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
              <Input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="max-w-xs" />
              {dateFilter && (
                <Button variant="outline" size="sm" onClick={() => setDateFilter("")}>
                  {locale === "fr" ? "Toutes dates" : "All dates"}
                </Button>
              )}
            </div>

            <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500 dark:bg-gray-800/50">
                    <tr>
                      <th className="px-4 py-3">{locale === "fr" ? "Employé" : "Employee"}</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">{locale === "fr" ? "Arrivée" : "In"}</th>
                      <th className="px-4 py-3">{locale === "fr" ? "Départ" : "Out"}</th>
                      <th className="px-4 py-3">{locale === "fr" ? "Durée" : "Duration"}</th>
                      <th className="px-4 py-3">{locale === "fr" ? "Statut" : "Status"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {(teamData?.data ?? []).map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-3 font-semibold">{r.user?.name ?? "—"}</td>
                        <td className="px-4 py-3 text-xs">{r.work_date}</td>
                        <td className="px-4 py-3 font-mono text-xs">{formatTime(r.check_in_at, locale)}</td>
                        <td className="px-4 py-3 font-mono text-xs">{formatTime(r.check_out_at, locale)}</td>
                        <td className="px-4 py-3 font-mono text-xs">{r.worked_minutes ? formatDuration(r.worked_minutes) : "—"}</td>
                        <td className="px-4 py-3">
                          <Badge variant={STATUS_META[r.status].variant}>
                            {locale === "fr" ? STATUS_META[r.status].fr : STATUS_META[r.status].en}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
