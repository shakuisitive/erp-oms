import { Suspense } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TableSkeleton } from "../table-skeleton";
import { TransfersTable } from "./transfers-table";

export const metadata = { title: "Stock transfers" };

export default function StockTransfersPage() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button render={<Link href="/stock-transfers/new" />}>
          <Plus /> New stock transfer
        </Button>
      </div>
      <Suspense fallback={<TableSkeleton />}>
        <TransfersTable />
      </Suspense>
    </div>
  );
}
