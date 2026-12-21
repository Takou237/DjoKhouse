import { redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const safeLocale = locale === "en" ? "en" : "fr";

  redirect(`/${safeLocale}/login`);
}
