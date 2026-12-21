import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  Building2,
  FileText,
  FolderKanban,
  LayoutDashboard,
  ShieldCheck,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ApiStatusBadge } from "@/components/api-status-badge";
import { formatXaf } from "@/lib/utils";

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const safeLocale = locale === "en" ? "en" : "fr";

  const modules = [
    { icon: LayoutDashboard, label: t("nav.dashboard"), phase: "P1" },
    { icon: Building2, label: t("nav.properties"), phase: "P1" },
    { icon: Users, label: t("nav.clients"), phase: "P1" },
    { icon: FolderKanban, label: t("nav.projects"), phase: "P1" },
    { icon: FileText, label: t("nav.contracts"), phase: "P1" },
    { icon: Wallet, label: t("nav.finance"), phase: "P1" },
    { icon: Wrench, label: t("nav.maintenance"), phase: "P3" },
    { icon: ShieldCheck, label: t("nav.admin"), phase: "P1" },
  ];

  const highlights = [
    {
      icon: Building2,
      title: t("home.cards.propertiesTitle"),
      desc: t("home.cards.propertiesDesc"),
      accent: "border-t-djk-green",
    },
    {
      icon: Wallet,
      title: t("home.cards.financeTitle"),
      desc: t("home.cards.financeDesc"),
      accent: "border-t-djk-gold",
    },
    {
      icon: FileText,
      title: t("home.cards.contractsTitle"),
      desc: t("home.cards.contractsDesc"),
      accent: "border-t-djk-red",
    },
    {
      icon: FolderKanban,
      title: t("home.cards.projectsTitle"),
      desc: t("home.cards.projectsDesc"),
      accent: "border-t-djk-black",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Bandeau tricolore discret */}
      <div className="flex h-1.5 w-full">
        <div className="w-1/3 bg-djk-green" />
        <div className="w-1/3 bg-djk-red" />
        <div className="w-1/3 bg-djk-gold" />
      </div>

      <header className="border-b border-djk-border bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div>
            <p className="text-xl font-extrabold tracking-tight text-djk-black">
              Djo<span className="text-djk-green">K</span>
              <span className="text-djk-red">hou</span>se{" "}
              <span className="text-xs font-semibold uppercase text-djk-gray">
                SARL
              </span>
            </p>
            <p className="text-xs text-djk-gray">{t("app.slogan")}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <ApiStatusBadge />
            <LocaleSwitcher />
            <Link
              href={`/${safeLocale}/login`}
              className="rounded-lg bg-djk-green px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-djk-green/90"
            >
              {t("common.signIn")}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <section className="rounded-2xl border border-djk-border bg-white p-6 shadow-sm sm:p-8">
          <span className="inline-flex items-center rounded-full bg-djk-green-light px-3 py-1 text-xs font-semibold text-djk-green">
            {t("common.phase0Badge")}
          </span>
          <h1 className="mt-4 text-2xl font-bold text-djk-black sm:text-3xl">
            {t("home.welcome")}
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-djk-gray sm:text-base">
            {t("home.description")}
          </p>

          <div className="mt-5 flex flex-wrap gap-3 text-xs font-medium text-djk-gray">
            <span className="rounded-md bg-djk-gray-light px-2.5 py-1">
              {t("common.currency")} — ex. {formatXaf(500000, safeLocale)}
            </span>
            <span className="rounded-md bg-djk-gray-light px-2.5 py-1">
              {t("common.timezone")}
            </span>
            <span className="rounded-md bg-djk-gray-light px-2.5 py-1">
              FR / EN
            </span>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {highlights.map(({ icon: Icon, title, desc, accent }) => (
            <div
              key={title}
              className={`rounded-xl border border-djk-border border-t-4 ${accent} bg-white p-5 shadow-sm`}
            >
              <Icon className="h-5 w-5 text-djk-black" aria-hidden />
              <h2 className="mt-3 text-sm font-bold text-djk-black">{title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-djk-gray">
                {desc}
              </p>
            </div>
          ))}
        </section>

        <section className="rounded-2xl border border-djk-border bg-white p-6 shadow-sm">
          <h2 className="text-sm font-bold uppercase tracking-wide text-djk-gray">
            {t("common.comingSoon")}
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {modules.map(({ icon: Icon, label, phase }) => (
              <div
                key={label}
                className="flex items-center justify-between rounded-lg border border-dashed border-djk-border bg-djk-gray-light/50 px-3.5 py-3 text-sm"
              >
                <span className="flex items-center gap-2.5 font-medium text-djk-black">
                  <Icon className="h-4 w-4 text-djk-green" aria-hidden />
                  {label}
                </span>
                <span className="rounded bg-djk-black px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {phase}
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
