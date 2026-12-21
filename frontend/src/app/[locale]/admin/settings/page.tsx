"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Save, Upload, X } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { UsersTab } from "@/components/settings/users-tab";
import { RolesTab } from "@/components/settings/roles-tab";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, ApiError, ensureCsrfCookie } from "@/lib/api";

type Tab = "general" | "branding" | "taxation" | "users" | "roles";

interface SettingsResponse {
  settings: Record<string, unknown>;
  assets: { logo_url: string | null; stamp_url: string | null };
}

interface TaxRateItem {
  id: number;
  tax_type: "vat" | "withholding";
  label_fr: string;
  label_en: string;
  rate_bps: number;
  percentage: string;
  effective_from: string;
  effective_to: string | null;
  applies_to: string;
  notes: string | null;
  is_active: boolean;
}

interface TaxRatesResponse {
  data: TaxRateItem[];
  active_today: {
    vat: { percentage: string; effective_from: string } | null;
    withholding: { percentage: string; effective_from: string } | null;
  };
}

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";

function readXsrf(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(^| )XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[2]) : null;
}

export default function AdminSettingsPage() {
  const t = useTranslations();
  const locale = useLocale() === "en" ? "en" : "fr";
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canManage = hasPermission("settings.manage");
  const canViewUsers = hasPermission("users.view");
  const canViewRoles = hasPermission("roles.view");

  const [activeTab, setActiveTab] = useState<Tab>("general");
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [feedback, setFeedback] = useState<{
    variant: "success" | "error";
    message: string;
  } | null>(null);
  const [showAddTax, setShowAddTax] = useState(false);
  const [taxForm, setTaxForm] = useState({
    tax_type: "vat" as "vat" | "withholding",
    label_fr: "",
    label_en: "",
    rate_percent: "19.25",
    effective_from: new Date().toISOString().slice(0, 10),
    effective_to: "",
    applies_to: "commercial_lease",
    notes: "",
  });

  const { data: settingsData, isLoading: loadingSettings } =
    useQuery<SettingsResponse>({
      queryKey: ["settings"],
      queryFn: () => apiFetch("/settings"),
    });

  const { data: taxData, isLoading: loadingTaxes } = useQuery<TaxRatesResponse>(
    {
      queryKey: ["tax-rates"],
      queryFn: () => apiFetch("/tax-rates"),
    },
  );

  const getValue = (key: string, fallback = ""): string => {
    const val = key in draft ? draft[key] : settingsData?.settings?.[key];
    if (val === null || val === undefined) return fallback;
    return String(val);
  };

  const getBool = (key: string): boolean => {
    const val = key in draft ? draft[key] : settingsData?.settings?.[key];
    return Boolean(val);
  };

  const setField = (key: string, value: unknown) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = Object.entries(draft).map(([key, value]) => ({
        key,
        value,
      }));
      return apiFetch<SettingsResponse>("/settings", {
        method: "PUT",
        body: JSON.stringify({ settings: payload }),
      });
    },
    onSuccess: async () => {
      setDraft({});
      setFeedback({ variant: "success", message: t("settings.saved") });
      await queryClient.invalidateQueries({ queryKey: ["settings"] });
    },
    onError: (err) => {
      setFeedback({
        variant: "error",
        message: err instanceof ApiError ? err.message : t("common.offline"),
      });
    },
  });

  const uploadAsset = async (
    asset: "logo" | "stamp",
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    try {
      if (!readXsrf()) {
        await ensureCsrfCookie();
      }
      const xsrf = readXsrf();
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`${API_BASE}/settings/assets/${asset}`, {
        method: "POST",
        credentials: "include",
        headers: {
          Accept: "application/json",
          ...(xsrf ? { "X-XSRF-TOKEN": xsrf } : {}),
        },
        body: formData,
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(body.message ?? `HTTP ${res.status}`);
      }
      setFeedback({
        variant: "success",
        message:
          locale === "fr"
            ? `${asset === "logo" ? "Logo" : "Cachet"} mis à jour.`
            : `${asset === "logo" ? "Logo" : "Stamp"} updated.`,
      });
      await queryClient.invalidateQueries({ queryKey: ["settings"] });
    } catch (err) {
      setFeedback({
        variant: "error",
        message: err instanceof Error ? err.message : t("common.offline"),
      });
    } finally {
      e.target.value = "";
    }
  };

  const addTaxMutation = useMutation({
    mutationFn: async () => {
      const rateBps = Math.round(Number(taxForm.rate_percent) * 100);
      return apiFetch("/tax-rates", {
        method: "POST",
        body: JSON.stringify({
          tax_type: taxForm.tax_type,
          label_fr: taxForm.label_fr,
          label_en: taxForm.label_en,
          rate_bps: rateBps,
          effective_from: taxForm.effective_from,
          effective_to: taxForm.effective_to || null,
          applies_to: taxForm.applies_to,
          notes: taxForm.notes || null,
        }),
      });
    },
    onSuccess: async () => {
      setShowAddTax(false);
      setFeedback({
        variant: "success",
        message:
          locale === "fr"
            ? "Taux fiscal ajouté avec succès."
            : "Tax rate added successfully.",
      });
      await queryClient.invalidateQueries({ queryKey: ["tax-rates"] });
    },
    onError: (err) => {
      setFeedback({
        variant: "error",
        message: err instanceof ApiError ? err.message : t("common.offline"),
      });
    },
  });

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (Object.keys(draft).length === 0) return;
    setFeedback(null);
    saveMutation.mutate();
  };

  const tabs: Array<{ id: Tab; label: string; show: boolean }> = [
    {
      id: "general",
      label: locale === "fr" ? "Général" : "General",
      show: true,
    },
    {
      id: "branding",
      label: locale === "fr" ? "Signature & cachet" : "Logo & stamp",
      show: true,
    },
    {
      id: "taxation",
      label: locale === "fr" ? "Fiscalité" : "Taxation",
      show: true,
    },
    {
      id: "users",
      label: locale === "fr" ? "Utilisateurs" : "Users",
      show: canViewUsers,
    },
    {
      id: "roles",
      label: locale === "fr" ? "Rôles & permissions" : "Roles & permissions",
      show: canViewRoles,
    },
  ];

  const isDirty = Object.keys(draft).length > 0;

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        {/* PEKEGNO Header */}
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            {locale === "fr" ? "Réglages" : "Settings"}
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {t("settings.subtitle")}
          </p>
        </div>

        {/* PEKEGNO horizontal pill tab bar */}
        <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white p-1.5 dark:border-gray-800 dark:bg-gray-900">
          <nav className="flex min-w-max items-center gap-1">
            {tabs
              .filter((tab) => tab.show)
              .map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setFeedback(null);
                    }}
                    className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-medium transition ${
                      active
                        ? "border border-gray-200 bg-white text-brand-700 shadow-xs dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-300"
                        : "border border-transparent text-gray-600 hover:bg-gray-50 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
          </nav>
        </div>

        {feedback && <Alert variant={feedback.variant}>{feedback.message}</Alert>}

        {/* TAB 1: GÉNÉRAL (stacked PEKEGNO white cards with uppercase section titles) */}
        {activeTab === "general" && (
          <form onSubmit={handleSave} className="space-y-5">
            {loadingSettings ? (
              <div className="rounded-2xl border border-gray-100 bg-white py-12 text-center text-sm text-gray-400 dark:border-gray-800 dark:bg-gray-900">
                {t("common.loading")}
              </div>
            ) : (
              <>
                <section className="rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
                  <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                    {locale === "fr" ? "Identité de l'entreprise" : "Company identity"}
                  </h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.companyName")}
                      </label>
                      <Input
                        disabled={!canManage}
                        value={getValue("company.name")}
                        onChange={(e) => setField("company.name", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.slogan")}
                      </label>
                      <Input
                        disabled={!canManage}
                        value={getValue("company.slogan")}
                        onChange={(e) => setField("company.slogan", e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.address")}
                      </label>
                      <Input
                        disabled={!canManage}
                        value={getValue("company.address")}
                        onChange={(e) => setField("company.address", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.rccm")}
                      </label>
                      <Input
                        disabled={!canManage}
                        value={getValue("company.rccm")}
                        onChange={(e) => setField("company.rccm", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.niu")}
                      </label>
                      <Input
                        disabled={!canManage}
                        value={getValue("company.niu")}
                        onChange={(e) => setField("company.niu", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.phone")}
                      </label>
                      <Input
                        disabled={!canManage}
                        value={getValue("company.phone")}
                        onChange={(e) => setField("company.phone", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.email")}
                      </label>
                      <Input
                        type="email"
                        disabled={!canManage}
                        value={getValue("company.email")}
                        onChange={(e) => setField("company.email", e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.legalRep")}
                      </label>
                      <Input
                        disabled={!canManage}
                        value={getValue("company.legal_representative")}
                        onChange={(e) =>
                          setField("company.legal_representative", e.target.value)
                        }
                      />
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
                  <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                    {locale === "fr" ? "Règles métier" : "Business rules"}
                  </h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.noticeDays")}
                      </label>
                      <Input
                        type="number"
                        disabled={!canManage}
                        value={getValue("business.default_notice_days", "60")}
                        onChange={(e) =>
                          setField("business.default_notice_days", Number(e.target.value))
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.graceDays")}
                      </label>
                      <Input
                        type="number"
                        disabled={!canManage}
                        value={getValue("business.grace_period_days", "5")}
                        onChange={(e) =>
                          setField("business.grace_period_days", Number(e.target.value))
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.latePenaltyBps")}
                      </label>
                      <Input
                        type="number"
                        disabled={!canManage}
                        value={getValue("business.late_penalty_bps", "500")}
                        onChange={(e) =>
                          setField("business.late_penalty_bps", Number(e.target.value))
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.managementFeeBps")}
                      </label>
                      <Input
                        type="number"
                        disabled={!canManage}
                        value={getValue("business.default_management_fee_bps", "1000")}
                        onChange={(e) =>
                          setField(
                            "business.default_management_fee_bps",
                            Number(e.target.value),
                          )
                        }
                      />
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
                  <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                    {locale === "fr" ? "Workflows & seuils" : "Workflows & thresholds"}
                  </h2>
                  <div className="space-y-4">
                    <div className="max-w-md">
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.validationThreshold")}
                      </label>
                      <Input
                        type="number"
                        disabled={!canManage}
                        value={getValue(
                          "workflow.double_validation_threshold_xaf",
                          "250000",
                        )}
                        onChange={(e) =>
                          setField(
                            "workflow.double_validation_threshold_xaf",
                            Number(e.target.value),
                          )
                        }
                      />
                    </div>
                    <label className="flex cursor-pointer items-center gap-2.5 text-sm text-gray-700 dark:text-gray-300">
                      <input
                        type="checkbox"
                        disabled={!canManage}
                        checked={getBool("workflow.require_dg_contract_validation")}
                        onChange={(e) =>
                          setField(
                            "workflow.require_dg_contract_validation",
                            e.target.checked,
                          )
                        }
                        className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                      />
                      {t("settings.requireContractDg")}
                    </label>
                    <label className="flex cursor-pointer items-center gap-2.5 text-sm text-gray-700 dark:text-gray-300">
                      <input
                        type="checkbox"
                        disabled={!canManage}
                        checked={getBool("workflow.require_dg_crg_validation")}
                        onChange={(e) =>
                          setField(
                            "workflow.require_dg_crg_validation",
                            e.target.checked,
                          )
                        }
                        className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                      />
                      {t("settings.requireCrgDg")}
                    </label>
                  </div>
                </section>

                <section className="rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
                  <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                    {locale === "fr" ? "Numérotation séquentielle (RG-01)" : "Sequential numbering (RG-01)"}
                  </h2>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.padding")}
                      </label>
                      <Input
                        type="number"
                        min={3}
                        max={8}
                        disabled={!canManage}
                        value={getValue("numbering.padding", "4")}
                        onChange={(e) =>
                          setField("numbering.padding", Number(e.target.value))
                        }
                      />
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
                  <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                    {locale === "fr" ? "Banques & Mobile Money" : "Banks & Mobile Money"}
                  </h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.bankName")}
                      </label>
                      <Input
                        disabled={!canManage}
                        value={getValue("banking.bank_name")}
                        onChange={(e) => setField("banking.bank_name", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.rib")}
                      </label>
                      <Input
                        disabled={!canManage}
                        value={getValue("banking.rib")}
                        onChange={(e) => setField("banking.rib", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.mtnMomo")}
                      </label>
                      <Input
                        disabled={!canManage}
                        value={getValue("banking.mtn_momo")}
                        onChange={(e) => setField("banking.mtn_momo", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t("settings.orangeMoney")}
                      </label>
                      <Input
                        disabled={!canManage}
                        value={getValue("banking.orange_money")}
                        onChange={(e) => setField("banking.orange_money", e.target.value)}
                      />
                    </div>
                  </div>
                </section>

                {canManage && (
                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      disabled={!isDirty}
                      isLoading={saveMutation.isPending}
                      className="gap-2"
                    >
                      <Save className="h-4 w-4" />
                      {locale === "fr"
                        ? "Enregistrer les modifications"
                        : "Save changes"}
                    </Button>
                  </div>
                )}
              </>
            )}
          </form>
        )}

        {/* TAB 2: SIGNATURE & CACHET */}
        {activeTab === "branding" && (
          <div className="grid gap-5 md:grid-cols-2">
            <section className="rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
              <h2 className="mb-1 text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                {locale === "fr" ? "Logo officiel HD" : "Official HD Logo"}
              </h2>
              <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">
                {locale === "fr"
                  ? "Affiché sur les contrats PDF, factures et quittances."
                  : "Displayed on PDF contracts, invoices and receipts."}
              </p>
              <div className="mb-4 flex h-40 items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/50">
                {settingsData?.assets?.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={settingsData.assets.logo_url}
                    alt="Logo"
                    className="max-h-32 object-contain"
                  />
                ) : (
                  <span className="text-xs text-gray-400">
                    {locale === "fr" ? "Aucun logo téléversé" : "No logo uploaded"}
                  </span>
                )}
              </div>
              {canManage && (
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800">
                  <Upload className="h-4 w-4" />
                  {locale === "fr" ? "Téléverser un logo" : "Upload logo"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void uploadAsset("logo", e)}
                    className="hidden"
                  />
                </label>
              )}
            </section>

            <section className="rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
              <h2 className="mb-1 text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                {locale === "fr" ? "Signature & cachet (PNG transparent)" : "Signature & stamp (transparent PNG)"}
              </h2>
              <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">
                {locale === "fr"
                  ? "Apposé automatiquement uniquement après validation DG (CA-04)."
                  : "Applied automatically only after DG approval (CA-04)."}
              </p>
              <div className="mb-4 flex h-40 items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/50">
                {settingsData?.assets?.stamp_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={settingsData.assets.stamp_url}
                    alt="Stamp"
                    className="max-h-32 object-contain"
                  />
                ) : (
                  <span className="text-xs text-gray-400">
                    {locale === "fr" ? "Aucun cachet téléversé" : "No stamp uploaded"}
                  </span>
                )}
              </div>
              {canManage && (
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800">
                  <Upload className="h-4 w-4" />
                  {locale === "fr" ? "Téléverser un cachet" : "Upload stamp"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void uploadAsset("stamp", e)}
                    className="hidden"
                  />
                </label>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: FISCALITÉ */}
        {activeTab === "taxation" && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  {locale === "fr" ? "TVA en vigueur" : "Active VAT"}
                </p>
                <p className="mt-2 text-3xl font-bold text-brand-700 dark:text-brand-300">
                  {taxData?.active_today?.vat?.percentage ?? "—"} %
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  {taxData?.active_today?.vat?.effective_from ?? ""}
                </p>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  {locale === "fr" ? "Précompte en vigueur" : "Active withholding"}
                </p>
                <p className="mt-2 text-3xl font-bold text-brand-700 dark:text-brand-300">
                  {taxData?.active_today?.withholding?.percentage ?? "—"} %
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  {taxData?.active_today?.withholding?.effective_from ?? ""}
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
              <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800">
                <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                  {locale === "fr"
                    ? "Historique des taux par date d'effet"
                    : "Rate history by effective date"}
                </h2>
                {canManage && (
                  <Button size="sm" onClick={() => setShowAddTax(true)} className="gap-1.5">
                    <Plus className="h-4 w-4" />
                    {locale === "fr" ? "Nouveau taux" : "New rate"}
                  </Button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-gray-100 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:border-gray-800 dark:bg-gray-950/50">
                    <tr>
                      <th className="px-5 py-3">{locale === "fr" ? "Type" : "Type"}</th>
                      <th className="px-5 py-3">{locale === "fr" ? "Libellé" : "Label"}</th>
                      <th className="px-5 py-3">{locale === "fr" ? "Taux" : "Rate"}</th>
                      <th className="px-5 py-3">{locale === "fr" ? "Effet du" : "From"}</th>
                      <th className="px-5 py-3">{locale === "fr" ? "Au" : "To"}</th>
                      <th className="px-5 py-3">{locale === "fr" ? "Statut" : "Status"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {loadingTaxes ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-8 text-center text-gray-400">
                          {t("common.loading")}
                        </td>
                      </tr>
                    ) : (
                      (taxData?.data ?? []).map((rate) => (
                        <tr key={rate.id}>
                          <td className="px-5 py-3 font-medium uppercase text-gray-700 dark:text-gray-300">
                            {rate.tax_type}
                          </td>
                          <td className="px-5 py-3 text-gray-900 dark:text-white">
                            {locale === "fr" ? rate.label_fr : rate.label_en}
                          </td>
                          <td className="px-5 py-3 font-semibold text-gray-900 dark:text-white">
                            {rate.percentage} %
                          </td>
                          <td className="px-5 py-3 text-gray-600 dark:text-gray-300">
                            {rate.effective_from}
                          </td>
                          <td className="px-5 py-3 text-gray-500 dark:text-gray-400">
                            {rate.effective_to ?? t("settings.ongoing")}
                          </td>
                          <td className="px-5 py-3">
                            <Badge variant={rate.is_active ? "success" : "neutral"}>
                              {rate.is_active
                                ? t("settings.current")
                                : locale === "fr"
                                  ? "Archivé"
                                  : "Archived"}
                            </Badge>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: UTILISATEURS */}
        {activeTab === "users" && canViewUsers && <UsersTab />}

        {/* TAB 5: RÔLES & PERMISSIONS */}
        {activeTab === "roles" && canViewRoles && <RolesTab />}
      </div>

      {/* Add tax rate modal */}
      {showAddTax && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-gray-100 bg-white p-6 shadow-xl dark:border-gray-800 dark:bg-gray-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                {locale === "fr" ? "Ajouter un taux fiscal" : "Add tax rate"}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddTax(false)}
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addTaxMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    Type
                  </label>
                  <select
                    value={taxForm.tax_type}
                    onChange={(e) =>
                      setTaxForm({
                        ...taxForm,
                        tax_type: e.target.value as "vat" | "withholding",
                      })
                    }
                    className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                  >
                    <option value="vat">TVA / VAT</option>
                    <option value="withholding">Précompte / Withholding</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    {locale === "fr" ? "Taux (%)" : "Rate (%)"}
                  </label>
                  <Input
                    required
                    type="number"
                    step="0.01"
                    value={taxForm.rate_percent}
                    onChange={(e) =>
                      setTaxForm({ ...taxForm, rate_percent: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    {t("settings.labelFr")}
                  </label>
                  <Input
                    required
                    value={taxForm.label_fr}
                    onChange={(e) =>
                      setTaxForm({ ...taxForm, label_fr: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    {t("settings.labelEn")}
                  </label>
                  <Input
                    required
                    value={taxForm.label_en}
                    onChange={(e) =>
                      setTaxForm({ ...taxForm, label_en: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    {locale === "fr" ? "Date d'effet" : "Effective from"}
                  </label>
                  <Input
                    required
                    type="date"
                    value={taxForm.effective_from}
                    onChange={(e) =>
                      setTaxForm({ ...taxForm, effective_from: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    {locale === "fr" ? "Date de fin (opt.)" : "Effective to (opt.)"}
                  </label>
                  <Input
                    type="date"
                    value={taxForm.effective_to}
                    onChange={(e) =>
                      setTaxForm({ ...taxForm, effective_to: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddTax(false)}
                >
                  {locale === "fr" ? "Annuler" : "Cancel"}
                </Button>
                <Button type="submit" isLoading={addTaxMutation.isPending}>
                  {locale === "fr" ? "Ajouter" : "Add"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
