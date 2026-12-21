"use client";

import { FormEvent, useState } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  apiFetch,
  ApiError,
  type ClientCategory,
  type ClientItem,
} from "@/lib/api";

export const CLIENT_CATEGORIES: ClientCategory[] = [
  "tenant",
  "owner",
  "buyer",
  "prospect",
  "guarantor",
  "supplier",
  "partner",
];

interface ClientFormModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (client: ClientItem) => void;
  initial?: ClientItem | null;
  locale: string;
}

export function ClientFormModal({
  open,
  onClose,
  onSaved,
  initial,
  locale,
}: ClientFormModalProps) {
  const t = useTranslations("clients");
  const isEdit = Boolean(initial);

  const [isCompany, setIsCompany] = useState(initial?.is_company ?? false);
  const [categories, setCategories] = useState<ClientCategory[]>(
    initial?.categories ?? ["tenant"],
  );
  const [civility, setCivility] = useState(initial?.civility ?? "M.");
  const [firstName, setFirstName] = useState(initial?.first_name ?? "");
  const [lastName, setLastName] = useState(initial?.last_name ?? "");
  const [profession, setProfession] = useState(initial?.profession ?? "");
  const [employer, setEmployer] = useState(initial?.employer ?? "");
  const [monthlyIncome, setMonthlyIncome] = useState(
    initial?.monthly_income_xaf?.toString() ?? "",
  );
  const [idType, setIdType] = useState(initial?.id_type ?? "cni");
  const [idNumber, setIdNumber] = useState(initial?.id_number ?? "");

  const [companyName, setCompanyName] = useState(initial?.company_name ?? "");
  const [legalForm, setLegalForm] = useState(initial?.legal_form ?? "SARL");
  const [rccm, setRccm] = useState(initial?.rccm ?? "");
  const [niu, setNiu] = useState(initial?.niu ?? "");
  const [legalRep, setLegalRep] = useState(initial?.legal_representative ?? "");

  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [city, setCity] = useState(initial?.city ?? "Douala");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [supplierSpecialty, setSupplierSpecialty] = useState(
    initial?.supplier_specialty ?? "",
  );
  const [paymentTerms, setPaymentTerms] = useState(initial?.payment_terms ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const toggleCategory = (cat: ClientCategory) => {
    setCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  };

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (categories.length === 0) {
      setError(
        locale === "fr"
          ? "Sélectionnez au moins une catégorie."
          : "Select at least one category.",
      );
      return;
    }
    setError(null);
    setSubmitting(true);

    const payload = {
      is_company: isCompany,
      categories,
      civility: isCompany ? null : civility,
      first_name: isCompany ? null : firstName.trim(),
      last_name: isCompany ? null : lastName.trim(),
      profession: isCompany ? null : profession.trim() || null,
      employer: isCompany ? null : employer.trim() || null,
      monthly_income_xaf:
        !isCompany && monthlyIncome ? Number(monthlyIncome) : null,
      id_type: isCompany ? null : idType,
      id_number: isCompany ? null : idNumber.trim() || null,
      company_name: isCompany ? companyName.trim() : null,
      legal_form: isCompany ? legalForm.trim() || null : null,
      rccm: isCompany ? rccm.trim() : null,
      niu: isCompany ? niu.trim() : null,
      legal_representative: isCompany ? legalRep.trim() || null : null,
      phone: phone.trim() || null,
      email: email.trim() || null,
      city: city.trim() || null,
      address: address.trim() || null,
      supplier_specialty: categories.includes("supplier")
        ? supplierSpecialty.trim() || null
        : null,
      payment_terms: categories.includes("supplier")
        ? paymentTerms.trim() || null
        : null,
      notes: notes.trim() || null,
    };

    try {
      const saved = isEdit
        ? await apiFetch<ClientItem>(`/clients/${initial!.id}`, {
            method: "PUT",
            body: JSON.stringify(payload),
          })
        : await apiFetch<ClientItem>("/clients", {
            method: "POST",
            body: JSON.stringify(payload),
          });
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Erreur lors de l'enregistrement.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xl dark:border-gray-800 dark:bg-gray-900">
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 dark:border-gray-800">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            {isEdit ? t("editClient") : t("newClient")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {error && <Alert variant="error">{error}</Alert>}

          {/* Type switch */}
          <div className="inline-flex rounded-xl border border-gray-200 bg-gray-50 p-1 dark:border-gray-800 dark:bg-gray-950">
            <button
              type="button"
              onClick={() => setIsCompany(false)}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${
                !isCompany
                  ? "bg-white text-brand-700 shadow-xs dark:bg-gray-900 dark:text-brand-300"
                  : "text-gray-500 dark:text-gray-400"
              }`}
            >
              {t("individual")}
            </button>
            <button
              type="button"
              onClick={() => setIsCompany(true)}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${
                isCompany
                  ? "bg-white text-brand-700 shadow-xs dark:bg-gray-900 dark:text-brand-300"
                  : "text-gray-500 dark:text-gray-400"
              }`}
            >
              {t("company")}
            </button>
          </div>

          {/* Multi-categories */}
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-gray-400">
              {locale === "fr" ? "Catégories *" : "Categories *"}
            </label>
            <div className="flex flex-wrap gap-2">
              {CLIENT_CATEGORIES.map((cat) => {
                const active = categories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      active
                        ? "border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-300"
                        : "border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300"
                    }`}
                  >
                    {t(`categories.${cat}`)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Adaptive fields */}
          {!isCompany ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Civilité" : "Title"}
                </label>
                <select
                  value={civility}
                  onChange={(e) => setCivility(e.target.value)}
                  className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                >
                  <option value="M.">M.</option>
                  <option value="Mme">Mme</option>
                  <option value="Mlle">Mlle</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Prénom *" : "First name *"}
                </label>
                <Input required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Nom *" : "Last name *"}
                </label>
                <Input required value={lastName} onChange={(e) => setLastName(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Profession" : "Profession"}
                </label>
                <Input value={profession} onChange={(e) => setProfession(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Employeur" : "Employer"}
                </label>
                <Input value={employer} onChange={(e) => setEmployer(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Revenu mensuel (XAF)" : "Monthly income"}
                </label>
                <Input type="number" value={monthlyIncome} onChange={(e) => setMonthlyIncome(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Pièce d'identité" : "ID type"}
                </label>
                <select
                  value={idType}
                  onChange={(e) => setIdType(e.target.value)}
                  className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                >
                  <option value="cni">CNI</option>
                  <option value="passport">Passeport</option>
                  <option value="residence_permit">Carte de séjour</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Numéro de pièce" : "ID number"}
                </label>
                <Input value={idNumber} onChange={(e) => setIdNumber(e.target.value)} />
              </div>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Raison sociale *" : "Company name *"}
                </label>
                <Input required value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Forme juridique" : "Legal form"}
                </label>
                <Input value={legalForm} onChange={(e) => setLegalForm(e.target.value)} placeholder="SARL, SA, SCI..." />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  RCCM *
                </label>
                <Input required value={rccm} onChange={(e) => setRccm(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  NIU *
                </label>
                <Input required value={niu} onChange={(e) => setNiu(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Représentant légal" : "Legal representative"}
                </label>
                <Input value={legalRep} onChange={(e) => setLegalRep(e.target.value)} />
              </div>
            </div>
          )}

          {/* Contact details */}
          <div className="grid gap-4 border-t border-gray-100 pt-4 sm:grid-cols-2 dark:border-gray-800">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                {locale === "fr" ? "Téléphone" : "Phone"}
              </label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+237 6XX XXX XXX" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                Email
              </label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                {locale === "fr" ? "Ville" : "City"}
              </label>
              <Input value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                {locale === "fr" ? "Adresse" : "Address"}
              </label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} />
            </div>
          </div>

          {categories.includes("supplier") && (
            <div className="grid gap-4 border-t border-gray-100 pt-4 sm:grid-cols-2 dark:border-gray-800">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Spécialité fournisseur" : "Supplier specialty"}
                </label>
                <Input value={supplierSpecialty} onChange={(e) => setSupplierSpecialty(e.target.value)} placeholder="Plomberie, BTP, Électricité..." />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Conditions de paiement" : "Payment terms"}
                </label>
                <Input value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} placeholder="Net 30 jours" />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3.5 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-gray-100 pt-4 dark:border-gray-800">
            <Button type="button" variant="outline" onClick={onClose}>
              {locale === "fr" ? "Annuler" : "Cancel"}
            </Button>
            <Button type="submit" isLoading={submitting}>
              {isEdit
                ? locale === "fr" ? "Enregistrer" : "Save"
                : locale === "fr" ? "Créer le tiers" : "Create party"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
