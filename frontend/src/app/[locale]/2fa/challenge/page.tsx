"use client";

import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";

export default function TwoFactorChallengePage() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await apiFetch("/auth/2fa/challenge", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      router.push(`/${locale}/dashboard`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.offline"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-djk-border bg-white p-8 shadow-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-djk-gold-light text-djk-black">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-djk-black">
            {t("auth.challengeTitle")}
          </h1>
          <p className="mt-1 text-xs text-djk-gray">
            {t("auth.challengeDesc")}
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-djk-red/30 bg-djk-red-light px-3.5 py-2.5 text-sm text-djk-red">
            {error}
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-4">
          <input
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={t("auth.codePlaceholder")}
            className="w-full rounded-lg border border-djk-border px-3 py-2.5 text-center font-mono text-base tracking-wider outline-none focus:border-djk-green focus:ring-2 focus:ring-djk-green/20"
          />
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-djk-green px-4 py-2.5 text-sm font-semibold text-white hover:bg-djk-green/90 disabled:opacity-60"
          >
            {t("auth.verify")}
          </button>
        </form>
      </div>
    </div>
  );
}
