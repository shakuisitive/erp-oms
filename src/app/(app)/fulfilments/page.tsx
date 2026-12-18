import { Suspense } from "react";
import { TableSkeleton } from "../table-skeleton";
import { FulfilmentsList } from "./fulfilments-list";

export const metadata = { title: "Fulfilments" };

export default function FulfilmentsPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <FulfilmentsList />
    </Suspense>
  );
}
