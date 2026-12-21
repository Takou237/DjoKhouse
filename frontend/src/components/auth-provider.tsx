"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useCallback,
  type ReactNode,
} from "react";
import { apiFetch, ApiError, type AuthUser, type MeResponse } from "@/lib/api";

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  twoFactorVerified: boolean;
  twoFactorSetupRequired: boolean;
  twoFactorRequired: boolean;
  hasPermission: (permission: string) => boolean;
  hasRole: (role: string) => boolean;
  refetch: () => Promise<unknown>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const locale = useLocale();

  const { data, isLoading, refetch } = useQuery<MeResponse | null>({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      try {
        return await apiFetch<MeResponse>("/auth/me");
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          return null;
        }
        return null;
      }
    },
    retry: false,
    staleTime: 60_000,
  });

  const user = data?.user ?? null;

  const hasPermission = useCallback(
    (permission: string) => !!user?.permissions.includes(permission),
    [user],
  );

  const hasRole = useCallback(
    (role: string) => !!user?.roles.includes(role),
    [user],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } finally {
      queryClient.clear();
      router.push(`/${locale}/login`);
    }
  }, [locale, queryClient, router]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        twoFactorVerified: data?.two_factor_verified ?? false,
        twoFactorSetupRequired: data?.two_factor_setup_required ?? false,
        twoFactorRequired: data?.two_factor_required ?? false,
        hasPermission,
        hasRole,
        refetch,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
