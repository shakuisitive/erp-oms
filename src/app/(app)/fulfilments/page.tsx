import { Suspense } from "react";
import type { SearchParams } from "@/lib/pagination";
import { TableSkeleton } from "../table-skeleton";
import { FulfilmentsList } from "./fulfilments-list";

export const metadata = { title: "Fulfilments" };

export default function FulfilmentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <FulfilmentsList searchParams={searchParams} />
    </Suspense>
  );
}
