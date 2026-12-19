import { Suspense } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SearchParams } from "@/lib/pagination";
import { TableSkeleton } from "../table-skeleton";
import { OrdersList } from "./orders-list";

export const metadata = { title: "Orders" };

export default function OrdersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button render={<Link href="/orders/new" />}>
          <Plus /> New order
        </Button>
      </div>
      <Suspense fallback={<TableSkeleton />}>
        <OrdersList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
