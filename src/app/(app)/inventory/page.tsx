import { Suspense } from "react";
import { TableSkeleton } from "../table-skeleton";
import { InventoryTable } from "./inventory-table";
import { SearchBox } from "./search-box";

export const metadata = { title: "Inventory" };

export default function InventoryPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return (
    <div className="flex flex-col gap-4">
      <Suspense fallback={null}>
        <SearchBox />
      </Suspense>
      <Suspense fallback={<TableSkeleton />}>
        <InventoryTable searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
