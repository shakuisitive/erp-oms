/** Supabase's untyped client types embedded to-one relations as arrays; at runtime they are single objects. */
export function one<T>(rel: T | T[] | null | undefined): T | undefined {
  return Array.isArray(rel) ? rel[0] : (rel ?? undefined);
}
