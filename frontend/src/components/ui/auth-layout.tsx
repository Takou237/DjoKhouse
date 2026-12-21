import type { ReactNode } from "react";
import { Building2, FileText, ShieldCheck, Wallet } from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";
import { LocaleSwitcher } from "@/components/locale-switcher";

export function AuthLayout({
  title,
  subtitle,
  children,
  tagline = "Un Camerounais, un terrain",
  taglineSub = "Plateforme interne unifiée de gestion locative, promotion, contrats PDF et trésorerie FCFA.",
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  tagline?: string;
  taglineSub?: string;
}) {
  const pillars = [
    { icon: Building2, label: "Patrimoine & Lots" },
    { icon: FileText, label: "Contrats PDF brandés" },
    { icon: Wallet, label: "Trésorerie XAF" },
    { icon: ShieldCheck, label: "Sécurité & RBAC" },
  ];

  return (
    <div className="flex min-h-screen w-full bg-white dark:bg-gray-900">
      {/* Colonne formulaire (style PEKEGNO / TailAdmin) */}
      <div className="flex w-full flex-col justify-between px-6 py-6 lg:w-1/2 lg:px-16">
        <div className="flex items-center justify-end">
          <LocaleSwitcher />
        </div>

        <div className="mx-auto w-full max-w-md py-8">
          <div className="mb-8">
            <BrandLogo size="lg" />
          </div>

          <div className="mb-8">
            <h1 className="text-2xl font-semibold text-gray-900 dark:text-white sm:text-[28px]">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                {subtitle}
              </p>
            )}
          </div>

          {children}
        </div>

        <p className="text-center text-xs text-gray-400 lg:text-left">
          © {new Date().getFullYear()} DjoKhouse SARL • Africa/Douala (UTC+1)
        </p>
      </div>

      {/* Colonne illustration avec logo DjoKhouse directement sur le fond vert */}
      <div className="relative hidden w-1/2 overflow-hidden bg-brand-900 lg:flex lg:items-center lg:justify-center">
        <div className="absolute inset-0 bg-gradient-to-br from-brand-700 via-brand-900 to-gray-950" />
        {/* Motif architectural subtil */}
        <div
          className="absolute inset-0 opacity-10"
          style={{
            backgroundImage:
              "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brand-400/20 blur-3xl" />
        <div className="absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-djk-gold/15 blur-3xl" />

        <div className="relative z-10 max-w-md px-10 text-white">
          <div className="mb-8">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/djokhouse-logo-dark.png"
              alt="Logo DjoKhouse SARL"
              className="h-32 w-auto object-contain drop-shadow-md"
            />
          </div>

          <h2 className="text-3xl font-semibold leading-tight tracking-tight">
            {tagline}
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-brand-100/90">
            {taglineSub}
          </p>

          <div className="mt-8 grid grid-cols-2 gap-3">
            {pillars.map(({ icon: Icon, label }) => (
              <div
                key={label}
                className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-3 text-xs font-medium text-white/90 backdrop-blur-sm"
              >
                <Icon className="h-4 w-4 shrink-0 text-brand-300" />
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
