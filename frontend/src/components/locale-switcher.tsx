"use client";

import { useLocale } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { Globe } from "lucide-react";

export function LocaleSwitcher() {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  const toggle = (nextLocale: "fr" | "en") => {
    if (nextLocale === locale) return;
    const segments = pathname.split("/");
    if (segments[1] === "fr" || segments[1] === "en") {
      segments[1] = nextLocale;
      router.push(segments.join("/") || `/${nextLocale}`);
    } else {
      router.push(`/${nextLocale}${pathname}`);
    }
  };

  return (
    <div className="inline-flex items-center gap-1 rounded-lg border border-djk-border bg-white p-1 text-xs font-semibold">
      <Globe className="ml-1 h-3.5 w-3.5 text-djk-gray" aria-hidden />
      <button
        type="button"
        onClick={() => toggle("fr")}
        className={`rounded-md px-2 py-1 transition ${
          locale === "fr"
            ? "bg-djk-green text-white"
            : "text-djk-gray hover:bg-djk-gray-light"
        }`}
      >
        FR
      </button>
      <button
        type="button"
        onClick={() => toggle("en")}
        className={`rounded-md px-2 py-1 transition ${
          locale === "en"
            ? "bg-djk-green text-white"
            : "text-djk-gray hover:bg-djk-gray-light"
        }`}
      >
        EN
      </button>
    </div>
  );
}
