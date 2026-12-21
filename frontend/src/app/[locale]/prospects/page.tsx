"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  Archive,
  ArrowRightCircle,
  Columns3,
  List,
  MessageSquarePlus,
  Plus,
  Search,
  Target,
  UserCheck,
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
  type CommercialEventListResponse,
  type CommercialZoneItem,
  type ProspectInterestType,
  type ProspectItem,
  type ProspectListResponse,
  type ProspectSource,
  type ProspectStatus,
} from "@/lib/api";
import {
  CAMEROON_CITY_NAMES,
  getDistrictsForCity,
} from "@/lib/cameroon-locations";
import { cn } from "@/lib/utils";

type ViewMode = "list" | "kanban";

interface SimpleUser {
  id: number;
  name: string;
}

interface SimpleProperty {
  id: number;
  reference: string;
  name: string;
  city: string | null;
}

const STATUS_ORDER: ProspectStatus[] = [
  "new",
  "contacted",
  "qualified",
  "visit_scheduled",
  "negotiation",
  "converted",
  "lost",
];

const STATUS_META: Record<
  ProspectStatus,
  { fr: string; en: string; tone: "neutral" | "brand" | "warning" | "success" | "error" }
> = {
  new: { fr: "Nouveau", en: "New", tone: "neutral" },
  contacted: { fr: "Contacté", en: "Contacted", tone: "brand" },
  qualified: { fr: "Qualifié", en: "Qualified", tone: "brand" },
  visit_scheduled: { fr: "Visite planifiée", en: "Visit scheduled", tone: "warning" },
  negotiation: { fr: "Négociation", en: "Negotiation", tone: "warning" },
  converted: { fr: "Converti", en: "Converted", tone: "success" },
  lost: { fr: "Perdu", en: "Lost", tone: "error" },
};

const SOURCE_LABELS: Record<ProspectSource, { fr: string; en: string }> = {
  event: { fr: "Événement", en: "Event" },
  zone: { fr: "Zone terrain", en: "Field zone" },
  social_media: { fr: "Réseaux sociaux", en: "Social media" },
  referral: { fr: "Recommandation", en: "Referral" },
  website: { fr: "Site web", en: "Website" },
  walk_in: { fr: "Visite spontanée", en: "Walk-in" },
  other: { fr: "Autre", en: "Other" },
};

const INTEREST_LABELS: Record<ProspectInterestType, { fr: string; en: string }> = {
  buy: { fr: "Achat", en: "Buy" },
  rent: { fr: "Location", en: "Rent" },
  invest: { fr: "Investissement", en: "Invest" },
  construction: { fr: "Construction", en: "Construction" },
  other: { fr: "Autre", en: "Other" },
};

export default function ProspectsPage() {
  const locale = useLocale();
  const t = useTranslations();

  const [view, setView] = useState<ViewMode>("list");
  const [data, setData] = useState<ProspectListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [zoneFilter, setZoneFilter] = useState("");
  const [eventFilter, setEventFilter] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("");

  const [users, setUsers] = useState<SimpleUser[]>([]);
  const [zones, setZones] = useState<CommercialZoneItem[]>([]);
  const [events, setEvents] = useState<CommercialEventListResponse["data"]>([]);
  const [properties, setProperties] = useState<SimpleProperty[]>([]);

  // Modal create / edit
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [fName, setFName] = useState("");
  const [fPhone, setFPhone] = useState("");
  const [fEmail, setFEmail] = useState("");
  const [fCity, setFCity] = useState("Douala");
  const [fDistrict, setFDistrict] = useState("");
  const [fSource, setFSource] = useState<ProspectSource>("event");
  const [fInterest, setFInterest] = useState<ProspectInterestType>("buy");
  const [fBudget, setFBudget] = useState("");
  const [fAssignee, setFAssignee] = useState("");
  const [fZone, setFZone] = useState("");
  const [fEvent, setFEvent] = useState("");
  const [fProperty, setFProperty] = useState("");
  const [fNotes, setFNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // Detail drawer
  const [selected, setSelected] = useState<ProspectItem | null>(null);
  const [actType, setActType] = useState<"note" | "call" | "email" | "visit">("call");
  const [actContent, setActContent] = useState("");
  const [lostReason, setLostReason] = useState("");
  const [convertCategory, setConvertCategory] = useState<"buyer" | "tenant">("buyer");
  const [converting, setConverting] = useState(false);

  const loadLookups = useCallback(async () => {
    try {
      const [uRes, zRes, eRes, pRes] = await Promise.allSettled([
        apiFetch<{ data: SimpleUser[] }>("/users?per_page=100"),
        apiFetch<{ data: CommercialZoneItem[] }>("/commercial-zones"),
        apiFetch<CommercialEventListResponse>("/events"),
        apiFetch<{ data: SimpleProperty[] }>("/properties?per_page=100"),
      ]);
      if (uRes.status === "fulfilled") setUsers(uRes.value.data ?? []);
      if (zRes.status === "fulfilled") setZones(zRes.value.data ?? []);
      if (eRes.status === "fulfilled") setEvents(eRes.value.data ?? []);
      if (pRes.status === "fulfilled") setProperties(pRes.value.data ?? []);
    } catch {
      // ignore non-critical lookup errors
    }
  }, []);

  const loadProspects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter) qs.set("status", statusFilter);
      if (sourceFilter) qs.set("source", sourceFilter);
      if (zoneFilter) qs.set("commercial_zone_id", zoneFilter);
      if (eventFilter) qs.set("event_id", eventFilter);
      if (assigneeFilter) qs.set("assigned_to", assigneeFilter);
      const res = await apiFetch<ProspectListResponse>(
        `/prospects${qs.toString() ? `?${qs.toString()}` : ""}`,
      );
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur de chargement");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, sourceFilter, zoneFilter, eventFilter, assigneeFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLookups();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadLookups]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadProspects();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadProspects]);

  async function openDetail(id: number) {
    try {
      const detail = await apiFetch<ProspectItem>(`/prospects/${id}`);
      setSelected(detail);
      setConvertCategory(detail.interest_type === "rent" ? "tenant" : "buyer");
      setLostReason(detail.lost_reason ?? "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    }
  }

  function openCreate() {
    setEditingId(null);
    setFName("");
    setFPhone("");
    setFEmail("");
    setFCity("Douala");
    setFDistrict("");
    setFSource("event");
    setFInterest("buy");
    setFBudget("");
    setFAssignee("");
    setFZone("");
    setFEvent("");
    setFProperty("");
    setFNotes("");
    setModalOpen(true);
  }

  function openEdit(p: ProspectItem) {
    setEditingId(p.id);
    setFName(p.display_name);
    setFPhone(p.phone ?? "");
    setFEmail(p.email ?? "");
    setFCity(p.city ?? "Douala");
    setFDistrict(p.district ?? "");
    setFSource(p.source);
    setFInterest(p.interest_type);
    setFBudget(p.budget_xaf ? String(p.budget_xaf) : "");
    setFAssignee(p.assigned_to ? String(p.assigned_to) : "");
    setFZone(p.commercial_zone_id ? String(p.commercial_zone_id) : "");
    setFEvent(p.event_id ? String(p.event_id) : "");
    setFProperty(p.property_id ? String(p.property_id) : "");
    setFNotes(p.notes ?? "");
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        display_name: fName.trim(),
        phone: fPhone.trim() || null,
        email: fEmail.trim() || null,
        city: fCity || null,
        district: fDistrict || null,
        source: fSource,
        interest_type: fInterest,
        budget_xaf: fBudget ? Number(fBudget) : 0,
        assigned_to: fAssignee ? Number(fAssignee) : null,
        commercial_zone_id: fZone ? Number(fZone) : null,
        event_id: fEvent ? Number(fEvent) : null,
        property_id: fProperty ? Number(fProperty) : null,
        notes: fNotes.trim() || null,
      };
      if (editingId) {
        await apiFetch(`/prospects/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setNotice(locale === "fr" ? "Prospect mis à jour." : "Prospect updated.");
      } else {
        await apiFetch("/prospects", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setNotice(locale === "fr" ? "Prospect créé." : "Prospect created.");
      }
      setModalOpen(false);
      await loadProspects();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(p: ProspectItem, newStatus: ProspectStatus, reason?: string) {
    setError(null);
    try {
      await apiFetch(`/prospects/${p.id}/status`, {
        method: "POST",
        body: JSON.stringify({
          status: newStatus,
          lost_reason: reason || undefined,
        }),
      });
      await loadProspects();
      if (selected?.id === p.id) {
        await openDetail(p.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    }
  }

  async function handleAddActivity(e: FormEvent) {
    e.preventDefault();
    if (!selected || !actContent.trim()) return;
    try {
      await apiFetch(`/prospects/${selected.id}/activities`, {
        method: "POST",
        body: JSON.stringify({
          type: actType,
          content: actContent.trim(),
        }),
      });
      setActContent("");
      await openDetail(selected.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    }
  }

  async function handleConvert(p: ProspectItem) {
    setConverting(true);
    setError(null);
    try {
      const res = await apiFetch<{
        prospect: ProspectItem;
        client: { id: number; reference: string; display_name: string };
      }>(`/prospects/${p.id}/convert`, {
        method: "POST",
        body: JSON.stringify({ target_category: convertCategory }),
      });
      setNotice(
        locale === "fr"
          ? `Prospect converti en client ${res.client.reference} !`
          : `Prospect converted to client ${res.client.reference}!`,
      );
      await loadProspects();
      await openDetail(p.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setConverting(false);
    }
  }

  async function handleArchive(p: ProspectItem) {
    if (!window.confirm(locale === "fr" ? "Archiver ce prospect ?" : "Archive this prospect?")) {
      return;
    }
    try {
      await apiFetch(`/prospects/${p.id}/archive`, {
        method: "POST",
        body: JSON.stringify({ reason: "Archivé depuis l'interface" }),
      });
      if (selected?.id === p.id) setSelected(null);
      await loadProspects();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    }
  }

  const rows = data?.data ?? [];
  const districts = getDistrictsForCity(fCity);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              {t("prospects.title")}
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {t("prospects.subtitle")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-gray-200 bg-white p-1 dark:border-gray-700 dark:bg-gray-900">
              <button
                type="button"
                onClick={() => setView("list")}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium",
                  view === "list"
                    ? "bg-brand-600 text-white"
                    : "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800",
                )}
              >
                <List className="h-3.5 w-3.5" />
                {t("prospects.listView")}
              </button>
              <button
                type="button"
                onClick={() => setView("kanban")}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium",
                  view === "kanban"
                    ? "bg-brand-600 text-white"
                    : "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800",
                )}
              >
                <Columns3 className="h-3.5 w-3.5" />
                {t("prospects.kanbanView")}
              </button>
            </div>
            <Button onClick={openCreate} className="gap-1.5">
              <Plus className="h-4 w-4" />
              {t("prospects.newProspect")}
            </Button>
          </div>
        </div>

        {error && <Alert variant="error">{error}</Alert>}
        {notice && <Alert variant="success">{notice}</Alert>}

        {/* KPIs */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
            <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
              {locale === "fr" ? "Total prospects" : "Total prospects"}
            </p>
            <p className="mt-2 text-2xl font-bold text-gray-900 dark:text-white">
              {data?.stats.total ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
            <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
              {locale === "fr" ? "Pipeline estimé" : "Estimated pipeline"}
            </p>
            <p className="mt-2 font-mono text-2xl font-bold text-brand-700 dark:text-brand-400">
              {formatXaf(data?.stats.pipeline_xaf ?? 0)}
            </p>
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
            <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
              {locale === "fr" ? "En négociation" : "In negotiation"}
            </p>
            <p className="mt-2 text-2xl font-bold text-warning-600">
              {data?.stats.negotiation ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
            <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
              {locale === "fr" ? "Taux de conversion" : "Conversion rate"}
            </p>
            <p className="mt-2 text-2xl font-bold text-success-600">
              {data?.stats.conversion_rate ?? 0}%
              <span className="ml-2 text-xs font-normal text-gray-400">
                ({data?.stats.converted ?? 0} {locale === "fr" ? "converti(s)" : "converted"})
              </span>
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="grid gap-3 rounded-2xl border border-gray-100 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6 dark:border-gray-800 dark:bg-gray-900">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-gray-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                locale === "fr"
                  ? "Rechercher réf, nom, tél, ville..."
                  : "Search ref, name, phone, city..."
              }
              className="pl-9"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
          >
            <option value="">{locale === "fr" ? "Tous statuts" : "All statuses"}</option>
            {STATUS_ORDER.map((st) => (
              <option key={st} value={st}>
                {locale === "fr" ? STATUS_META[st].fr : STATUS_META[st].en}
              </option>
            ))}
          </select>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
          >
            <option value="">{locale === "fr" ? "Toutes origines" : "All sources"}</option>
            {(Object.keys(SOURCE_LABELS) as ProspectSource[]).map((s) => (
              <option key={s} value={s}>
                {locale === "fr" ? SOURCE_LABELS[s].fr : SOURCE_LABELS[s].en}
              </option>
            ))}
          </select>
          <select
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            className="h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
          >
            <option value="">{locale === "fr" ? "Toutes zones" : "All zones"}</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name} ({z.city})
              </option>
            ))}
          </select>
          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
          >
            <option value="">{locale === "fr" ? "Tous commerciaux" : "All reps"}</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          {events.length > 0 && (
            <select
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value)}
              className="h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm sm:col-span-2 lg:col-span-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
            >
              <option value="">
                {locale === "fr" ? "Tous événements d'origine" : "All origin events"}
              </option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.reference} — {ev.title}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Content */}
        {loading ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900">
            {t("common.loading")}
          </div>
        ) : view === "list" ? (
          <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="border-b border-gray-100 bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:bg-gray-800/50">
                  <tr>
                    <th className="px-4 py-3">{locale === "fr" ? "Prospect" : "Prospect"}</th>
                    <th className="px-4 py-3">{locale === "fr" ? "Origine / Zone" : "Source / Zone"}</th>
                    <th className="px-4 py-3">{locale === "fr" ? "Budget" : "Budget"}</th>
                    <th className="px-4 py-3">{locale === "fr" ? "Commercial" : "Sales rep"}</th>
                    <th className="px-4 py-3">{locale === "fr" ? "Statut" : "Status"}</th>
                    <th className="px-4 py-3 text-right">{locale === "fr" ? "Actions" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-gray-500">
                        <Target className="mx-auto mb-2 h-8 w-8 text-gray-300" />
                        {locale === "fr" ? "Aucun prospect trouvé." : "No prospects found."}
                      </td>
                    </tr>
                  ) : (
                    rows.map((p) => {
                      const meta = STATUS_META[p.status];
                      return (
                        <tr
                          key={p.id}
                          className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40"
                        >
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => void openDetail(p.id)}
                              className="text-left"
                            >
                              <div className="font-semibold text-gray-900 hover:text-brand-700 dark:text-white">
                                {p.display_name}
                              </div>
                              <div className="text-xs text-gray-500">
                                {p.reference} · {p.phone ?? p.email ?? "—"}
                              </div>
                            </button>
                          </td>
                          <td className="px-4 py-3 text-xs text-gray-600 dark:text-gray-300">
                            <div>
                              {locale === "fr"
                                ? SOURCE_LABELS[p.source].fr
                                : SOURCE_LABELS[p.source].en}
                            </div>
                            <div className="text-gray-400">
                              {p.zone?.name ?? p.event?.title ?? p.city ?? "—"}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-gray-900 dark:text-white">
                            {formatXaf(p.budget_xaf)}
                            <div className="font-sans text-[11px] font-normal text-gray-400">
                              {locale === "fr"
                                ? INTEREST_LABELS[p.interest_type].fr
                                : INTEREST_LABELS[p.interest_type].en}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-gray-600 dark:text-gray-300">
                            {p.assignee?.name ?? "—"}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={meta.tone}>
                              {locale === "fr" ? meta.fr : meta.en}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => void openDetail(p.id)}
                              >
                                {locale === "fr" ? "Ouvrir" : "Open"}
                              </Button>
                              {!p.archived && (
                                <button
                                  type="button"
                                  onClick={() => void handleArchive(p)}
                                  className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-error-600 dark:hover:bg-gray-800"
                                  title={locale === "fr" ? "Archiver" : "Archive"}
                                >
                                  <Archive className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto pb-2">
            <div className="grid min-w-[1260px] grid-cols-7 gap-3">
              {STATUS_ORDER.map((st) => {
                const colRows = rows.filter((r) => r.status === st);
                const meta = STATUS_META[st];
                return (
                  <div
                    key={st}
                    className="flex flex-col rounded-2xl border border-gray-100 bg-gray-50/70 p-3 dark:border-gray-800 dark:bg-gray-900/60"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wide text-gray-700 dark:text-gray-200">
                        {locale === "fr" ? meta.fr : meta.en}
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                        {colRows.length}
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      {colRows.map((p) => (
                        <div
                          key={p.id}
                          onClick={() => void openDetail(p.id)}
                          className="cursor-pointer rounded-xl border border-gray-200 bg-white p-3 shadow-xs transition hover:border-brand-400 dark:border-gray-700 dark:bg-gray-800"
                        >
                          <div className="text-xs font-semibold text-gray-900 dark:text-white">
                            {p.display_name}
                          </div>
                          <div className="mt-1 font-mono text-[11px] font-semibold text-brand-700 dark:text-brand-300">
                            {formatXaf(p.budget_xaf)}
                          </div>
                          <div className="mt-1 truncate text-[11px] text-gray-500">
                            {p.zone?.name ?? p.city ?? "—"}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl dark:bg-gray-900">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                {editingId
                  ? locale === "fr"
                    ? "Modifier le prospect"
                    : "Edit prospect"
                  : t("prospects.newProspect")}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Nom complet / Raison sociale *" : "Full name / Company *"}
                  </label>
                  <Input
                    required
                    value={fName}
                    onChange={(e) => setFName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Téléphone" : "Phone"}
                  </label>
                  <Input
                    value={fPhone}
                    onChange={(e) => setFPhone(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    Email
                  </label>
                  <Input
                    type="email"
                    value={fEmail}
                    onChange={(e) => setFEmail(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Ville" : "City"}
                  </label>
                  <select
                    value={fCity}
                    onChange={(e) => {
                      setFCity(e.target.value);
                      setFDistrict("");
                    }}
                    className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  >
                    {CAMEROON_CITY_NAMES.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Quartier" : "District"}
                  </label>
                  <select
                    value={fDistrict}
                    onChange={(e) => setFDistrict(e.target.value)}
                    className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  >
                    <option value="">
                      {locale === "fr" ? "— Sélectionner —" : "— Select —"}
                    </option>
                    {districts.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Origine" : "Source"}
                  </label>
                  <select
                    value={fSource}
                    onChange={(e) => setFSource(e.target.value as ProspectSource)}
                    className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  >
                    {(Object.keys(SOURCE_LABELS) as ProspectSource[]).map((s) => (
                      <option key={s} value={s}>
                        {locale === "fr" ? SOURCE_LABELS[s].fr : SOURCE_LABELS[s].en}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Type de besoin" : "Interest type"}
                  </label>
                  <select
                    value={fInterest}
                    onChange={(e) => setFInterest(e.target.value as ProspectInterestType)}
                    className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  >
                    {(Object.keys(INTEREST_LABELS) as ProspectInterestType[]).map((it) => (
                      <option key={it} value={it}>
                        {locale === "fr" ? INTEREST_LABELS[it].fr : INTEREST_LABELS[it].en}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Budget estimé (FCFA)" : "Estimated budget (XAF)"}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={fBudget}
                    onChange={(e) => setFBudget(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Commercial assigné" : "Assigned rep"}
                  </label>
                  <select
                    value={fAssignee}
                    onChange={(e) => setFAssignee(e.target.value)}
                    className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  >
                    <option value="">{locale === "fr" ? "Moi-même" : "Myself"}</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Zone commerciale" : "Commercial zone"}
                  </label>
                  <select
                    value={fZone}
                    onChange={(e) => setFZone(e.target.value)}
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
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Événement d'origine" : "Origin event"}
                  </label>
                  <select
                    value={fEvent}
                    onChange={(e) => setFEvent(e.target.value)}
                    className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  >
                    <option value="">—</option>
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.reference} — {ev.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    {locale === "fr" ? "Bien d'intérêt" : "Property of interest"}
                  </label>
                  <select
                    value={fProperty}
                    onChange={(e) => setFProperty(e.target.value)}
                    className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  >
                    <option value="">—</option>
                    {properties.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.reference} — {pr.name} ({pr.city ?? "—"})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                    Notes
                  </label>
                  <textarea
                    rows={3}
                    value={fNotes}
                    onChange={(e) => setFNotes(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  {locale === "fr" ? "Annuler" : "Cancel"}
                </Button>
                <Button type="submit" isLoading={saving}>
                  {locale === "fr" ? "Enregistrer" : "Save"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="flex h-full w-full max-w-xl flex-col overflow-y-auto bg-white p-6 shadow-2xl dark:bg-gray-900">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                    {selected.display_name}
                  </h2>
                  <Badge variant={STATUS_META[selected.status].tone}>
                    {locale === "fr"
                      ? STATUS_META[selected.status].fr
                      : STATUS_META[selected.status].en}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  {selected.reference} · {selected.phone ?? "—"} · {selected.email ?? "—"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => openEdit(selected)}>
                {locale === "fr" ? "Modifier" : "Edit"}
              </Button>
              {selected.client && (
                <Link
                  href={`/${locale}/clients/${selected.client.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-success-50 px-3 py-1.5 text-xs font-semibold text-success-700 hover:bg-success-100"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  {selected.client.reference} — {selected.client.display_name}
                </Link>
              )}
            </div>

            {/* 1-click Conversion */}
            {selected.status !== "converted" && (
              <div className="mb-5 rounded-xl border border-brand-200 bg-brand-50/50 p-4 dark:border-brand-500/30 dark:bg-brand-500/10">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">
                  {t("prospects.convert")}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={convertCategory}
                    onChange={(e) => setConvertCategory(e.target.value as "buyer" | "tenant")}
                    className="h-9 rounded-lg border border-brand-200 bg-white px-3 text-xs dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  >
                    <option value="buyer">
                      {locale === "fr" ? "Acheteur (Vente)" : "Buyer (Sale)"}
                    </option>
                    <option value="tenant">
                      {locale === "fr" ? "Locataire (Bail)" : "Tenant (Lease)"}
                    </option>
                  </select>
                  <Button
                    size="sm"
                    isLoading={converting}
                    onClick={() => void handleConvert(selected)}
                    className="gap-1.5"
                  >
                    <ArrowRightCircle className="h-4 w-4" />
                    {t("prospects.convert")}
                  </Button>
                </div>
              </div>
            )}

            {/* Status Pipeline Buttons */}
            <div className="mb-5">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                {locale === "fr" ? "Pipeline commercial" : "Sales pipeline"}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {STATUS_ORDER.filter((s) => s !== "converted" && s !== "lost").map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => void handleStatusChange(selected, st)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs font-medium transition",
                      selected.status === st
                        ? "border-brand-600 bg-brand-600 text-white"
                        : "border-gray-200 bg-white text-gray-700 hover:border-brand-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200",
                    )}
                  >
                    {locale === "fr" ? STATUS_META[st].fr : STATUS_META[st].en}
                  </button>
                ))}
              </div>
              {selected.status !== "converted" && (
                <div className="mt-2 flex gap-2">
                  <Input
                    value={lostReason}
                    onChange={(e) => setLostReason(e.target.value)}
                    placeholder={
                      locale === "fr"
                        ? "Motif si perdu..."
                        : "Reason if lost..."
                    }
                    className="h-9 text-xs"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleStatusChange(selected, "lost", lostReason)}
                  >
                    {locale === "fr" ? "Marquer perdu" : "Mark lost"}
                  </Button>
                </div>
              )}
            </div>

            {/* Activity form */}
            <form onSubmit={handleAddActivity} className="mb-5 space-y-2 border-t border-gray-100 pt-4 dark:border-gray-800">
              <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                {locale === "fr" ? "Ajouter un échange / note" : "Add exchange / note"}
              </div>
              <div className="flex gap-2">
                <select
                  value={actType}
                  onChange={(e) =>
                    setActType(e.target.value as "note" | "call" | "email" | "visit")
                  }
                  className="h-9 rounded-lg border border-gray-300 bg-white px-2 text-xs dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                >
                  <option value="call">{locale === "fr" ? "Appel" : "Call"}</option>
                  <option value="visit">{locale === "fr" ? "Visite" : "Visit"}</option>
                  <option value="email">Email</option>
                  <option value="note">Note</option>
                </select>
                <Input
                  value={actContent}
                  onChange={(e) => setActContent(e.target.value)}
                  placeholder={locale === "fr" ? "Compte-rendu..." : "Summary..."}
                  className="h-9 text-xs"
                />
                <Button type="submit" size="sm" className="gap-1">
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  OK
                </Button>
              </div>
            </form>

            {/* Activity history */}
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                {locale === "fr" ? "Historique" : "History"}
              </div>
              {(selected.activities ?? []).map((a) => (
                <div
                  key={a.id}
                  className="rounded-lg border border-gray-100 bg-gray-50 p-3 text-xs dark:border-gray-800 dark:bg-gray-800/50"
                >
                  <div className="flex items-center justify-between text-[11px] text-gray-400">
                    <span className="font-semibold uppercase text-brand-700 dark:text-brand-300">
                      {a.type}
                    </span>
                    <span>
                      {a.author_name ?? "—"} ·{" "}
                      {a.occurred_at ? new Date(a.occurred_at).toLocaleString(locale) : ""}
                    </span>
                  </div>
                  <p className="mt-1 text-gray-700 dark:text-gray-200">{a.content}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
