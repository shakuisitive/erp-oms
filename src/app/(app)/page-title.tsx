"use client";

import { usePathname } from "next/navigation";

const TITLES: Record<string, string> = { "/products": "Products" };

export function PageTitle() {
  const pathname = usePathname();
  return <h1 className="text-sm font-semibold">{TITLES[pathname] ?? ""}</h1>;
}
