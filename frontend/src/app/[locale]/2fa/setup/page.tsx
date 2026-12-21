"use client";

import { useState, useEffect, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";

export default function TwoFactorSetupPage() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [secret, setSecret] = useState("");
  const [qrSvg, setQrSvg] = useState("");
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch<{ secret: string; qr_svg: string }>("/auth/2fa/setup", {
      method: "POST",
    })
      .then((res) => {
        if (!active) return;
        setSecret(res.secret);
        setQrSvg(res.qr_svg);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace(`/${locale}/login`);
          return;
        }
        setError(err instanceof ApiError ? err.message : t("common.offline"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [locale, router, t]);

  const onConfirm = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiFetch<{ recovery_codes: string[] }>(
        "/auth/2fa/confirm",
        {
          method: "POST",
          body: JSON.stringify({ code }),
        },
      );
      setRecoveryCodes(res.recovery_codes);
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.offline"));
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-djk-border bg-white p-8 shadow-sm">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-djk-green-light text-djk-green">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-djk-black">
              {recoveryCodes
                ? t("auth.recoveryCodesTitle")
                : t("auth.twoFactorSetupTitle")}
            </h1>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-djk-red/30 bg-djk-red-light px-3.5 py-2.5 text-sm text-djk-red">
            {error}
          </div>
        )}

        {recoveryCodes ? (
          <div className="space-y-5">
            <p className="text-sm text-djk-gray">
              {t("auth.recoveryCodesDesc")}
            </p>
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-djk-border bg-djk-gray-light p-4 font-mono text-sm font-semibold text-djk-black">
              {recoveryCodes.map((rc) => (
                <div key={rc} className="rounded bg-white px-2.5 py-1.5 text-center">
                  {rc}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => router.push(`/${locale}/dashboard`)}
              className="w-full rounded-lg bg-djk-green px-4 py-2.5 text-sm font-semibold text-white hover:bg-djk-green/90"
            >
              {t("auth.continueDashboard")}
            </button>
          </div>
        ) : loading ? (
          <p className="py-8 text-center text-sm text-djk-gray">
            {t("common.loading")}
          </p>
        ) : (
          <div className="space-y-5">
            <p className="text-sm text-djk-gray">
              {t("auth.twoFactorSetupDesc")}
            </p>

            {qrSvg && (
              <div
                className="mx-auto flex w-fit items-center justify-center rounded-xl border border-djk-border bg-white p-3"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            )}

            <div className="rounded-lg bg-djk-gray-light p-3 text-center">
              <p className="text-[11px] font-semibold uppercase text-djk-gray">
                {t("auth.secretKey")}
              </p>
              <p className="mt-1 break-all font-mono text-xs font-bold text-djk-black">
                {secret}
              </p>
            </div>

            <form onSubmit={onConfirm} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-djk-black">
                  {t("auth.verifyCode")}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-lg border border-djk-border px-3 py-2 text-center font-mono text-lg tracking-widest outline-none focus:border-djk-green focus:ring-2 focus:ring-djk-green/20"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-djk-green px-4 py-2.5 text-sm font-semibold text-white hover:bg-djk-green/90"
              >
                {t("auth.enable2fa")}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
