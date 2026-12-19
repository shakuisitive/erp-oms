export const PAGE_SIZE = 20;

export type SearchParams = Record<string, string | string[] | undefined>;

type Param = string | string[] | undefined;

/** First value of a search param (Next gives arrays for repeated keys). */
export const firstParam = (v: Param) => (Array.isArray(v) ? v[0] : v);

/** "3" -> 3; anything missing, non-numeric, fractional, zero or negative -> 1. */
export function parsePage(raw: Param): number {
  const v = firstParam(raw);
  if (!v || !/^\d+$/.test(v)) return 1;
  const n = Number(v);
  return Number.isSafeInteger(n) && n >= 1 ? n : 1;
}

/** Inclusive row range for Supabase `.range(from, to)`; page is 1-based. */
export function pageRange(page: number, size = PAGE_SIZE): [number, number] {
  return [(page - 1) * size, page * size - 1];
}

/** At least 1, so an empty list reads "Page 1 of 1". */
export const totalPages = (count: number, size = PAGE_SIZE) => Math.max(1, Math.ceil(count / size));

/** Accepts the param only if it is one of the allowed values, else "" (no filter). */
export function parseChoice(raw: Param, allowed: readonly string[]): string {
  const v = firstParam(raw);
  return v && allowed.includes(v) ? v : "";
}

/** Builds "?a=b&page=2"; empty values and page 1 are omitted. Returns "" when nothing is left. */
export function buildQuery(params: Record<string, string | number | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === "" || (k === "page" && Number(v) === 1)) continue;
    q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}
