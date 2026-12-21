"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Save, Search, Shield } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, ApiError, type RoleInfo } from "@/lib/api";

const GROUP_LABELS: Record<string, { fr: string; en: string }> = {
  properties: { fr: "Patrimoine & Biens", en: "Portfolio & Properties" },
  clients: { fr: "Clients / Tiers", en: "Clients / Parties" },
  projects: { fr: "Projets & Tâches", en: "Projects & Tasks" },
  contract_templates: { fr: "Modèles de contrats", en: "Contract Templates" },
  contracts: { fr: "Contrats & Avenants", en: "Contracts & Amendments" },
  documents: { fr: "Documents & GED", en: "Documents & DMS" },
  accounts: { fr: "Comptes & Caisses", en: "Accounts & Cashboxes" },
  categories: { fr: "Catégories financières", en: "Financial Categories" },
  transactions: { fr: "Écritures & Trésorerie", en: "Transactions & Treasury" },
  fiscal_periods: { fr: "Clôtures fiscales", en: "Fiscal Periods" },
  mandants: { fr: "Fonds mandants & CRG", en: "Owner Funds & CRG" },
  maintenance: { fr: "Maintenance / SAV", en: "Maintenance / Support" },
  events: { fr: "Événements terrain", en: "Field Events" },
  zones: { fr: "Zones commerciales", en: "Commercial Zones" },
  prospects: { fr: "Prospects / Pipeline", en: "Prospects / Pipeline" },
  map: { fr: "Cartographie", en: "Map" },
  reports: { fr: "Rapports", en: "Reports" },
  attendance: { fr: "Pointage quotidien", en: "Daily Attendance" },
  quotes: { fr: "Devis", en: "Quotes" },
  invoices: { fr: "Factures", en: "Invoices" },
  land_registry: { fr: "Registre foncier", en: "Land Registry" },
  dashboard: { fr: "Tableaux de bord", en: "Dashboards" },
  users: { fr: "Utilisateurs", en: "Users" },
  roles: { fr: "Rôles & Permissions", en: "Roles & Permissions" },
  settings: { fr: "Paramètres généraux", en: "General Settings" },
  audit: { fr: "Journal d'audit", en: "Audit Log" },
};

const ACTION_LABELS: Record<string, { fr: string; en: string }> = {
  view: { fr: "Consulter", en: "View" },
  view_assigned: { fr: "Consulter (assignés)", en: "View (assigned)" },
  create: { fr: "Créer", en: "Create" },
  create_assigned: { fr: "Créer (assignés)", en: "Create (assigned)" },
  create_draft: { fr: "Créer (brouillon)", en: "Create (draft)" },
  create_rent: { fr: "Saisir loyer", en: "Record rent" },
  request_expense: { fr: "Demander dépense", en: "Request expense" },
  update: { fr: "Modifier", en: "Update" },
  update_assigned: { fr: "Modifier (assignés)", en: "Update (assigned)" },
  validate: { fr: "Valider", en: "Validate" },
  archive: { fr: "Archiver", en: "Archive" },
  restore: { fr: "Restaurer", en: "Restore" },
  reopen: { fr: "Rouvrir", en: "Reopen" },
  reset_2fa: { fr: "Réinitialiser 2FA", en: "Reset 2FA" },
  manage: { fr: "Gérer", en: "Manage" },
  convert: { fr: "Convertir", en: "Convert" },
  check_in: { fr: "Pointer arrivée/départ", en: "Check in/out" },
  global: { fr: "Global", en: "Global" },
  financial: { fr: "Financier", en: "Financial" },
  rental: { fr: "Locatif", en: "Rental" },
  projects_assigned: { fr: "Projets assignés", en: "Assigned projects" },
  crm: { fr: "CRM / Commercial", en: "CRM / Sales" },
  limited: { fr: "Limité", en: "Limited" },
};

export function RolesTab() {
  const t = useTranslations();
  const locale = useLocale() === "en" ? "en" : "fr";
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canManage = hasPermission("roles.manage");

  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [draftPerms, setDraftPerms] = useState<Record<number, string[]>>({});
  const [feedback, setFeedback] = useState<{
    variant: "success" | "error";
    message: string;
  } | null>(null);

  const { data, isLoading } = useQuery<{
    roles: RoleInfo[];
    permissions: string[];
  }>({
    queryKey: ["roles"],
    queryFn: () => apiFetch("/roles"),
  });

  const roles = data?.roles ?? [];
  const allPermissions = useMemo(() => data?.permissions ?? [], [data?.permissions]);
  const selectedRole =
    roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null;

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<string, string[]>();
    for (const perm of allPermissions) {
      const [prefix, ...rest] = perm.split(".");
      const action = rest.join(".");
      const gLabel = GROUP_LABELS[prefix]?.[locale] ?? prefix;
      const aLabel = ACTION_LABELS[action]?.[locale] ?? action;
      if (
        q &&
        !perm.toLowerCase().includes(q) &&
        !gLabel.toLowerCase().includes(q) &&
        !aLabel.toLowerCase().includes(q)
      ) {
        continue;
      }
      const arr = map.get(prefix) ?? [];
      arr.push(perm);
      map.set(prefix, arr);
    }
    return Array.from(map.entries());
  }, [allPermissions, search, locale]);

  const activePerms = selectedRole
    ? (draftPerms[selectedRole.id] ?? selectedRole.permissions)
    : [];

  const isDirty = Boolean(
    selectedRole && selectedRole.id in draftPerms,
  );

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!selectedRole) throw new Error("No role selected");
      return apiFetch(`/roles/${selectedRole.id}/permissions`, {
        method: "PUT",
        body: JSON.stringify({ permissions: activePerms }),
      });
    },
    onSuccess: async () => {
      if (selectedRole) {
        setDraftPerms((prev) => {
          const copy = { ...prev };
          delete copy[selectedRole.id];
          return copy;
        });
      }
      setFeedback({
        variant: "success",
        message:
          locale === "fr"
            ? "Permissions enregistrées avec succès."
            : "Permissions saved successfully.",
      });
      await queryClient.invalidateQueries({ queryKey: ["roles"] });
    },
    onError: (err) => {
      setFeedback({
        variant: "error",
        message: err instanceof ApiError ? err.message : t("common.offline"),
      });
    },
  });

  const togglePerm = (perm: string) => {
    if (!selectedRole || !canManage) return;
    setFeedback(null);
    setDraftPerms((prev) => {
      const current = prev[selectedRole.id] ?? selectedRole.permissions;
      const next = current.includes(perm)
        ? current.filter((p) => p !== perm)
        : [...current, perm];
      return { ...prev, [selectedRole.id]: next };
    });
  };

  const setGroupPerms = (perms: string[], enable: boolean) => {
    if (!selectedRole || !canManage) return;
    setFeedback(null);
    setDraftPerms((prev) => {
      const current = new Set(prev[selectedRole.id] ?? selectedRole.permissions);
      for (const p of perms) {
        if (enable) current.add(p);
        else current.delete(p);
      }
      return { ...prev, [selectedRole.id]: Array.from(current) };
    });
  };

  const expandAll = (open: boolean) => {
    const next: Record<string, boolean> = {};
    for (const [group] of grouped) next[group] = open;
    setExpanded(next);
  };

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-gray-100 bg-white py-12 text-center text-sm text-gray-400 dark:border-gray-800 dark:bg-gray-900">
        {t("common.loading")}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-brand-600 dark:text-brand-400" />
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
            {t("admin.rolesTitle")}
          </h2>
        </div>
        <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
          {t("admin.rolesDesc")}
        </p>
      </div>

      {feedback && <Alert variant={feedback.variant}>{feedback.message}</Alert>}

      {/* PEKEGNO 2-column roles & permissions layout */}
      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        {/* Left: Role selector list */}
        <div className="rounded-2xl border border-gray-100 bg-white p-2 dark:border-gray-800 dark:bg-gray-900">
          <div className="space-y-1">
            {roles.map((role) => {
              const active = selectedRole?.id === role.id;
              const count = (draftPerms[role.id] ?? role.permissions).length;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => {
                    setSelectedRoleId(role.id);
                    setFeedback(null);
                  }}
                  className={`w-full rounded-xl px-3.5 py-3 text-left transition ${
                    active
                      ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                      : "text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800"
                  }`}
                >
                  <p className="text-sm font-semibold">{role.labels[locale]}</p>
                  <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                    {count}/{allPermissions.length} permissions
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Selected role + permission accordions */}
        {selectedRole && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                    {selectedRole.labels[locale]}
                  </h3>
                  {selectedRole.two_factor_required && (
                    <Badge variant="warning">2FA</Badge>
                  )}
                </div>
                <p className="mt-0.5 font-mono text-xs text-gray-400">
                  {selectedRole.name} • {activePerms.length}/{allPermissions.length} permissions
                </p>
              </div>
              {canManage && isDirty && (
                <Button
                  size="sm"
                  onClick={() => saveMutation.mutate()}
                  isLoading={saveMutation.isPending}
                  className="gap-1.5"
                >
                  <Save className="h-4 w-4" />
                  {locale === "fr" ? "Enregistrer" : "Save"}
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative min-w-[240px] flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    locale === "fr"
                      ? "Rechercher une permission..."
                      : "Search a permission..."
                  }
                  className="bg-white pl-10 dark:bg-gray-900"
                />
              </div>
              <div className="flex items-center gap-3 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => expandAll(true)}
                  className="text-brand-600 hover:underline dark:text-brand-400"
                >
                  {locale === "fr" ? "Tout déplier" : "Expand all"}
                </button>
                <button
                  type="button"
                  onClick={() => expandAll(false)}
                  className="text-gray-500 hover:underline dark:text-gray-400"
                >
                  {locale === "fr" ? "Tout replier" : "Collapse all"}
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {grouped.map(([group, perms], idx) => {
                const isOpen = expanded[group] ?? idx === 0;
                const enabledCount = perms.filter((p) =>
                  activePerms.includes(p),
                ).length;

                return (
                  <div
                    key={group}
                    className={`overflow-hidden rounded-2xl border bg-white dark:bg-gray-900 ${
                      isOpen
                        ? "border-gray-300 dark:border-gray-600"
                        : "border-gray-100 dark:border-gray-800"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpanded((prev) => ({ ...prev, [group]: !isOpen }))
                      }
                      className="flex w-full items-center justify-between px-5 py-3.5 text-left transition hover:bg-gray-50/70 dark:hover:bg-gray-800/40"
                    >
                      <div className="flex items-center gap-2.5">
                        {isOpen ? (
                          <ChevronDown className="h-4 w-4 text-gray-500" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-gray-500" />
                        )}
                        <span className="text-sm font-semibold text-gray-900 dark:text-white">
                          {GROUP_LABELS[group]?.[locale] ?? group}
                        </span>
                      </div>
                      <Badge
                        variant={
                          enabledCount === perms.length
                            ? "success"
                            : enabledCount > 0
                              ? "brand"
                              : "neutral"
                        }
                      >
                        {enabledCount}/{perms.length}
                      </Badge>
                    </button>

                    {isOpen && (
                      <div className="border-t border-gray-100 px-5 py-4 dark:border-gray-800">
                        {canManage && (
                          <div className="mb-3 flex justify-end gap-3 text-xs font-medium">
                            <button
                              type="button"
                              onClick={() => setGroupPerms(perms, true)}
                              className="text-brand-600 hover:underline dark:text-brand-400"
                            >
                              {locale === "fr" ? "Tout activer" : "Enable all"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setGroupPerms(perms, false)}
                              className="text-gray-500 hover:underline dark:text-gray-400"
                            >
                              {locale === "fr" ? "Tout désactiver" : "Disable all"}
                            </button>
                          </div>
                        )}
                        <div className="grid gap-3 sm:grid-cols-2">
                          {perms.map((perm) => {
                            const action = perm.split(".").slice(1).join(".");
                            const checked = activePerms.includes(perm);
                            return (
                              <label
                                key={perm}
                                className={`flex items-center gap-2.5 text-sm ${
                                  canManage ? "cursor-pointer" : "cursor-default"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  disabled={!canManage}
                                  checked={checked}
                                  onChange={() => togglePerm(perm)}
                                  className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                                />
                                <span className="text-gray-700 dark:text-gray-300">
                                  {ACTION_LABELS[action]?.[locale] ?? action}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
