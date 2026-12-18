"use client";

import { usePathname } from "next/navigation";

const TITLES: { match: RegExp; title: string; description: string }[] = [
  { match: /^\/products$/, title: "Products", description: "Catalogue of products and variants (read-only)" },
  { match: /^\/goods-receipts$/, title: "Goods receipts", description: "Stock received from Suppliers into the Warehouse" },
  { match: /^\/goods-receipts\/new$/, title: "New goods receipt", description: "Record Stock arriving at the Warehouse" },
  { match: /^\/goods-receipts\/[^/]+$/, title: "Goods receipt", description: "Read-only record of a goods receipt" },
  { match: /^\/stock-transfers$/, title: "Stock transfers", description: "Stock moving from the Warehouse to the Outlet" },
  { match: /^\/stock-transfers\/new$/, title: "New stock transfer", description: "Dispatch Stock from the Warehouse; it is In transit until received" },
  { match: /^\/stock-transfers\/[^/]+$/, title: "Stock transfer", description: "Lines, status and Receive at the Outlet" },
  { match: /^\/orders$/, title: "Orders", description: "Online and In-store Orders" },
  { match: /^\/orders\/new$/, title: "New order", description: "Confirming an Order Reserves Stock at the allocated Locations" },
  { match: /^\/orders\/[^/]+$/, title: "Order", description: "Lines, totals, Fulfilments and Cancel while Confirmed" },
  { match: /^\/fulfilments$/, title: "Fulfilments", description: "Pending Fulfilments by Location; Mark fulfilled when picked and handed over" },
  { match: /^\/inventory$/, title: "Inventory", description: "Stock by Variant and Location" },
  { match: /^\/inventory\/[^/]+$/, title: "Stock movements", description: "Every change in Stock for one Variant" },
];

function useTitle() {
  const pathname = usePathname();
  return TITLES.find((t) => t.match.test(pathname));
}

export function PageTitle() {
  const page = useTitle();
  return <h1 className="text-sm font-semibold">{page?.title ?? ""}</h1>;
}

export function PageHeading() {
  const page = useTitle();
  if (!page) return null;
  return (
    <div className="mb-6">
      <h2 className="text-2xl font-semibold tracking-tight">{page.title}</h2>
      <p className="text-sm text-muted-foreground">{page.description}</p>
    </div>
  );
}
