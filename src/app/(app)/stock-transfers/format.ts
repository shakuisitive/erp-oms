/** "2026-12-20T10:15:00+00:00" -> "2026-12-20 10:15" (UTC). */
export const formatTimestamp = (ts: string | null) => (ts ? ts.slice(0, 16).replace("T", " ") : "—");
