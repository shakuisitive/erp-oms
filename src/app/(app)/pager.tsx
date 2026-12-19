import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildQuery, totalPages } from "@/lib/pagination";

type Params = Record<string, string | number | undefined>;

/**
 * Throws on a failed page query, except a page past the end (PostgREST PGRST103),
 * which redirects to the first page with the same filters.
 */
export function checkPageQuery(error: { code?: string; message: string } | null, basePath: string, filters: Params = {}) {
  if (!error) return;
  if (error.code === "PGRST103" || /range not satisfiable/i.test(error.message)) redirect(`${basePath}${buildQuery(filters)}`);
  throw new Error(error.message);
}

export function Pager({ basePath, page, count, filters = {} }: { basePath: string; page: number; count: number; filters?: Params }) {
  const pages = totalPages(count);
  const href = (p: number) => `${basePath}${buildQuery({ ...filters, page: p })}`;
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">
        Page {page} of {pages} · {count} total
      </span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Button variant="outline" size="sm" render={<Link href={href(page - 1)} />}>
            <ChevronLeft /> Previous
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            <ChevronLeft /> Previous
          </Button>
        )}
        {page < pages ? (
          <Button variant="outline" size="sm" render={<Link href={href(page + 1)} />}>
            Next <ChevronRight />
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            Next <ChevronRight />
          </Button>
        )}
      </div>
    </div>
  );
}
