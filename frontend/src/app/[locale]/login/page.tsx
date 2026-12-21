"use client";

import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { apiFetch, ApiError, ensureCsrfCookie, type AuthUser } from "@/lib/api";
import { AuthLayout } from "@/components/ui/auth-layout";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
      setError(err instanceof ApiError ? err.message : t("common.offline"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title={t("auth.loginTitle")}
      subtitle={t("auth.loginSubtitle")}
      tagline={t("app.slogan")}
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-5">
        {error && <Alert variant="error">{error}</Alert>}

        <Input
          label={t("auth.email")}
          type="email"
          name="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nom@djokhouse.cm"
        />

        <Input
          label={t("auth.password")}
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••••"
        />

        <Button type="submit" isLoading={submitting} fullWidth>
          {submitting ? t("auth.signingIn") : t("auth.submit")}
        </Button>
      </form>
    </AuthLayout>
  );
}
