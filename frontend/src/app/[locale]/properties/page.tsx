"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Building2,
  FolderTree,
  Hammer,
  Home,
  KeyRound,
  LayoutGrid,
  List,
  MapPin,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import {
  apiFetch,
  ApiError,
  PropertyItem,
  PropertyListResponse,
} from "@/lib/api";
import {
  formatXaf,
  PROPERTY_STATUSES,
  PROPERTY_TYPES,
  PropertyFormModal,
  PropertyStatusBadge,
} from "@/components/properties/property-helpers";

type ViewMode = "table" | "grid" | "tree";

export default function PropertiesPage() {
  const t = useTranslations("properties");
  const locale = useLocale();
  const { hasPermission } = useAuth();
  const canCreate = hasPermission("properties.create");
  const canArchive = hasPermission("properties.archive");

  const [view, setView] = useState<ViewMode>("table");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [ownershipFilter, setOwnershipFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [list, setList] = useState<PropertyListResponse | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [defaultParentId, setDefaultParentId] = useState<number | null>(null);

  const loadProperties = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ per_page: "50" });
    if (search.trim()) params.set("search", search.trim());
    if (typeFilter) params.set("property_type", typeFilter);
    if (statusFilter) params.set("status", statusFilter);
    if (ownershipFilter) params.set("ownership_type", ownershipFilter);

    try {
      const data = await apiFetch<PropertyListResponse>(`/properties?${params.toString()}`);
      setList(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur de chargement.");
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, statusFilter, ownershipFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadProperties();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadProperties]);

  const items = list?.data ?? [];
  const stats = list?.stats ?? {
    total: 0,
    available: 0,
    rented: 0,
    for_sale: 0,
    under_construction: 0,
    maintenance: 0,
  };

  const openCreate = (parentId: number | null = null) => {
    setDefaultParentId(parentId);
    setModalOpen(true);
  };

  const roots = items.filter((p) => !p.parent_id || !items.some((x) => x.id === p.parent_id));
  const childrenMap = new Map<number, PropertyItem[]>();
  for (const p of items) {
    if (p.parent_id) {
      const arr = childrenMap.get(p.parent_id) ?? [];
      arr.push(p);
      childrenMap.set(p.parent_id, arr);
    }
  }

  async function handleArchiveProperty(p: PropertyItem) {
    const reason = window.prompt(
      locale === "fr"
        ? `Motif de suppression du bien ${p.reference} :`
        : `Reason for deleting property ${p.reference}:`,
      locale === "fr" ? "Suppression par l'administrateur" : "Deleted by administrator",
    );
    if (!reason || reason.trim().length < 3) return;
    try {
      await apiFetch(`/properties/${p.id}/archive`, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      void loadProperties();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la suppression.");
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{t("title")}</h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("subtitle")}</p>
          </div>
          {canCreate && (
            <Button onClick={() => openCreate(null)} className="gap-2 self-start sm:self-auto">
              <Plus className="h-4 w-4" />
              {t("newProperty")}
            </Button>
          )}
        </div>

        {/* KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: t("statsTotal"),
              value: stats.total,
              icon: Building2,
              tone: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300",
            },
            {
              label: t("statsAvailable"),
              value: stats.available,
              icon: Home,
              tone: "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500",
            },
            {
              label: t("statsRented"),
              value: stats.rented,
              icon: KeyRound,
              tone: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200",
            },
            {
              label: t("statsMaintenance"),
              value: stats.under_construction + stats.maintenance,
              icon: Hammer,
              tone: "bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-warning-500",
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div
                key={kpi.label}
                className="flex items-center justify-between rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
              >
                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">{kpi.label}</p>
                  <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">
                    {kpi.value}
                  </p>
                </div>
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${kpi.tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            );
          })}
        </div>

        {/* Filters & View Switcher */}
        <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("searchPlaceholder")}
                  className="pl-10"
                />
              </div>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-11 rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-800 focus:border-brand-400 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              >
                <option value="">{t("allTypes")}</option>
                {PROPERTY_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {t(`types.${pt}`)}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-11 rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-800 focus:border-brand-400 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              >
                <option value="">{t("allStatuses")}</option>
                {PROPERTY_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {t(`statuses.${st}`)}
                  </option>
                ))}
              </select>

              <select
                value={ownershipFilter}
                onChange={(e) => setOwnershipFilter(e.target.value)}
                className="h-11 rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-800 focus:border-brand-400 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              >
                <option value="">{t("allOwnership")}</option>
                <option value="own">{t("own")}</option>
                <option value="mandate">{t("mandate")}</option>
              </select>
            </div>

            <div className="inline-flex rounded-xl border border-gray-200 bg-gray-50 p-1 dark:border-gray-800 dark:bg-gray-950">
              {(
                [
                  { key: "table", icon: List, label: t("tableView") },
                  { key: "grid", icon: LayoutGrid, label: t("gridView") },
                  { key: "tree", icon: FolderTree, label: t("treeView") },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = view === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setView(tab.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? "bg-white text-brand-700 shadow-xs dark:bg-gray-900 dark:text-brand-300"
                        : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        {/* Content */}
        {loading ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-12 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900">
            {locale === "fr" ? "Chargement du patrimoine..." : "Loading properties..."}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-12 text-center dark:border-gray-800 dark:bg-gray-900">
            <Building2 className="mx-auto h-10 w-10 text-gray-300 dark:text-gray-600" />
            <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">{t("empty")}</p>
            {canCreate && (
              <Button onClick={() => openCreate(null)} className="mt-4 gap-2">
                <Plus className="h-4 w-4" />
                {t("newProperty")}
              </Button>
            )}
          </div>
        ) : view === "table" ? (
          <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-100 bg-gray-50/70 text-xs font-medium uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:bg-gray-950/50 dark:text-gray-400">
                  <tr>
                    <th className="px-5 py-3.5">{locale === "fr" ? "Référence" : "Reference"}</th>
                    <th className="px-5 py-3.5">{locale === "fr" ? "Bien" : "Property"}</th>
                    <th className="px-5 py-3.5">{locale === "fr" ? "Type" : "Type"}</th>
                    <th className="px-5 py-3.5">{locale === "fr" ? "Localisation" : "Location"}</th>
                    <th className="px-5 py-3.5">{locale === "fr" ? "Surface" : "Area"}</th>
                    <th className="px-5 py-3.5">{locale === "fr" ? "Loyer réf." : "Ref. rent"}</th>
                    <th className="px-5 py-3.5">{locale === "fr" ? "Statut" : "Status"}</th>
                    {canArchive && (
                      <th className="px-5 py-3.5 text-right">
                        {locale === "fr" ? "Actions" : "Actions"}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {items.map((p) => (
                    <tr
                      key={p.id}
                      className="transition hover:bg-gray-50/70 dark:hover:bg-gray-800/40"
                    >
                      <td className="px-5 py-3.5 font-mono text-xs font-medium text-brand-700 dark:text-brand-300">
                        <Link href={`/${locale}/properties/${p.id}`} className="hover:underline">
                          {p.reference}
                        </Link>
                      </td>
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/${locale}/properties/${p.id}`}
                          className="font-medium text-gray-900 hover:text-brand-600 dark:text-white dark:hover:text-brand-300"
                        >
                          {p.name}
                        </Link>
                        {p.parent && (
                          <p className="text-xs text-gray-400">
                            ↳ {p.parent.name}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-gray-600 dark:text-gray-300">
                        {t(`types.${p.property_type}`)}
                      </td>
                      <td className="px-5 py-3.5 text-gray-600 dark:text-gray-300">
                        {[p.city, p.neighborhood].filter(Boolean).join(" • ")}
                      </td>
                      <td className="px-5 py-3.5 text-gray-600 dark:text-gray-300">
                        {p.area_sqm ? `${p.area_sqm} m²` : "—"}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-gray-900 dark:text-white">
                        {formatXaf(p.reference_rent_xaf)}
                      </td>
                      <td className="px-5 py-3.5">
                        <PropertyStatusBadge status={p.status} />
                      </td>
                      {canArchive && (
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => void handleArchiveProperty(p)}
                            title={locale === "fr" ? "Supprimer" : "Delete"}
                            className="inline-flex items-center justify-center rounded-lg border border-gray-200 p-1.5 text-error-600 hover:bg-error-50 dark:border-gray-700 dark:hover:bg-error-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : view === "grid" ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((p) => (
              <Link
                key={p.id}
                href={`/${locale}/properties/${p.id}`}
                className="group overflow-hidden rounded-2xl border border-gray-100 bg-white transition hover:border-brand-200 hover:shadow-sm dark:border-gray-800 dark:bg-gray-900 dark:hover:border-brand-500/40"
              >
                <div className="relative h-40 bg-gray-100 dark:bg-gray-800">
                  {p.primary_photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.primary_photo_url}
                      alt={p.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-gray-300 dark:text-gray-600">
                      <Building2 className="h-12 w-12" />
                    </div>
                  )}
                  <div className="absolute right-3 top-3">
                    <PropertyStatusBadge status={p.status} />
                  </div>
                </div>
                <div className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-brand-700 dark:text-brand-300">
                      {p.reference}
                    </span>
                    <Badge variant="neutral">
                      {p.ownership_type === "own" ? t("own") : t("mandate")}
                    </Badge>
                  </div>
                  <h3 className="mt-1.5 font-semibold text-gray-900 group-hover:text-brand-600 dark:text-white dark:group-hover:text-brand-300">
                    {p.name}
                  </h3>
                  <p className="mt-1 flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
                    <MapPin className="h-3.5 w-3.5" />
                    {[p.city, p.neighborhood].filter(Boolean).join(" • ")}
                  </p>
                  <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3 text-xs dark:border-gray-800">
                    <span className="text-gray-500 dark:text-gray-400">
                      {t(`types.${p.property_type}`)}
                      {p.area_sqm ? ` · ${p.area_sqm} m²` : ""}
                    </span>
                    <span className="font-semibold text-gray-900 dark:text-white">
                      {formatXaf(p.reference_rent_xaf ?? p.reference_sale_price_xaf)}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {roots.map((root) => (
              <TreeNodeCard
                key={root.id}
                node={root}
                childrenMap={childrenMap}
                locale={locale}
                canCreate={canCreate}
                onAddChild={(id) => openCreate(id)}
              />
            ))}
          </div>
        )}
      </div>

      <PropertyFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={() => void loadProperties()}
        defaultParentId={defaultParentId}
        parentOptions={items.map((p) => ({
          id: p.id,
          reference: p.reference,
          name: p.name,
        }))}
        locale={locale}
      />
    </AppShell>
  );
}

function TreeNodeCard({
  node,
  childrenMap,
  locale,
  canCreate,
  onAddChild,
  depth = 0,
}: {
  node: PropertyItem;
  childrenMap: Map<number, PropertyItem[]>;
  locale: string;
  canCreate: boolean;
  onAddChild: (parentId: number) => void;
  depth?: number;
}) {
  const t = useTranslations("properties");
  const children = childrenMap.get(node.id) ?? [];

  return (
    <div className={depth > 0 ? "ml-6 border-l-2 border-gray-200 pl-4 dark:border-gray-800" : ""}>
      <div className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-gray-900">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-medium text-brand-700 dark:text-brand-300">
                {node.reference}
              </span>
              <PropertyStatusBadge status={node.status} />
            </div>
            <Link
              href={`/${locale}/properties/${node.id}`}
              className="mt-0.5 block font-semibold text-gray-900 hover:text-brand-600 dark:text-white dark:hover:text-brand-300"
            >
              {node.name}
            </Link>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {t(`types.${node.property_type}`)} · {[node.city, node.neighborhood].filter(Boolean).join(" • ")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canCreate && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onAddChild(node.id)}
              className="gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              {t("addUnit")}
            </Button>
          )}
          <Link href={`/${locale}/properties/${node.id}`}>
            <Button variant="ghost" size="sm">
              {locale === "fr" ? "Ouvrir" : "Open"}
            </Button>
          </Link>
        </div>
      </div>

      {children.length > 0 && (
        <div className="mt-2 space-y-2">
          {children.map((child) => (
            <TreeNodeCard
              key={child.id}
              node={child}
              childrenMap={childrenMap}
              locale={locale}
              canCreate={canCreate}
              onAddChild={onAddChild}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}
