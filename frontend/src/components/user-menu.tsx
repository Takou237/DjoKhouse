"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  Languages,
  LogOut,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";

export function UserMenu() {
  const t = useTranslations();
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  if (!user) return null;

  const switchLocale = (target: "fr" | "en") => {
    if (target === locale) return;
    const segments = pathname.split("/");
    if (segments[1] === "fr" || segments[1] === "en") {
      segments[1] = target;
      router.push(segments.join("/") || `/${target}`);
    } else {
      router.push(`/${target}`);
    }
    setOpen(false);
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex min-w-0 items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-gray-100 sm:px-2 dark:hover:bg-gray-800"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700 dark:bg-brand-500/20 dark:text-brand-300">
          {user.name.charAt(0).toUpperCase()}
        </span>
        <span className="hidden min-w-0 max-w-[10.5rem] text-left sm:block">
          <span className="block truncate text-sm font-medium text-gray-800 dark:text-gray-100">
            {user.name}
          </span>
          <span className="block truncate text-xs text-gray-500 dark:text-gray-400">
            {user.roles[0] ?? "—"}
          </span>
        </span>
        {user.two_factor_enabled ? (
          <ShieldCheck
            className="hidden h-4 w-4 shrink-0 text-success-500 sm:block"
            aria-label="2FA ON"
          />
        ) : user.two_factor_required ? (
          <ShieldAlert
            className="hidden h-4 w-4 shrink-0 text-warning-500 sm:block"
            aria-label="2FA OFF"
          />
        ) : null}
        <ChevronDown className="hidden h-4 w-4 shrink-0 text-gray-400 sm:block" />
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-60 rounded-xl border border-gray-100 bg-white py-2 shadow-lg dark:border-gray-800 dark:bg-gray-900">
          <div className="border-b border-gray-100 px-4 pb-2.5 pt-1 dark:border-gray-800">
            <p className="truncate text-sm font-semibold text-gray-800 dark:text-gray-100">
              {user.name}
            </p>
            <p className="truncate text-xs text-gray-500 dark:text-gray-400">
              {user.email}
            </p>
          </div>

          <div className="border-b border-gray-100 px-4 py-2 dark:border-gray-800">
            <p className="flex items-center gap-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
              <Languages className="h-3.5 w-3.5" />
              Langue / Language
            </p>
            <div className="mt-1 flex flex-col gap-0.5">
              {(["fr", "en"] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => switchLocale(lang)}
                  className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-sm transition-colors ${
                    locale === lang
                      ? "bg-brand-50 font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                      : "text-gray-600 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800"
                  }`}
                >
                  <span>{lang === "fr" ? "Français" : "English"}</span>
                  {locale === lang && <Check className="h-4 w-4" />}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              void logout();
            }}
            className="mt-1 flex w-full items-center gap-2 px-4 py-2 text-left text-sm font-medium text-error-600 transition-colors hover:bg-gray-50 dark:text-error-500 dark:hover:bg-gray-800"
          >
            <LogOut className="h-4 w-4" />
            {t("nav.logout")}
          </button>
        </div>
      )}
    </div>
  );
}
