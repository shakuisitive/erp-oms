import { Suspense } from "react";
import { TableSkeleton } from "../table-skeleton";
import { InventoryTable } from "./inventory-table";

export const metadata = { title: "Inventory" };

// The list is small, so the server loads every active Variant once and the search filters in the browser.
export default function InventoryPage() {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <InventoryTable />
    </Suspense>
  );
}
