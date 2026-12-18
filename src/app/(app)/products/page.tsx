import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { ProductsTable } from "./products-table";

export const metadata = { title: "Products" };

// The page shell is static; the data streams in below (see README conventions).
export default function ProductsPage() {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <ProductsTable />
    </Suspense>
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
