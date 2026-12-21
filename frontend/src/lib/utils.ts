import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formate un montant entier en FCFA (XAF) — RG-02 (aucune décimale).
 */
export function formatXaf(amount: number | bigint, locale: "fr" | "en" = "fr"): string {
  const num = typeof amount === "bigint" ? Number(amount) : Math.trunc(amount);
  const formatted = new Intl.NumberFormat(locale === "fr" ? "fr-CM" : "en-CM", {
    maximumFractionDigits: 0,
  }).format(num);
  return `${formatted} FCFA`;
}

/**
 * Formate une date UTC dans le fuseau Africa/Douala (UTC+1) — RG-03.
 */
export function formatDoualaDate(
  isoDate: string | Date,
  locale: "fr" | "en" = "fr",
  withTime = false,
): string {
  const date = typeof isoDate === "string" ? new Date(isoDate) : isoDate;
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    timeZone: "Africa/Douala",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(date);
}
