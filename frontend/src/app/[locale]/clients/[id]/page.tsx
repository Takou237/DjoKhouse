"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  Archive,
  ArrowLeft,
  Building2,
  FileText,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  apiFetch,
  apiUpload,
  ApiError,
  type ClientDocType,
  type ClientItem,
  type ClientNoteChannel,
} from "@/lib/api";
import { ClientFormModal } from "@/components/clients/client-helpers";

type Tab = "info" | "contacts" | "guarantors" | "documents" | "notes";

const DOC_TYPES: ClientDocType[] = [
  "cni",
  "passport",
  "residence_proof",
  "payslip",
  "bylaws",
  "tax_clearance",
  "rib",
  "other",
];

const CHANNELS: ClientNoteChannel[] = ["note", "call", "email", "meeting"];

export default function ClientDetailPage() {
  const params = useParams<{ id: string }>();
  const clientId = Number(params.id);
  const t = useTranslations("clients");
  const locale = useLocale();
  const { hasPermission } = useAuth();

  const canUpdate = hasPermission("clients.update");
  const canArchive = hasPermission("clients.archive");
  const canRestore = hasPermission("clients.restore");

  const [tab, setTab] = useState<Tab>("info");
  const [client, setClient] = useState<ClientItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  // Archive modal
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveReason, setArchiveReason] = useState("");

  // Contact form
  const [contactForm, setContactForm] = useState({
    full_name: "",
    phone: "",
    email: "",
    mobile_money_operator: "mtn",
    mobile_money_number: "",
    bank_account: "",
  });

  // Document form
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docType, setDocType] = useState<ClientDocType>("cni");
  const [docTitle, setDocTitle] = useState("");
  const [docExpires, setDocExpires] = useState("");
  const [uploading, setUploading] = useState(false);

  // Note form
  const [noteChannel, setNoteChannel] = useState<ClientNoteChannel>("note");
  const [noteContent, setNoteContent] = useState("");

  const loadClient = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<ClientItem>(`/clients/${clientId}`);
      setClient(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur de chargement.");
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    if (!Number.isFinite(clientId)) return;
    const timer = setTimeout(() => {
      void loadClient();
    }, 0);
    return () => clearTimeout(timer);
  }, [clientId, loadClient]);

  async function handleArchive(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/clients/${clientId}/archive`, {
        method: "POST",
        body: JSON.stringify({ reason: archiveReason }),
      });
      setArchiveOpen(false);
      setArchiveReason("");
      await loadClient();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur archivage.");
    }
  }

  async function handleRestore() {
    try {
      await apiFetch(`/clients/${clientId}/restore`, { method: "POST" });
      await loadClient();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur restauration.");
    }
  }

  async function handleAddContact(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/clients/${clientId}/contacts`, {
        method: "POST",
        body: JSON.stringify({
          full_name: contactForm.full_name,
          phone: contactForm.phone || null,
          email: contactForm.email || null,
          mobile_money_operator: contactForm.mobile_money_number
            ? contactForm.mobile_money_operator
            : null,
          mobile_money_number: contactForm.mobile_money_number || null,
          bank_account: contactForm.bank_account || null,
        }),
      });
      setContactForm({
        full_name: "",
        phone: "",
        email: "",
        mobile_money_operator: "mtn",
        mobile_money_number: "",
        bank_account: "",
      });
      await loadClient();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur contact.");
    }
  }

  async function handleUploadDoc(e: FormEvent) {
    e.preventDefault();
    if (!docFile) return;
    setUploading(true);
    const fd = new FormData();
    fd.append("file", docFile);
    fd.append("doc_type", docType);
    if (docTitle.trim()) fd.append("title", docTitle.trim());
    if (docExpires) fd.append("expires_at", docExpires);
    try {
      await apiUpload(`/clients/${clientId}/documents`, fd);
      setDocFile(null);
      setDocTitle("");
      setDocExpires("");
      await loadClient();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur document.");
    } finally {
      setUploading(false);
    }
  }

  async function handleAddNote(e: FormEvent) {
    e.preventDefault();
    if (!noteContent.trim()) return;
    try {
      await apiFetch(`/clients/${clientId}/notes`, {
        method: "POST",
        body: JSON.stringify({ channel: noteChannel, content: noteContent.trim() }),
      });
      setNoteContent("");
      await loadClient();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur note.");
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <Link
          href={`/${locale}/clients`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-brand-600 dark:text-gray-400"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("title")}
        </Link>

        {error && <Alert variant="error">{error}</Alert>}

        {loading || !client ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-12 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900">
            {locale === "fr" ? "Chargement..." : "Loading..."}
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-6 lg:flex-row lg:items-center lg:justify-between dark:border-gray-800 dark:bg-gray-900">
              <div className="flex items-start gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
                  {client.is_company ? (
                    <Building2 className="h-7 w-7" />
                  ) : (
                    <UserRound className="h-7 w-7" />
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-brand-700 dark:text-brand-300">
                      {client.reference}
                    </span>
                    {client.categories.map((cat) => (
                      <Badge key={cat} variant="brand">
                        {t(`categories.${cat}`)}
                      </Badge>
                    ))}
                    {client.deleted_at && <Badge variant="error">Archivé</Badge>}
                  </div>
                  <h1 className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">
                    {client.display_name}
                  </h1>
                  <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
                    {[client.phone, client.email, client.city].filter(Boolean).join(" • ")}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {canUpdate && !client.deleted_at && (
                  <Button variant="outline" size="sm" onClick={() => setEditOpen(true)} className="gap-1.5">
                    <Pencil className="h-3.5 w-3.5" />
                    {locale === "fr" ? "Modifier" : "Edit"}
                  </Button>
                )}
                {canArchive && !client.deleted_at && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setArchiveOpen(true)}
                    className="gap-1.5 text-error-600"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    {locale === "fr" ? "Archiver" : "Archive"}
                  </Button>
                )}
                {canRestore && client.deleted_at && (
                  <Button size="sm" onClick={() => void handleRestore()} className="gap-1.5">
                    <RotateCcw className="h-3.5 w-3.5" />
                    {locale === "fr" ? "Restaurer" : "Restore"}
                  </Button>
                )}
              </div>
            </div>

            {/* Tabs */}
            <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white p-1.5 dark:border-gray-800 dark:bg-gray-900">
              <nav className="flex min-w-max gap-1">
                {(
                  [
                    { id: "info", label: locale === "fr" ? "Informations" : "Details" },
                    { id: "contacts", label: `${locale === "fr" ? "Contacts & Paiements" : "Contacts & Bank"} (${client.contacts?.length ?? 0})` },
                    { id: "guarantors", label: `${locale === "fr" ? "Garants" : "Guarantors"} (${client.guarantors?.length ?? 0})` },
                    { id: "documents", label: `${locale === "fr" ? "Documents" : "Documents"} (${client.documents?.length ?? 0})` },
                    { id: "notes", label: `${locale === "fr" ? "Notes & Échanges" : "Notes & Log"} (${client.note_entries?.length ?? 0})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                      tab === item.id
                        ? "border border-gray-200 bg-white text-brand-700 shadow-xs dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-300"
                        : "border border-transparent text-gray-600 hover:bg-gray-50 dark:text-gray-400"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </nav>
            </div>

            {tab === "info" && (
              <div className="rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
                <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <dt className="text-xs text-gray-400">Type</dt>
                    <dd className="mt-0.5 text-sm font-medium text-gray-900 dark:text-white">
                      {client.is_company ? t("company") : t("individual")}
                    </dd>
                  </div>
                  {client.is_company ? (
                    <>
                      <div>
                        <dt className="text-xs text-gray-400">RCCM</dt>
                        <dd className="mt-0.5 text-sm font-medium text-gray-900 dark:text-white">{client.rccm ?? "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-400">NIU</dt>
                        <dd className="mt-0.5 text-sm font-medium text-gray-900 dark:text-white">{client.niu ?? "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-400">{locale === "fr" ? "Forme juridique" : "Legal form"}</dt>
                        <dd className="mt-0.5 text-sm font-medium text-gray-900 dark:text-white">{client.legal_form ?? "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-400">{locale === "fr" ? "Représentant légal" : "Representative"}</dt>
                        <dd className="mt-0.5 text-sm font-medium text-gray-900 dark:text-white">{client.legal_representative ?? "—"}</dd>
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <dt className="text-xs text-gray-400">{locale === "fr" ? "Profession" : "Profession"}</dt>
                        <dd className="mt-0.5 text-sm font-medium text-gray-900 dark:text-white">{client.profession ?? "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-400">{locale === "fr" ? "Employeur" : "Employer"}</dt>
                        <dd className="mt-0.5 text-sm font-medium text-gray-900 dark:text-white">{client.employer ?? "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-400">{locale === "fr" ? "Pièce" : "ID"}</dt>
                        <dd className="mt-0.5 text-sm font-medium text-gray-900 dark:text-white">
                          {[client.id_type?.toUpperCase(), client.id_number].filter(Boolean).join(" : ") || "—"}
                        </dd>
                      </div>
                    </>
                  )}
                  <div>
                    <dt className="text-xs text-gray-400">{locale === "fr" ? "Adresse" : "Address"}</dt>
                    <dd className="mt-0.5 text-sm font-medium text-gray-900 dark:text-white">{client.address ?? "—"}</dd>
                  </div>
                </dl>
                {client.notes && (
                  <p className="mt-5 border-t border-gray-100 pt-4 text-sm text-gray-600 dark:border-gray-800 dark:text-gray-300">
                    {client.notes}
                  </p>
                )}
              </div>
            )}

            {tab === "contacts" && (
              <div className="space-y-5">
                {canUpdate && !client.deleted_at && (
                  <form
                    onSubmit={handleAddContact}
                    className="grid gap-3 rounded-2xl border border-gray-100 bg-white p-5 sm:grid-cols-3 dark:border-gray-800 dark:bg-gray-900"
                  >
                    <Input
                      required
                      placeholder={locale === "fr" ? "Nom complet *" : "Full name *"}
                      value={contactForm.full_name}
                      onChange={(e) => setContactForm({ ...contactForm, full_name: e.target.value })}
                    />
                    <Input
                      placeholder={locale === "fr" ? "Téléphone" : "Phone"}
                      value={contactForm.phone}
                      onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                    />
                    <Input
                      placeholder="Email"
                      value={contactForm.email}
                      onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                    />
                    <Input
                      placeholder="RIB / Compte bancaire"
                      value={contactForm.bank_account}
                      onChange={(e) => setContactForm({ ...contactForm, bank_account: e.target.value })}
                    />
                    <Input
                      placeholder="Mobile Money (numéro)"
                      value={contactForm.mobile_money_number}
                      onChange={(e) => setContactForm({ ...contactForm, mobile_money_number: e.target.value })}
                    />
                    <Button type="submit" className="gap-1.5">
                      <Plus className="h-4 w-4" />
                      {locale === "fr" ? "Ajouter" : "Add"}
                    </Button>
                  </form>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  {(client.contacts ?? []).map((ct) => (
                    <div
                      key={ct.id}
                      className="flex items-start justify-between rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
                    >
                      <div>
                        <p className="font-semibold text-gray-900 dark:text-white">{ct.full_name}</p>
                        <p className="mt-0.5 text-xs text-gray-500">
                          {[ct.phone, ct.email].filter(Boolean).join(" • ")}
                        </p>
                        {ct.bank_account && <p className="mt-1 text-xs text-gray-600">RIB: {ct.bank_account}</p>}
                        {ct.mobile_money_number && (
                          <p className="mt-0.5 text-xs text-gray-600">
                            MoMo ({ct.mobile_money_operator?.toUpperCase()}): {ct.mobile_money_number}
                          </p>
                        )}
                      </div>
                      {canUpdate && (
                        <button
                          type="button"
                          onClick={() => void apiFetch(`/clients/${clientId}/contacts/${ct.id}`, { method: "DELETE" }).then(loadClient)}
                          className="rounded-lg p-1.5 text-gray-400 hover:text-error-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === "guarantors" && (
              <div className="space-y-3">
                {(client.guarantors ?? []).length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center text-sm text-gray-400 dark:border-gray-800 dark:bg-gray-900">
                    {locale === "fr" ? "Aucun garant lié." : "No guarantors linked."}
                  </div>
                ) : (
                  client.guarantors!.map((g) => (
                    <div
                      key={g.id}
                      className="flex items-center justify-between rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
                    >
                      <div>
                        <Link
                          href={`/${locale}/clients/${g.id}`}
                          className="font-semibold text-brand-700 hover:underline dark:text-brand-300"
                        >
                          {g.reference} — {g.display_name}
                        </Link>
                        <p className="text-xs text-gray-500">
                          {[g.relationship, g.phone, g.email].filter(Boolean).join(" • ")}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === "documents" && (
              <div className="space-y-5">
                {canUpdate && !client.deleted_at && (
                  <form
                    onSubmit={handleUploadDoc}
                    className="grid gap-3 rounded-2xl border border-gray-100 bg-white p-5 sm:grid-cols-4 sm:items-end dark:border-gray-800 dark:bg-gray-900"
                  >
                    <select
                      value={docType}
                      onChange={(e) => setDocType(e.target.value as ClientDocType)}
                      className="h-11 rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                    >
                      {DOC_TYPES.map((dt) => (
                        <option key={dt} value={dt}>
                          {t(`docTypes.${dt}`)}
                        </option>
                      ))}
                    </select>
                    <Input
                      placeholder={locale === "fr" ? "Titre" : "Title"}
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                    />
                    <div>
                      <label className="mb-1 block text-xs text-gray-500">
                        {locale === "fr" ? "Expiration" : "Expires at"}
                      </label>
                      <Input type="date" value={docExpires} onChange={(e) => setDocExpires(e.target.value)} />
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="file"
                        required
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                        className="w-full text-xs"
                      />
                      <Button type="submit" isLoading={uploading} className="shrink-0 gap-1.5">
                        <Upload className="h-4 w-4" />
                        OK
                      </Button>
                    </div>
                  </form>
                )}

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {(client.documents ?? []).map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-start justify-between rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="neutral">{t(`docTypes.${doc.doc_type}`)}</Badge>
                          {doc.is_expired && <Badge variant="error">Expiré</Badge>}
                          {!doc.is_expired && doc.is_expiring_soon && (
                            <Badge variant="warning">Expire bientôt</Badge>
                          )}
                        </div>
                        <a
                          href={doc.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 flex items-center gap-1.5 truncate text-sm font-medium text-brand-700 hover:underline dark:text-brand-300"
                        >
                          <FileText className="h-4 w-4 shrink-0" />
                          {doc.title ?? doc.original_name}
                        </a>
                        {doc.expires_at && (
                          <p className="mt-1 text-xs text-gray-400">
                            {locale === "fr" ? "Exp :" : "Exp:"} {doc.expires_at}
                          </p>
                        )}
                      </div>
                      {canUpdate && (
                        <button
                          type="button"
                          onClick={() => void apiFetch(`/clients/${clientId}/documents/${doc.id}`, { method: "DELETE" }).then(loadClient)}
                          className="rounded-lg p-1.5 text-gray-400 hover:text-error-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === "notes" && (
              <div className="space-y-5">
                {canUpdate && !client.deleted_at && (
                  <form
                    onSubmit={handleAddNote}
                    className="space-y-3 rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
                  >
                    <div className="flex flex-wrap gap-2">
                      {CHANNELS.map((ch) => (
                        <button
                          key={ch}
                          type="button"
                          onClick={() => setNoteChannel(ch)}
                          className={`rounded-full border px-3 py-1 text-xs font-medium ${
                            noteChannel === ch
                              ? "border-brand-300 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                              : "border-gray-200 text-gray-600 dark:border-gray-700 dark:text-gray-300"
                          }`}
                        >
                          {t(`channels.${ch}`)}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <Input
                        required
                        value={noteContent}
                        onChange={(e) => setNoteContent(e.target.value)}
                        placeholder={locale === "fr" ? "Ajouter une note ou compte-rendu..." : "Add a note or call summary..."}
                      />
                      <Button type="submit" className="gap-1.5">
                        <MessageSquare className="h-4 w-4" />
                        {locale === "fr" ? "Ajouter" : "Post"}
                      </Button>
                    </div>
                  </form>
                )}

                <div className="space-y-3">
                  {(client.note_entries ?? []).map((n) => (
                    <div
                      key={n.id}
                      className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
                    >
                      <div className="flex items-center gap-2">
                        <Badge variant="brand">{t(`channels.${n.channel}`)}</Badge>
                        <span className="text-xs text-gray-400">
                          {[n.author, n.occurred_at ? new Date(n.occurred_at).toLocaleString(locale) : null]
                            .filter(Boolean)
                            .join(" • ")}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-gray-700 dark:text-gray-200">{n.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {client && (
        <ClientFormModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          onSaved={() => void loadClient()}
          initial={client}
          locale={locale}
        />
      )}

      {archiveOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleArchive}
            className="w-full max-w-md space-y-4 rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900"
          >
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              {locale === "fr" ? "Archiver le tiers (RG-04)" : "Archive party (RG-04)"}
            </h2>
            <Input
              required
              minLength={3}
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
              placeholder={locale === "fr" ? "Motif obligatoire..." : "Mandatory reason..."}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setArchiveOpen(false)}>
                {locale === "fr" ? "Annuler" : "Cancel"}
              </Button>
              <Button type="submit">{locale === "fr" ? "Archiver" : "Archive"}</Button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
