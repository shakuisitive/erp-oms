import { Skeleton } from "@/components/ui/skeleton";

/** Fixed-width placeholder so the content doesn't shift when the real sidebar streams in. */
export function SidebarSkeleton() {
  return (
    <div className="hidden w-(--sidebar-width) shrink-0 border-r bg-sidebar md:block" aria-hidden>
      <div className="flex h-14 items-center gap-2 border-b px-3">
        <Skeleton className="size-7 rounded-md" />
        <Skeleton className="h-4 w-20" />
      </div>
      <div className="flex flex-col gap-6 p-3">
        {[1, 2, 3].map((g) => (
          <div key={g} className="flex flex-col gap-2">
            <Skeleton className="h-3 w-16" />
            {Array.from({ length: g === 2 ? 3 : g === 3 ? 2 : 1 }, (_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
