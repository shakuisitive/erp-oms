"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

export function SearchBox() {
  const router = useRouter();
  const pathname = usePathname();
  const q = useSearchParams().get("q") ?? "";
  return (
    <form
      className="relative max-w-sm"
      onSubmit={(e) => {
        e.preventDefault();
        const value = String(new FormData(e.currentTarget).get("q") ?? "").trim();
        router.replace(value ? `${pathname}?q=${encodeURIComponent(value)}` : pathname);
      }}
    >
      <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
      <Input key={q} name="q" defaultValue={q} placeholder="Search by title or SKU, then press Enter" className="pl-8" />
    </form>
  );
}
