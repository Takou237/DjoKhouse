"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  FileDown,
  RotateCcw,
  Send,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, apiUpload, type ContractItem } from "@/lib/api";
import {
  ContractStatusBadge,
  formatXaf,
} from "@/components/contracts/contract-helpers";

export default function ContractDetailPage() {
  const params = useParams<{ id: string }>();
  const contractId = Number(params.id);
  const locale = useLocale();
  const t = useTranslations("contracts");
  const { hasPermission } = useAuth();

  const canUpdate = hasPermission("contracts.update");
  const canValidate = hasPermission("contracts.validate");
  const canArchive = hasPermission("contracts.archive");
  const canRestore = hasPermission("contracts.restore");

  const [contract, setContract] = useState<ContractItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [scanFile, setScanFile] = useState<File | null>(null);
  const [dgiRef, setDgiRef] = useState("");
  const [dgiDate, setDgiDate] = useState("");
  const [dgiAmount, setDgiAmount] = useState("");

  const loadContract = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<ContractItem>(`/contracts/${contractId}`);
      setContract(data);
      setDgiRef(data.dgi_reference ?? "");
      setDgiDate(data.dgi_registered_at ?? "");
      setDgiAmount(data.dgi_amount_xaf ? String(data.dgi_amount_xaf) : "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, [contractId]);

  useEffect(() => {
    if (!Number.isFinite(contractId)) return;
    const timer = setTimeout(() => {
      void loadContract();
    }, 0);
    return () => clearTimeout(timer);
  }, [contractId, loadContract]);

  async function runAction(path: string, body?: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await apiFetch<
        ContractItem & { commission_booked_xaf?: number }
      >(path, {
        method: "POST",
        body: body ? JSON.stringify(body) : undefined,
      });
      setContract(updated);
      if (updated.commission_booked_xaf && updated.commission_booked_xaf > 0) {
        setNotice(
          locale === "fr"
            ? `Contrat validé et commission de ${formatXaf(updated.commission_booked_xaf)} enregistrée automatiquement en caisse.`
            : `Contract validated and ${formatXaf(updated.commission_booked_xaf)} commission automatically recorded in cash.`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadScan(e: FormEvent) {
    e.preventDefault();
    if (!scanFile) return;
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", scanFile);
      const updated = await apiUpload<ContractItem>(
        `/contracts/${contractId}/signed-scan`,
        fd,
      );
      setContract(updated);
      setScanFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveDgi(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const updated = await apiFetch<ContractItem>(`/contracts/${contractId}`, {
        method: "PUT",
        body: JSON.stringify({
          dgi_reference: dgiRef.trim() || null,
          dgi_registered_at: dgiDate || null,
          dgi_amount_xaf: dgiAmount ? Math.max(0, Number(dgiAmount)) : null,
        }),
      });
      setContract(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href={`/${locale}/contracts`}
              className="rounded-xl border border-gray-200 bg-white p-2 text-gray-500 hover:bg-gray-50 dark:border-gray-800 dark:bg-gray-900"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold text-gray-900 dark:text-white">
                  {contract?.title ??
                    (locale === "fr" ? "Contrat" : "Contract")}
                </h1>
                {contract && (
                  <ContractStatusBadge
                    status={contract.status}
                    label={t(`statuses.${contract.status}`)}
                  />
                )}
                {contract && (
                  <Badge variant={contract.is_stamped ? "success" : "warning"}>
                    {contract.is_stamped
                      ? locale === "fr"
                        ? "PDF cacheté officiel"
                        : "Official stamped PDF"
                      : locale === "fr"
                        ? "Filigrane BROUILLON"
                        : "DRAFT watermark"}
                  </Badge>
                )}
              </div>
              {contract && (
                <p className="mt-0.5 text-xs text-gray-500">
                  <span className="font-mono">{contract.reference}</span> •{" "}
                  {t(`types.${contract.type}`)} •{" "}
                  {contract.locale.toUpperCase()}
                </p>
              )}
            </div>
          </div>

          {contract && (
            <div className="flex flex-wrap items-center gap-2">
              {contract.pdf_url && (
                <a
                  href={contract.pdf_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3.5 text-xs font-medium text-brand-600 hover:bg-brand-50 dark:border-gray-700 dark:bg-gray-900 dark:text-brand-300"
                >
                  <FileDown className="h-4 w-4" />
                  {locale === "fr" ? "Télécharger PDF" : "Download PDF"}
                </a>
              )}
              {canUpdate && contract.status === "draft" && (
                <Button
                  variant="outline"
                  isLoading={busy}
                  onClick={() => void runAction(`/contracts/${contractId}/submit`)}
                  className="gap-1.5"
                >
                  <Send className="h-4 w-4" />
                  {locale === "fr" ? "Soumettre DG" : "Submit for review"}
                </Button>
              )}
              {canValidate &&
                (contract.status === "draft" ||
                  contract.status === "in_review") && (
                  <Button
                    isLoading={busy}
                    onClick={() =>
                      void runAction(`/contracts/${contractId}/validate`)
                    }
                    className="gap-1.5"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {locale === "fr"
                      ? "Valider & apposer cachet"
                      : "Validate & stamp"}
                  </Button>
                )}
              {canArchive && !contract.deleted_at && (
                <Button
                  variant="outline"
                  onClick={() => {
                    const reason = window.prompt(
                      locale === "fr"
                        ? "Motif d'archivage :"
                        : "Archive reason:",
                    );
                    if (reason && reason.trim().length >= 3) {
                      void runAction(`/contracts/${contractId}/archive`, {
                        reason: reason.trim(),
                      }).then(() => void loadContract());
                    }
                  }}
                  className="gap-1.5 text-error-600"
                >
                  <Archive className="h-4 w-4" />
                  {locale === "fr" ? "Archiver" : "Archive"}
                </Button>
              )}
              {canRestore && contract.deleted_at && (
                <Button
                  variant="outline"
                  onClick={() =>
                    void runAction(`/contracts/${contractId}/restore`)
                  }
                  className="gap-1.5"
                >
                  <RotateCcw className="h-4 w-4" />
                  {locale === "fr" ? "Restaurer" : "Restore"}
                </Button>
              )}
            </div>
          )}
        </div>

        {error && <Alert variant="error">{error}</Alert>}
        {notice && <Alert variant="success">{notice}</Alert>}

        {loading || !contract ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900">
            {loading ? (locale === "fr" ? "Chargement..." : "Loading...") : ""}
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Aperçu exact du document PDF */}
            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-gray-100 shadow-xs lg:col-span-2 dark:border-gray-800 dark:bg-gray-950">
              <div className="flex items-center justify-between border-b border-gray-200 bg-white px-5 py-3 dark:border-gray-800 dark:bg-gray-900">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  {locale === "fr"
                    ? "Aperçu fidèle du PDF"
                    : "Exact PDF preview"}
                </h2>
                <span className="text-xs text-gray-500">
                  {contract.template_name ?? "—"}
                </span>
              </div>
              <div className="p-4 sm:p-6">
                <iframe
                  title={contract.reference}
                  srcDoc={contract.rendered_preview_html ?? ""}
                  sandbox="allow-same-origin"
                  className="mx-auto h-[840px] w-full max-w-[794px] rounded-lg border border-gray-200 bg-white shadow-sm"
                />
              </div>
            </div>

            {/* Colonne droite : synthèse, scan signé, DGI */}
            <div className="space-y-5">
              <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                  {locale === "fr" ? "Synthèse financière" : "Financial summary"}
                </h2>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-gray-500">
                      {locale === "fr" ? "Loyer mensuel" : "Monthly rent"}
                    </dt>
                    <dd className="font-mono font-medium">
                      {formatXaf(contract.rent_amount_xaf)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-gray-500">
                      {locale === "fr" ? "Mois d'avance" : "Advance months"}
                    </dt>
                    <dd className="font-mono font-medium">
                      {contract.advance_months ?? 0}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-gray-500">
                      {locale === "fr" ? "Caution" : "Deposit"}
                    </dt>
                    <dd className="font-mono font-medium">
                      {formatXaf(contract.deposit_amount_xaf)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-gray-500">
                      {locale === "fr" ? "Montant total" : "Total"}
                    </dt>
                    <dd className="font-mono font-medium">
                      {formatXaf(contract.total_amount_xaf)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-gray-500">
                      {locale === "fr" ? "Période" : "Term"}
                    </dt>
                    <dd className="text-xs font-medium">
                      {contract.start_date ?? "—"} → {contract.end_date ?? "—"}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                  {locale === "fr" ? "Scan signé" : "Signed scan"}
                </h2>
                {contract.signed_scan_url ? (
                  <a
                    href={contract.signed_scan_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mb-3 flex items-center gap-2 rounded-lg bg-success-50 px-3 py-2 text-xs font-medium text-success-700 dark:bg-success-500/15 dark:text-success-400"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {contract.signed_scan_original_name ?? "scan-signe.pdf"}
                  </a>
                ) : (
                  <p className="mb-3 text-xs text-gray-500">
                    {locale === "fr"
                      ? "Aucun scan signé déposé."
                      : "No signed scan uploaded yet."}
                  </p>
                )}
                {canUpdate && (
                  <form onSubmit={handleUploadScan} className="space-y-2">
                    <input
                      type="file"
                      required
                      accept=".pdf,image/*"
                      onChange={(e) => setScanFile(e.target.files?.[0] ?? null)}
                      className="text-xs"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      isLoading={busy}
                      className="w-full gap-1.5"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {locale === "fr"
                        ? "Déposer le scan signé"
                        : "Upload signed scan"}
                    </Button>
                  </form>
                )}
              </div>

              <form
                onSubmit={handleSaveDgi}
                className="space-y-3 rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
              >
                <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  {locale === "fr"
                    ? "Enregistrement DGI"
                    : "DGI registration"}
                </h2>
                <Input
                  value={dgiRef}
                  onChange={(e) => setDgiRef(e.target.value)}
                  placeholder={locale === "fr" ? "Référence DGI" : "DGI ref"}
                  disabled={!canUpdate}
                />
                <Input
                  type="date"
                  value={dgiDate}
                  onChange={(e) => setDgiDate(e.target.value)}
                  disabled={!canUpdate}
                />
                <Input
                  type="number"
                  min={0}
                  value={dgiAmount}
                  onChange={(e) => setDgiAmount(e.target.value)}
                  placeholder={
                    locale === "fr" ? "Droits payés (XAF)" : "Fee paid (XAF)"
                  }
                  disabled={!canUpdate}
                />
                {canUpdate && (
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    isLoading={busy}
                    className="w-full"
                  >
                    {locale === "fr" ? "Enregistrer DGI" : "Save DGI info"}
                  </Button>
                )}
              </form>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
