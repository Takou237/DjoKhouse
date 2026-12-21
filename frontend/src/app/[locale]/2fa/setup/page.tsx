"use client";

import { useState, useEffect, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { apiFetch, ApiError } from "@/lib/api";
import { AuthLayout } from "@/components/ui/auth-layout";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
    <AuthLayout
      title={
        recoveryCodes
          ? t("auth.recoveryCodesTitle")
          : t("auth.twoFactorSetupTitle")
      }
      subtitle={
        recoveryCodes
          ? t("auth.recoveryCodesDesc")
          : t("auth.twoFactorSetupDesc")
      }
      tagline={t("app.slogan")}
    >
      {error && <Alert variant="error" className="mb-5">{error}</Alert>}

      {recoveryCodes ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-gray-200 bg-gray-50 p-4 font-mono text-sm font-semibold text-gray-800 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100">
            {recoveryCodes.map((rc) => (
              <div
                key={rc}
                className="rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-center dark:border-gray-700 dark:bg-gray-900"
              >
                {rc}
              </div>
            ))}
          </div>
          <Button
            type="button"
            fullWidth
            onClick={() => router.push(`/${locale}/dashboard`)}
          >
            {t("auth.continueDashboard")}
          </Button>
        </div>
      ) : loading ? (
        <div className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
          {t("common.loading")}
        </div>
      ) : (
        <div className="space-y-5">
          {qrSvg && (
            <div
              className="mx-auto flex w-fit items-center justify-center rounded-2xl border border-gray-200 bg-white p-4 shadow-xs"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          )}

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5 text-center dark:border-gray-700 dark:bg-gray-800">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              {t("auth.secretKey")}
            </p>
            <p className="mt-1 break-all font-mono text-xs font-semibold text-gray-900 dark:text-white">
              {secret}
            </p>
          </div>

          <form onSubmit={onConfirm} className="space-y-4">
            <Input
              label={t("auth.verifyCode")}
              type="text"
              inputMode="numeric"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              className="text-center font-mono text-lg tracking-widest"
            />
            <Button type="submit" fullWidth>
              {t("auth.enable2fa")}
            </Button>
          </form>
        </div>
      )}
    </AuthLayout>
  );
}
