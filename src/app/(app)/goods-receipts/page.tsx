import { Suspense } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TableSkeleton } from "../table-skeleton";
import { ReceiptsTable } from "./receipts-table";

export const metadata = { title: "Goods receipts" };

export default function GoodsReceiptsPage() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button render={<Link href="/goods-receipts/new" />}>
          <Plus /> New goods receipt
        </Button>
      </div>
      <Suspense fallback={<TableSkeleton />}>
        <ReceiptsTable />
      </Suspense>
    </div>
  );
}
