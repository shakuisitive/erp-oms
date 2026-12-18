"use client";

import { usePathname } from "next/navigation";

const TITLES: Record<string, { title: string; description: string }> = {
  "/products": { title: "Products", description: "Catalogue of products and variants (read-only)" },
};

export function PageTitle() {
  const page = TITLES[usePathname()];
  return <h1 className="text-sm font-semibold">{page?.title ?? ""}</h1>;
}

export function PageHeading() {
  const page = TITLES[usePathname()];
  if (!page) return null;
  return (
    <div className="mb-6">
      <h2 className="text-2xl font-semibold tracking-tight">{page.title}</h2>
      <p className="text-sm text-muted-foreground">{page.description}</p>
    </div>
  );
}
