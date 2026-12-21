"use client";

import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { apiFetch, ApiError, ensureCsrfCookie, type AuthUser } from "@/lib/api";
import { LocaleSwitcher } from "@/components/locale-switcher";

export default function LoginPage() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await ensureCsrfCookie();
      const res = await apiFetch<{
        user: AuthUser;
        two_factor_setup_required: boolean;
        two_factor_required: boolean;
      }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });

      if (res.two_factor_setup_required) {
        router.push(`/${locale}/2fa/setup`);
      } else if (res.two_factor_required) {
        router.push(`/${locale}/2fa/challenge`);
      } else {
        router.push(`/${locale}/dashboard`);
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : t("common.offline"),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <div className="flex h-1.5 w-full">
        <div className="w-1/3 bg-djk-green" />
        <div className="w-1/3 bg-djk-red" />
        <div className="w-1/3 bg-djk-gold" />
      </div>

      <div className="flex justify-end p-4">
        <LocaleSwitcher />
      </div>

      <div className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="w-full max-w-md rounded-2xl border border-djk-border bg-white p-8 shadow-sm">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-djk-green-light text-djk-green">
              <Lock className="h-6 w-6" />
            </div>
            <p className="text-xl font-extrabold text-djk-black">
              Djo<span className="text-djk-green">K</span>
              <span className="text-djk-red">hou</span>se
            </p>
            <h1 className="mt-2 text-lg font-bold text-djk-black">
              {t("auth.loginTitle")}
            </h1>
            <p className="mt-1 text-xs text-djk-gray">
              {t("auth.loginSubtitle")}
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-djk-red/30 bg-djk-red-light px-3.5 py-2.5 text-sm text-djk-red">
              {error}
            </div>
          )}

          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-djk-black">
                {t("auth.email")}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                className="w-full rounded-lg border border-djk-border px-3 py-2 text-sm outline-none focus:border-djk-green focus:ring-2 focus:ring-djk-green/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-djk-black">
                {t("auth.password")}
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                className="w-full rounded-lg border border-djk-border px-3 py-2 text-sm outline-none focus:border-djk-green focus:ring-2 focus:ring-djk-green/20"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-djk-green px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-djk-green/90 disabled:opacity-60"
            >
              {submitting ? t("auth.signingIn") : t("auth.submit")}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
