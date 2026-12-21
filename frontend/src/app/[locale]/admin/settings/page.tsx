"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Save, Upload, X } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, ApiError, ensureCsrfCookie } from "@/lib/api";

type Tab =
  | "identity"
  | "taxation"
  | "business"
  | "workflows"
  | "numbering"
  | "banking";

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

  const [activeTab, setActiveTab] = useState<Tab>("identity");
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

  const getValue = (key: string, fallback: string = ""): string => {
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
    mutationFn: (entries: Array<{ key: string; value: unknown }>) =>
      apiFetch<SettingsResponse>("/settings", {
        method: "PUT",
        body: JSON.stringify({ settings: entries }),
      }),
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

  const addTaxMutation = useMutation({
    mutationFn: () => {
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
      setTaxForm({
        tax_type: "vat",
        label_fr: "",
        label_en: "",
        rate_percent: "19.25",
        effective_from: new Date().toISOString().slice(0, 10),
        effective_to: "",
        applies_to: "commercial_lease",
        notes: "",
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

  const handleUpload = async (
    asset: "logo" | "stamp",
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);

    try {
      await ensureCsrfCookie();
      const body = new FormData();
      body.append("file", file);
      const xsrf = readXsrf();

      const res = await fetch(`${API_BASE}/settings/assets/${asset}`, {
        method: "POST",
        credentials: "include",
        headers: {
          Accept: "application/json",
          ...(xsrf ? { "X-XSRF-TOKEN": xsrf } : {}),
        },
        body,
      });

      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload.message ?? `HTTP ${res.status}`);
      }

      setFeedback({ variant: "success", message: t("settings.saved") });
      await queryClient.invalidateQueries({ queryKey: ["settings"] });
    } catch (err) {
      setFeedback({
        variant: "error",
        message: err instanceof Error ? err.message : t("common.offline"),
      });
    }
  };

  const handleSaveKeys = (keys: string[], e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const entries = keys.map((key) => ({
      key,
      value: key in draft ? draft[key] : settingsData?.settings?.[key],
    }));
    saveMutation.mutate(entries);
  };

  const tabs: Array<[Tab, string]> = [
    ["identity", t("settings.tabIdentity")],
    ["taxation", t("settings.tabTaxation")],
    ["business", t("settings.tabBusiness")],
    ["workflows", t("settings.tabWorkflows")],
    ["numbering", t("settings.tabNumbering")],
    ["banking", t("settings.tabBanking")],
  ];

  const prefixes = (settingsData?.settings?.["numbering.prefixes"] ??
    {}) as Record<string, string>;

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">
            {t("settings.title")}
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {t("settings.subtitle")}
          </p>
        </div>

        {/* Barre d'onglets style PEKEGNO */}
        <div className="flex gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-gray-50 p-1 scrollbar-none dark:border-gray-700 dark:bg-gray-800">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setActiveTab(key);
                setFeedback(null);
              }}
              className={`flex-1 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                activeTab === key
                  ? "bg-white text-brand-700 shadow-sm dark:bg-gray-900 dark:text-brand-300"
                  : "text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {feedback && (
          <Alert variant={feedback.variant}>{feedback.message}</Alert>
        )}

        {loadingSettings ? (
          <div className="rounded-2xl border border-gray-100 bg-white py-12 text-center text-sm text-gray-400 dark:border-gray-800 dark:bg-gray-900">
            {t("common.loading")}
          </div>
        ) : (
          <>
            {/* Onglet 1 : Identité & visuels */}
            {activeTab === "identity" && (
              <form
                onSubmit={(e) =>
                  handleSaveKeys(
                    [
                      "company.name",
                      "company.slogan",
                      "company.address",
                      "company.rccm",
                      "company.niu",
                      "company.phone",
                      "company.email",
                      "company.representative_name",
                      "company.representative_title",
                    ],
                    e,
                  )
                }
                className="space-y-6 rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label={t("settings.companyName")}
                    value={getValue("company.name")}
                    onChange={(e) => setField("company.name", e.target.value)}
                    disabled={!canManage}
                  />
                  <Input
                    label={t("settings.slogan")}
                    value={getValue("company.slogan")}
                    onChange={(e) => setField("company.slogan", e.target.value)}
                    disabled={!canManage}
                  />
                  <Input
                    label={t("settings.rccm")}
                    value={getValue("company.rccm")}
                    onChange={(e) => setField("company.rccm", e.target.value)}
                    disabled={!canManage}
                  />
                  <Input
                    label={t("settings.niu")}
                    value={getValue("company.niu")}
                    onChange={(e) => setField("company.niu", e.target.value)}
                    disabled={!canManage}
                  />
                  <Input
                    label={t("settings.phone")}
                    value={getValue("company.phone")}
                    onChange={(e) => setField("company.phone", e.target.value)}
                    disabled={!canManage}
                  />
                  <Input
                    label={t("settings.email")}
                    type="email"
                    value={getValue("company.email")}
                    onChange={(e) => setField("company.email", e.target.value)}
                    disabled={!canManage}
                  />
                  <Input
                    label={t("settings.repName")}
                    value={getValue("company.representative_name")}
                    onChange={(e) =>
                      setField("company.representative_name", e.target.value)
                    }
                    disabled={!canManage}
                  />
                  <Input
                    label={t("settings.repTitle")}
                    value={getValue("company.representative_title")}
                    onChange={(e) =>
                      setField("company.representative_title", e.target.value)
                    }
                    disabled={!canManage}
                  />
                  <div className="sm:col-span-2">
                    <Input
                      label={t("settings.address")}
                      value={getValue("company.address")}
                      onChange={(e) =>
                        setField("company.address", e.target.value)
                      }
                      disabled={!canManage}
                    />
                  </div>
                </div>

                {/* Upload visuels privés */}
                <div className="grid gap-4 border-t border-gray-100 pt-6 sm:grid-cols-2 dark:border-gray-800">
                  {(["logo", "stamp"] as const).map((asset) => {
                    const url =
                      asset === "logo"
                        ? settingsData?.assets.logo_url
                        : settingsData?.assets.stamp_url;
                    return (
                      <div
                        key={asset}
                        className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/50"
                      >
                        <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
                          {asset === "logo"
                            ? t("settings.logoLabel")
                            : t("settings.stampLabel")}
                        </p>
                        <div className="mt-3 flex h-24 items-center justify-center rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
                          {url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={url}
                              alt={asset}
                              className="max-h-20 w-auto object-contain"
                            />
                          ) : (
                            <span className="text-xs text-gray-400">
                              {t("settings.noAsset")}
                            </span>
                          )}
                        </div>
                        {canManage && (
                          <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200">
                            <Upload className="h-3.5 w-3.5" />
                            <span>{t("settings.uploadAsset")}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => void handleUpload(asset, e)}
                            />
                          </label>
                        )}
                      </div>
                    );
                  })}
                </div>

                {canManage && (
                  <div className="flex justify-end">
                    <Button type="submit" isLoading={saveMutation.isPending}>
                      <Save className="h-4 w-4" />
                      {t("common.save")}
                    </Button>
                  </div>
                )}
              </form>
            )}

            {/* Onglet 2 : Fiscalité historisée */}
            {activeTab === "taxation" && (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                    <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
                      {t("settings.vat")} • {t("settings.activeToday")}
                    </p>
                    <p className="mt-1 text-3xl font-bold text-gray-900 dark:text-white">
                      {taxData?.active_today.vat
                        ? `${taxData.active_today.vat.percentage} %`
                        : "—"}
                    </p>
                    {taxData?.active_today.vat && (
                      <p className="mt-1 text-xs text-gray-400">
                        {t("settings.effectiveFrom")} :{" "}
                        {taxData.active_today.vat.effective_from}
                      </p>
                    )}
                  </div>

                  <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                    <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
                      {t("settings.withholding")} • {t("settings.activeToday")}
                    </p>
                    <p className="mt-1 text-3xl font-bold text-gray-900 dark:text-white">
                      {taxData?.active_today.withholding
                        ? `${taxData.active_today.withholding.percentage} %`
                        : "—"}
                    </p>
                    {taxData?.active_today.withholding && (
                      <p className="mt-1 text-xs text-gray-400">
                        {t("settings.effectiveFrom")} :{" "}
                        {taxData.active_today.withholding.effective_from}
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 p-5 dark:border-gray-800">
                    <div>
                      <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                        {t("settings.taxHistoryTitle")}
                      </h2>
                      <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                        {t("settings.taxHistoryDesc")}
                      </p>
                    </div>
                    {canManage && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setShowAddTax(true)}
                      >
                        <Plus className="h-4 w-4" />
                        {t("settings.addTaxRate")}
                      </Button>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-sm">
                      <thead className="border-b border-gray-100 bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:bg-gray-800/60 dark:text-gray-400">
                        <tr>
                          <th className="px-5 py-3">
                            {t("settings.taxType")}
                          </th>
                          <th className="px-5 py-3">Libellé</th>
                          <th className="px-5 py-3">
                            {t("settings.ratePercent")}
                          </th>
                          <th className="px-5 py-3">
                            {t("settings.effectiveFrom")}
                          </th>
                          <th className="px-5 py-3">
                            {t("settings.effectiveTo")}
                          </th>
                          <th className="px-5 py-3">
                            {t("settings.appliesTo")}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                        {loadingTaxes ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="px-5 py-8 text-center text-gray-400"
                            >
                              {t("common.loading")}
                            </td>
                          </tr>
                        ) : (
                          (taxData?.data ?? []).map((rate) => (
                            <tr
                              key={rate.id}
                              className="hover:bg-gray-50 dark:hover:bg-gray-800/50"
                            >
                              <td className="px-5 py-3.5">
                                <Badge
                                  variant={
                                    rate.tax_type === "vat"
                                      ? "brand"
                                      : "warning"
                                  }
                                >
                                  {rate.tax_type === "vat"
                                    ? t("settings.vat")
                                    : t("settings.withholding")}
                                </Badge>
                              </td>
                              <td className="px-5 py-3.5 font-medium text-gray-900 dark:text-white">
                                {locale === "en"
                                  ? rate.label_en
                                  : rate.label_fr}
                              </td>
                              <td className="px-5 py-3.5 font-mono font-semibold text-gray-900 dark:text-white">
                                {rate.percentage} %
                              </td>
                              <td className="px-5 py-3.5 font-mono text-xs text-gray-600 dark:text-gray-300">
                                {rate.effective_from}
                              </td>
                              <td className="px-5 py-3.5 font-mono text-xs text-gray-500 dark:text-gray-400">
                                {rate.effective_to ?? t("settings.ongoing")}
                              </td>
                              <td className="px-5 py-3.5 text-xs text-gray-500 dark:text-gray-400">
                                {rate.applies_to}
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

            {/* Onglet 3 : Règles métier */}
            {activeTab === "business" && (
              <form
                onSubmit={(e) =>
                  handleSaveKeys(
                    [
                      "business.default_notice_days",
                      "business.grace_period_days",
                      "business.late_penalty_bps",
                      "business.default_management_fee_bps",
                    ],
                    e,
                  )
                }
                className="space-y-6 rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    type="number"
                    label={t("settings.noticeDays")}
                    value={getValue("business.default_notice_days")}
                    onChange={(e) =>
                      setField(
                        "business.default_notice_days",
                        Number(e.target.value),
                      )
                    }
                    disabled={!canManage}
                  />
                  <Input
                    type="number"
                    label={t("settings.graceDays")}
                    value={getValue("business.grace_period_days")}
                    onChange={(e) =>
                      setField(
                        "business.grace_period_days",
                        Number(e.target.value),
                      )
                    }
                    disabled={!canManage}
                  />
                  <Input
                    type="number"
                    label={t("settings.latePenaltyBps")}
                    value={getValue("business.late_penalty_bps")}
                    onChange={(e) =>
                      setField(
                        "business.late_penalty_bps",
                        Number(e.target.value),
                      )
                    }
                    disabled={!canManage}
                  />
                  <Input
                    type="number"
                    label={t("settings.managementFeeBps")}
                    value={getValue("business.default_management_fee_bps")}
                    onChange={(e) =>
                      setField(
                        "business.default_management_fee_bps",
                        Number(e.target.value),
                      )
                    }
                    disabled={!canManage}
                  />
                </div>
                {canManage && (
                  <div className="flex justify-end">
                    <Button type="submit" isLoading={saveMutation.isPending}>
                      <Save className="h-4 w-4" />
                      {t("common.save")}
                    </Button>
                  </div>
                )}
              </form>
            )}

            {/* Onglet 4 : Workflows & seuils */}
            {activeTab === "workflows" && (
              <form
                onSubmit={(e) =>
                  handleSaveKeys(
                    [
                      "workflow.double_validation_threshold_xaf",
                      "workflow.require_contract_dg_validation",
                      "workflow.require_crg_dg_validation",
                    ],
                    e,
                  )
                }
                className="space-y-6 rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900"
              >
                <div className="max-w-md">
                  <Input
                    type="number"
                    label={t("settings.validationThreshold")}
                    value={getValue("workflow.double_validation_threshold_xaf")}
                    onChange={(e) =>
                      setField(
                        "workflow.double_validation_threshold_xaf",
                        Number(e.target.value),
                      )
                    }
                    disabled={!canManage}
                  />
                </div>

                <div className="space-y-3">
                  <label className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50 p-4 text-sm font-medium text-gray-800 dark:border-gray-800 dark:bg-gray-800/50 dark:text-gray-200">
                    <input
                      type="checkbox"
                      checked={getBool(
                        "workflow.require_contract_dg_validation",
                      )}
                      onChange={(e) =>
                        setField(
                          "workflow.require_contract_dg_validation",
                          e.target.checked,
                        )
                      }
                      disabled={!canManage}
                      className="h-4 w-4 rounded border-gray-300 text-brand-500 focus:ring-brand-500"
                    />
                    {t("settings.requireContractDg")}
                  </label>
                  <label className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50 p-4 text-sm font-medium text-gray-800 dark:border-gray-800 dark:bg-gray-800/50 dark:text-gray-200">
                    <input
                      type="checkbox"
                      checked={getBool("workflow.require_crg_dg_validation")}
                      onChange={(e) =>
                        setField(
                          "workflow.require_crg_dg_validation",
                          e.target.checked,
                        )
                      }
                      disabled={!canManage}
                      className="h-4 w-4 rounded border-gray-300 text-brand-500 focus:ring-brand-500"
                    />
                    {t("settings.requireCrgDg")}
                  </label>
                </div>

                {canManage && (
                  <div className="flex justify-end">
                    <Button type="submit" isLoading={saveMutation.isPending}>
                      <Save className="h-4 w-4" />
                      {t("common.save")}
                    </Button>
                  </div>
                )}
              </form>
            )}

            {/* Onglet 5 : Numérotation RG-01 */}
            {activeTab === "numbering" && (
              <div className="space-y-5 rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
                <div className="max-w-xs">
                  <Input
                    type="number"
                    label={t("settings.padding")}
                    value={getValue("numbering.padding", "4")}
                    disabled
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {Object.entries(prefixes).map(([entity, prefix]) => (
                    <div
                      key={entity}
                      className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 dark:border-gray-800 dark:bg-gray-800/50"
                    >
                      <span className="text-xs font-medium capitalize text-gray-600 dark:text-gray-300">
                        {entity.replace(/_/g, " ")}
                      </span>
                      <Badge variant="brand" className="font-mono text-[11px]">
                        {prefix}-2026-0001
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Onglet 6 : Banques & Mobile Money */}
            {activeTab === "banking" && (
              <form
                onSubmit={(e) =>
                  handleSaveKeys(
                    [
                      "banking.bank_name",
                      "banking.iban_or_rib",
                      "banking.mtn_momo",
                      "banking.orange_money",
                    ],
                    e,
                  )
                }
                className="space-y-6 rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label={t("settings.bankName")}
                    value={getValue("banking.bank_name")}
                    onChange={(e) =>
                      setField("banking.bank_name", e.target.value)
                    }
                    disabled={!canManage}
                  />
                  <Input
                    label={t("settings.rib")}
                    value={getValue("banking.iban_or_rib")}
                    onChange={(e) =>
                      setField("banking.iban_or_rib", e.target.value)
                    }
                    disabled={!canManage}
                  />
                  <Input
                    label={t("settings.mtnMomo")}
                    value={getValue("banking.mtn_momo")}
                    onChange={(e) =>
                      setField("banking.mtn_momo", e.target.value)
                    }
                    disabled={!canManage}
                  />
                  <Input
                    label={t("settings.orangeMoney")}
                    value={getValue("banking.orange_money")}
                    onChange={(e) =>
                      setField("banking.orange_money", e.target.value)
                    }
                    disabled={!canManage}
                  />
                </div>
                {canManage && (
                  <div className="flex justify-end">
                    <Button type="submit" isLoading={saveMutation.isPending}>
                      <Save className="h-4 w-4" />
                      {t("common.save")}
                    </Button>
                  </div>
                )}
              </form>
            )}
          </>
        )}

        {/* Modal ajout taux fiscal */}
        {showAddTax && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-[1px]">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addTaxMutation.mutate();
              }}
              className="w-full max-w-lg space-y-4 rounded-2xl border border-gray-100 bg-white p-6 shadow-xl dark:border-gray-800 dark:bg-gray-900"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {t("settings.addTaxRate")}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddTax(false)}
                  className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    {t("settings.taxType")}
                  </label>
                  <select
                    value={taxForm.tax_type}
                    onChange={(e) =>
                      setTaxForm({
                        ...taxForm,
                        tax_type: e.target.value as "vat" | "withholding",
                      })
                    }
                    className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
                  >
                    <option value="vat">{t("settings.vat")}</option>
                    <option value="withholding">
                      {t("settings.withholding")}
                    </option>
                  </select>
                </div>
                <Input
                  type="number"
                  step="0.01"
                  required
                  label={t("settings.ratePercent")}
                  value={taxForm.rate_percent}
                  onChange={(e) =>
                    setTaxForm({ ...taxForm, rate_percent: e.target.value })
                  }
                />
                <Input
                  required
                  label={t("settings.labelFr")}
                  value={taxForm.label_fr}
                  onChange={(e) =>
                    setTaxForm({ ...taxForm, label_fr: e.target.value })
                  }
                />
                <Input
                  required
                  label={t("settings.labelEn")}
                  value={taxForm.label_en}
                  onChange={(e) =>
                    setTaxForm({ ...taxForm, label_en: e.target.value })
                  }
                />
                <Input
                  type="date"
                  required
                  label={t("settings.effectiveFrom")}
                  value={taxForm.effective_from}
                  onChange={(e) =>
                    setTaxForm({ ...taxForm, effective_from: e.target.value })
                  }
                />
                <Input
                  type="date"
                  label={t("settings.effectiveTo")}
                  value={taxForm.effective_to}
                  onChange={(e) =>
                    setTaxForm({ ...taxForm, effective_to: e.target.value })
                  }
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddTax(false)}
                >
                  {t("common.cancel")}
                </Button>
                <Button type="submit" isLoading={addTaxMutation.isPending}>
                  {t("common.save")}
                </Button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
