import { Suspense } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SearchParams } from "@/lib/pagination";
import { TableSkeleton } from "../table-skeleton";
import { TransfersTable } from "./transfers-table";

export const metadata = { title: "Stock transfers" };

export default function StockTransfersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button render={<Link href="/stock-transfers/new" />}>
          <Plus /> New stock transfer
        </Button>
      </div>
      <Suspense fallback={<TableSkeleton />}>
        <TransfersTable searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
