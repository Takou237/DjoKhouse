import Link from "next/link";

export function BrandLogo({
  href,
  size = "md",
}: {
  href?: string;
  size?: "sm" | "md" | "lg";
}) {
  const height =
    size === "sm" ? "h-12" : size === "lg" ? "h-24" : "h-20";

  const content = (
    <span className="inline-flex items-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/djokhouse-logo.png"
        alt="DjoKhouse SARL"
        className={`${height} w-auto object-contain dark:hidden`}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/djokhouse-logo-dark.png"
        alt="DjoKhouse SARL"
        className={`hidden ${height} w-auto object-contain dark:block`}
      />
    </span>
  );

  if (href) {
    return (
      <Link href={href} className="inline-flex items-center">
        {content}
      </Link>
    );
  }

  return content;
}
