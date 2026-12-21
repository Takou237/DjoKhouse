"use client";

import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { apiFetch, ApiError } from "@/lib/api";
import { AuthLayout } from "@/components/ui/auth-layout";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
    <AuthLayout
      title={t("auth.challengeTitle")}
      subtitle={t("auth.challengeDesc")}
      tagline={t("app.slogan")}
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-5">
        {error && <Alert variant="error">{error}</Alert>}

        <Input
          type="text"
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={t("auth.codePlaceholder")}
          className="text-center font-mono text-lg tracking-widest"
        />

        <Button type="submit" isLoading={submitting} fullWidth>
          {t("auth.verify")}
        </Button>
      </form>
    </AuthLayout>
  );
}
