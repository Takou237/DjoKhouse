"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Archive,
  CalendarRange,
  MapPin,
  Plus,
  Search,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { formatXaf } from "@/components/billing/billing-helpers";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  apiFetch,
  type CommercialEventItem,
  type CommercialEventListResponse,
  type CommercialEventStatus,
  type CommercialEventType,
  type CommercialPerformanceItem,
  type CommercialZoneItem,
} from "@/lib/api";
import {
  CAMEROON_CITY_NAMES,
  getDistrictsForCity,
} from "@/lib/cameroon-locations";
import { cn } from "@/lib/utils";

type PageTab = "events" | "zones" | "performances";

interface SimpleUser {
  id: number;
  name: string;
  email: string;
}

const EVENT_TYPE_LABELS: Record<CommercialEventType, { fr: string; en: string }> = {
  trade_show: { fr: "Salon / Foire", en: "Trade show" },
  open_house: { fr: "Portes ouvertes", en: "Open house" },
  field_trip: { fr: "Descente terrain", en: "Field trip" },
  webinar: { fr: "Webinaire", en: "Webinar" },
  group_visit: { fr: "Visite groupée", en: "Group visit" },
  other: { fr: "Autre", en: "Other" },
};

const EVENT_STATUS_LABELS: Record<CommercialEventStatus, { fr: string; en: string }> = {
  upcoming: { fr: "À venir", en: "Upcoming" },
  in_progress: { fr: "En cours", en: "In progress" },
  completed: { fr: "Terminé", en: "Completed" },
  cancelled: { fr: "Annulé", en: "Cancelled" },
};

function eventStatusVariant(status: CommercialEventStatus) {
  if (status === "upcoming") return "brand" as const;
  if (status === "in_progress") return "warning" as const;
  if (status === "completed") return "success" as const;
  return "neutral" as const;
}

export default function EventsAndZonesPage() {
  const t = useTranslations();
  const locale = useLocale();

  const [tab, setTab] = useState<PageTab>("events");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [events, setEvents] = useState<CommercialEventItem[]>([]);
  const [counts, setCounts] = useState<CommercialEventListResponse["counts"]>({
    all: 0,
    upcoming: 0,
    in_progress: 0,
    completed: 0,
    cancelled: 0,
  });
  const [zones, setZones] = useState<CommercialZoneItem[]>([]);
  const [performances, setPerformances] = useState<CommercialPerformanceItem[]>([]);
  const [users, setUsers] = useState<SimpleUser[]>([]);

  // Modals
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [zoneModalOpen, setZoneModalOpen] = useState(false);
  const [assignZoneId, setAssignZoneId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Event form
  const [evTitle, setEvTitle] = useState("");
  const [evType, setEvType] = useState<CommercialEventType>("open_house");
  const [evStatus, setEvStatus] = useState<CommercialEventStatus>("upcoming");
  const [evStartsAt, setEvStartsAt] = useState(
    new Date().toISOString().slice(0, 16),
  );
  const [evCity, setEvCity] = useState("Douala");
  const [evVenue, setEvVenue] = useState("");
  const [evLat, setEvLat] = useState("");
  const [evLng, setEvLng] = useState("");
  const [evZoneId, setEvZoneId] = useState("");
  const [evBudget, setEvBudget] = useState("0");
  const [evTarget, setEvTarget] = useState("0");
  const [evTeamIds, setEvTeamIds] = useState<number[]>([]);

  // Zone form
  const [zName, setZName] = useState("");
  const [zCity, setZCity] = useState("Douala");
  const [zDistricts, setZDistricts] = useState<string[]>([]);
  const [zDistrictSearch, setZDistrictSearch] = useState("");
  const [zLat, setZLat] = useState("");
  const [zLng, setZLng] = useState("");

  // Assign member form
  const [assignUserId, setAssignUserId] = useState("");
  const [assignProspectTarget, setAssignProspectTarget] = useState("20");
  const [assignSalesTarget, setAssignSalesTarget] = useState("2000000");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter) qs.set("status", statusFilter);

      const [evRes, zRes, pRes, uRes] = await Promise.all([
        apiFetch<CommercialEventListResponse>(`/events?${qs.toString()}`),
        apiFetch<{ data: CommercialZoneItem[] }>("/commercial-zones"),
        apiFetch<{ data: CommercialPerformanceItem[] }>(
          "/commercial-performances",
        ),
        apiFetch<{ data?: SimpleUser[]; users?: SimpleUser[] }>(
          "/users?per_page=100",
        ).catch(() => ({ data: [] as SimpleUser[], users: [] as SimpleUser[] })),
      ]);

      setEvents(evRes.data ?? []);
      setCounts(
        evRes.counts ?? {
          all: 0,
          upcoming: 0,
          in_progress: 0,
          completed: 0,
          cancelled: 0,
        },
      );
      setZones(zRes.data ?? []);
      setPerformances(pRes.data ?? []);
      const uList = uRes.data ?? uRes.users ?? [];
      setUsers(uList);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading data");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadAll();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadAll]);

  async function handleCreateEvent(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch("/events", {
        method: "POST",
        body: JSON.stringify({
          title: evTitle.trim(),
          type: evType,
          status: evStatus,
          starts_at: evStartsAt,
          city: evCity.trim() || null,
          venue: evVenue.trim() || null,
          latitude: evLat ? Number(evLat) : null,
          longitude: evLng ? Number(evLng) : null,
          zone_id: evZoneId ? Number(evZoneId) : null,
          budget_planned_xaf: Math.max(0, Number(evBudget) || 0),
          prospect_target: Math.max(0, Number(evTarget) || 0),
          team_user_ids: evTeamIds,
        }),
      });
      setEventModalOpen(false);
      setEvTitle("");
      setEvVenue("");
      setEvTeamIds([]);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error creating event");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(eventId: number, status: CommercialEventStatus) {
    setError(null);
    try {
      await apiFetch(`/events/${eventId}/status`, {
        method: "POST",
        body: JSON.stringify({ status }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  }

  async function handleArchiveEvent(eventId: number) {
    const reason = window.prompt(
      locale === "fr" ? "Motif d'archivage :" : "Archive reason:",
    );
    if (!reason || reason.trim().length < 3) return;
    try {
      await apiFetch(`/events/${eventId}/archive`, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  }

  async function handleCreateZone(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch("/commercial-zones", {
        method: "POST",
        body: JSON.stringify({
          name: zName.trim(),
          city: zCity.trim(),
          districts: zDistricts.length > 0 ? zDistricts.join(", ") : null,
          latitude: zLat ? Number(zLat) : null,
          longitude: zLng ? Number(zLng) : null,
        }),
      });
      setZoneModalOpen(false);
      setZName("");
      setZDistricts([]);
      setZDistrictSearch("");
      setZLat("");
      setZLng("");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error creating zone");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAssignMember(e: FormEvent) {
    e.preventDefault();
    if (!assignZoneId || !assignUserId) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/commercial-zones/${assignZoneId}/members`, {
        method: "POST",
        body: JSON.stringify({
          user_id: Number(assignUserId),
          monthly_prospect_target: Math.max(0, Number(assignProspectTarget) || 0),
          monthly_sales_target_xaf: Math.max(0, Number(assignSalesTarget) || 0),
        }),
      });
      setAssignZoneId(null);
      setAssignUserId("");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error assigning member");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemoveZoneMember(zoneId: number, userId: number) {
    try {
      await apiFetch(`/commercial-zones/${zoneId}/members/${userId}`, {
        method: "DELETE",
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  }

  function toggleTeamUser(id: number) {
    setEvTeamIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function toggleDistrict(name: string) {
    setZDistricts((prev) =>
      prev.includes(name) ? prev.filter((d) => d !== name) : [...prev, name],
    );
  }

  const availableDistricts = getDistrictsForCity(zCity).filter((d) =>
    d.toLowerCase().includes(zDistrictSearch.trim().toLowerCase()),
  );

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              {t("events.title")}
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {t("events.subtitle")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {tab === "zones" && (
              <Button
                onClick={() => setZoneModalOpen(true)}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" />
                {t("events.newZone")}
              </Button>
            )}
            {tab === "events" && (
              <Button
                onClick={() => setEventModalOpen(true)}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" />
                {t("events.newEvent")}
              </Button>
            )}
          </div>
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        {/* Segmented pill tabs */}
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-800">
          {(
            [
              { id: "events", label: `${t("events.tabEvents")} (${counts.all})` },
              { id: "zones", label: `${t("events.tabZones")} (${zones.length})` },
              { id: "performances", label: t("events.tabPerformances") },
            ] as Array<{ id: PageTab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "rounded-lg px-4 py-2 text-sm font-medium transition",
                tab === item.id
                  ? "bg-white text-gray-900 shadow-xs dark:bg-gray-900 dark:text-white"
                  : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === "events" && (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-gray-900">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "", label: locale === "fr" ? "Tous" : "All", count: counts.all },
                  { id: "upcoming", label: locale === "fr" ? "À venir" : "Upcoming", count: counts.upcoming },
                  { id: "in_progress", label: locale === "fr" ? "En cours" : "In progress", count: counts.in_progress },
                  { id: "completed", label: locale === "fr" ? "Terminés" : "Completed", count: counts.completed },
                  { id: "cancelled", label: locale === "fr" ? "Annulés" : "Cancelled", count: counts.cancelled },
                ].map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setStatusFilter(pill.id)}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-xs font-medium transition",
                      statusFilter === pill.id
                        ? "bg-brand-600 text-white"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300",
                    )}
                  >
                    {pill.label} ({pill.count})
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={locale === "fr" ? "Rechercher..." : "Search..."}
                  className="pl-9"
                />
              </div>
            </div>

            {loading ? (
              <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900">
                {t("common.loading")}
              </div>
            ) : events.length === 0 ? (
              <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900">
                {locale === "fr"
                  ? "Aucun événement enregistré."
                  : "No events recorded yet."}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-col justify-between rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-brand-700 dark:text-brand-300">
                          {ev.reference}
                        </span>
                        <Badge variant={eventStatusVariant(ev.status)}>
                          {locale === "fr"
                            ? EVENT_STATUS_LABELS[ev.status].fr
                            : EVENT_STATUS_LABELS[ev.status].en}
                        </Badge>
                      </div>
                      <div>
                        <h3 className="font-semibold text-gray-900 dark:text-white">
                          {ev.title}
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {locale === "fr"
                            ? EVENT_TYPE_LABELS[ev.type].fr
                            : EVENT_TYPE_LABELS[ev.type].en}
                        </p>
                      </div>
                      <div className="space-y-1 text-xs text-gray-600 dark:text-gray-300">
                        <div className="flex items-center gap-1.5">
                          <CalendarRange className="h-3.5 w-3.5 text-gray-400" />
                          {ev.starts_at
                            ? new Date(ev.starts_at).toLocaleString(
                                locale === "fr" ? "fr-FR" : "en-US",
                              )
                            : "—"}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-gray-400" />
                          {[ev.venue, ev.city, ev.zone?.name]
                            .filter(Boolean)
                            .join(" • ") || "—"}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-gray-400" />
                          {ev.team.length > 0
                            ? ev.team.map((m) => m.user_name).join(", ")
                            : locale === "fr"
                              ? "Aucune équipe assignée"
                              : "No team assigned"}
                        </div>
                      </div>
                      <div className="flex items-center justify-between border-t border-gray-100 pt-3 text-xs dark:border-gray-800">
                        <span className="text-gray-500">
                          {locale === "fr" ? "Budget" : "Budget"}:{" "}
                          <strong className="text-gray-900 dark:text-white">
                            {formatXaf(ev.budget_planned_xaf)}
                          </strong>
                        </span>
                        <span className="text-gray-500">
                          {locale === "fr" ? "Objectif" : "Target"}:{" "}
                          <strong className="text-brand-700 dark:text-brand-300">
                            {ev.prospects_collected}/{ev.prospect_target}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-gray-100 pt-3 dark:border-gray-800">
                      <select
                        value={ev.status}
                        onChange={(e) =>
                          void handleStatusChange(
                            ev.id,
                            e.target.value as CommercialEventStatus,
                          )
                        }
                        className="h-8 rounded-lg border border-gray-200 bg-gray-50 px-2 text-xs text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
                      >
                        {Object.entries(EVENT_STATUS_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {locale === "fr" ? v.fr : v.en}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleArchiveEvent(ev.id)}
                        className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-error-600 dark:hover:bg-gray-800"
                        title={locale === "fr" ? "Archiver" : "Archive"}
                      >
                        <Archive className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "zones" && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {zones.length === 0 ? (
              <div className="col-span-full rounded-2xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900">
                {locale === "fr"
                  ? "Aucune zone de déploiement créée."
                  : "No deployment zones yet."}
              </div>
            ) : (
              zones.map((z) => (
                <div
                  key={z.id}
                  className="flex flex-col justify-between rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-semibold text-gray-900 dark:text-white">
                          {z.name}
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {z.city}
                          {z.districts ? ` • ${z.districts}` : ""}
                        </p>
                      </div>
                      <Badge variant="brand">
                        {z.events_count}{" "}
                        {locale === "fr" ? "év." : "evt"}
                      </Badge>
                    </div>

                    <div className="space-y-2 border-t border-gray-100 pt-3 dark:border-gray-800">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                        {locale === "fr"
                          ? "Commerciaux affectés"
                          : "Assigned sales"}
                      </div>
                      {z.assignments.length === 0 ? (
                        <p className="text-xs text-gray-500">
                          {locale === "fr"
                            ? "Aucun commercial assigné."
                            : "No sales agent assigned."}
                        </p>
                      ) : (
                        <ul className="space-y-1.5">
                          {z.assignments.map((a) => (
                            <li
                              key={a.id}
                              className="flex items-center justify-between rounded-lg bg-gray-50 px-2.5 py-1.5 text-xs dark:bg-gray-800"
                            >
                              <div>
                                <div className="font-medium text-gray-900 dark:text-white">
                                  {a.user_name}
                                </div>
                                <div className="text-[11px] text-gray-500">
                                  {a.monthly_prospect_target}{" "}
                                  {locale === "fr" ? "prospects/mois" : "leads/mo"}{" "}
                                  • {formatXaf(a.monthly_sales_target_xaf)}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleRemoveZoneMember(z.id, a.user_id)
                                }
                                className="rounded p-1 text-gray-400 hover:text-error-500"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setAssignZoneId(z.id)}
                    className="mt-4 w-full gap-1.5"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {locale === "fr"
                      ? "Affecter un commercial"
                      : "Assign sales agent"}
                  </Button>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "performances" && (
          <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-100 text-sm dark:divide-gray-800">
                <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500 dark:bg-gray-800/60 dark:text-gray-400">
                  <tr>
                    <th className="px-4 py-3">{locale === "fr" ? "Agent" : "Agent"}</th>
                    <th className="px-4 py-3">{locale === "fr" ? "Zones" : "Zones"}</th>
                    <th className="px-4 py-3 text-right">{locale === "fr" ? "Événements" : "Events"}</th>
                    <th className="px-4 py-3 text-right">{locale === "fr" ? "Devis" : "Quotes"}</th>
                    <th className="px-4 py-3 text-right">{locale === "fr" ? "Factures" : "Invoices"}</th>
                    <th className="px-4 py-3 text-right">{locale === "fr" ? "Encaissé" : "Collected"}</th>
                    <th className="px-4 py-3 text-right">{locale === "fr" ? "Commissions" : "Commissions"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {performances.map((p) => (
                    <tr key={p.user_id}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-gray-900 dark:text-white">
                          {p.name}
                        </div>
                        <div className="text-xs text-gray-500">{p.email}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600 dark:text-gray-300">
                        {p.zones.length > 0 ? p.zones.join(", ") : "—"}
                      </td>
                      <td className="px-4 py-3 text-right">{p.events_count}</td>
                      <td className="px-4 py-3 text-right">{p.quotes_count}</td>
                      <td className="px-4 py-3 text-right">{p.invoices_count}</td>
                      <td className="px-4 py-3 text-right font-semibold text-success-600 dark:text-success-400">
                        {formatXaf(p.collected_xaf)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-brand-700 dark:text-brand-300">
                        {formatXaf(p.commissions_xaf)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Create Event Modal */}
      {eventModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-gray-900/50 p-4 backdrop-blur-xs">
          <div className="my-6 w-full max-w-2xl rounded-2xl border border-gray-100 bg-white shadow-xl dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 dark:border-gray-800">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                {t("events.newEvent")}
              </h2>
              <button
                type="button"
                onClick={() => setEventModalOpen(false)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateEvent} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                  {locale === "fr" ? "Titre *" : "Title *"}
                </label>
                <Input
                  required
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    Type
                  </label>
                  <select
                    value={evType}
                    onChange={(e) =>
                      setEvType(e.target.value as CommercialEventType)
                    }
                    className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  >
                    {Object.entries(EVENT_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {locale === "fr" ? v.fr : v.en}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    Statut
                  </label>
                  <select
                    value={evStatus}
                    onChange={(e) =>
                      setEvStatus(e.target.value as CommercialEventStatus)
                    }
                    className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  >
                    {Object.entries(EVENT_STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {locale === "fr" ? v.fr : v.en}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Début *" : "Starts at *"}
                  </label>
                  <Input
                    type="datetime-local"
                    required
                    value={evStartsAt}
                    onChange={(e) => setEvStartsAt(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Ville" : "City"}
                  </label>
                  <select
                    value={evCity}
                    onChange={(e) => setEvCity(e.target.value)}
                    className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  >
                    <option value="">
                      {locale === "fr" ? "— Sélectionner —" : "— Select —"}
                    </option>
                    {CAMEROON_CITY_NAMES.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Lieu / Repère" : "Venue"}
                  </label>
                  <Input
                    value={evVenue}
                    onChange={(e) => setEvVenue(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    Zone
                  </label>
                  <select
                    value={evZoneId}
                    onChange={(e) => setEvZoneId(e.target.value)}
                    className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  >
                    <option value="">—</option>
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name} ({z.city})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    Latitude
                  </label>
                  <Input
                    type="number"
                    step="any"
                    value={evLat}
                    onChange={(e) => setEvLat(e.target.value)}
                    placeholder="4.0511"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    Longitude
                  </label>
                  <Input
                    type="number"
                    step="any"
                    value={evLng}
                    onChange={(e) => setEvLng(e.target.value)}
                    placeholder="9.7679"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    Budget (FCFA)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={evBudget}
                    onChange={(e) => setEvBudget(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Objectif prospects" : "Lead target"}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={evTarget}
                    onChange={(e) => setEvTarget(e.target.value)}
                  />
                </div>
              </div>
              {users.length > 0 && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Équipe terrain" : "Field team"}
                  </label>
                  <div className="grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto rounded-lg border border-gray-200 p-3 sm:grid-cols-2 dark:border-gray-700">
                    {users.map((u) => (
                      <label
                        key={u.id}
                        className="flex cursor-pointer items-center gap-2 text-xs text-gray-700 dark:text-gray-200"
                      >
                        <input
                          type="checkbox"
                          checked={evTeamIds.includes(u.id)}
                          onChange={() => toggleTeamUser(u.id)}
                          className="h-3.5 w-3.5 rounded border-gray-300 text-brand-600"
                        />
                        {u.name}
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-2 border-t border-gray-100 pt-4 dark:border-gray-800">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEventModalOpen(false)}
                >
                  {t("common.cancel")}
                </Button>
                <Button type="submit" isLoading={submitting}>
                  {t("common.save")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Zone Modal */}
      {zoneModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-gray-100 bg-white shadow-xl dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                {t("events.newZone")}
              </h2>
              <button
                type="button"
                onClick={() => setZoneModalOpen(false)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateZone} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                  {locale === "fr" ? "Nom de la zone *" : "Zone name *"}
                </label>
                <Input
                  required
                  value={zName}
                  onChange={(e) => setZName(e.target.value)}
                  placeholder="Ex. Douala Nord"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                  {locale === "fr" ? "Ville *" : "City *"}
                </label>
                <select
                  required
                  value={zCity}
                  onChange={(e) => {
                    setZCity(e.target.value);
                    setZDistricts([]);
                    setZDistrictSearch("");
                  }}
                  className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                >
                  {CAMEROON_CITY_NAMES.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr"
                      ? "Quartiers couverts (choix multiple)"
                      : "Districts covered (multi-select)"}
                  </label>
                  {zDistricts.length > 0 && (
                    <span className="text-[11px] font-medium text-brand-700 dark:text-brand-300">
                      {zDistricts.length}{" "}
                      {locale === "fr" ? "sélectionné(s)" : "selected"}
                    </span>
                  )}
                </div>
                <Input
                  value={zDistrictSearch}
                  onChange={(e) => setZDistrictSearch(e.target.value)}
                  placeholder={
                    locale === "fr"
                      ? `Filtrer les quartiers de ${zCity}...`
                      : `Filter ${zCity} districts...`
                  }
                  className="mb-2 h-9 text-xs"
                />
                <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-gray-200 bg-gray-50/70 p-2.5 dark:border-gray-700 dark:bg-gray-800/50">
                  {availableDistricts.map((district) => {
                    const selected = zDistricts.includes(district);
                    return (
                      <button
                        key={district}
                        type="button"
                        onClick={() => toggleDistrict(district)}
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-xs font-medium transition",
                          selected
                            ? "border-brand-600 bg-brand-600 text-white"
                            : "border-gray-200 bg-white text-gray-700 hover:border-brand-400 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200",
                        )}
                      >
                        {district}
                      </button>
                    );
                  })}
                  {availableDistricts.length === 0 && (
                    <span className="text-xs text-gray-500">
                      {locale === "fr"
                        ? "Aucun quartier correspondant."
                        : "No matching district."}
                    </span>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  type="number"
                  step="any"
                  value={zLat}
                  onChange={(e) => setZLat(e.target.value)}
                  placeholder="Latitude"
                />
                <Input
                  type="number"
                  step="any"
                  value={zLng}
                  onChange={(e) => setZLng(e.target.value)}
                  placeholder="Longitude"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setZoneModalOpen(false)}
                >
                  {t("common.cancel")}
                </Button>
                <Button type="submit" isLoading={submitting}>
                  {t("common.save")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Member to Zone Modal */}
      {assignZoneId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-gray-100 bg-white shadow-xl dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                {locale === "fr"
                  ? "Affecter un commercial"
                  : "Assign sales agent"}
              </h2>
              <button
                type="button"
                onClick={() => setAssignZoneId(null)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAssignMember} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                  {locale === "fr" ? "Utilisateur *" : "User *"}
                </label>
                <select
                  required
                  value={assignUserId}
                  onChange={(e) => setAssignUserId(e.target.value)}
                  className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                >
                  <option value="">—</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.email})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Prospects/mois" : "Leads/mo"}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={assignProspectTarget}
                    onChange={(e) => setAssignProspectTarget(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Objectif ventes (XAF)" : "Sales target"}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={assignSalesTarget}
                    onChange={(e) => setAssignSalesTarget(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAssignZoneId(null)}
                >
                  {t("common.cancel")}
                </Button>
                <Button type="submit" isLoading={submitting}>
                  {t("common.save")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
