import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { ProductsTable } from "./products-table";
import { SyncPanel } from "./sync-panel";

export const metadata = { title: "Products" };

// The page shell is static; the data streams in below (see README conventions).
export default function ProductsPage() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Suspense fallback={<Skeleton className="h-8 w-40" />}>
          <SyncPanel />
        </Suspense>
      </div>
      <Suspense fallback={<TableSkeleton />}>
        <ProductsTable />
      </Suspense>
    </div>
  );
}

function TableSkeleton() {
  return (
    <Card className="py-0">
      <CardContent className="flex flex-col gap-3 p-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-6 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}
