/** Fixed display time zone so server and client render the same text. */
export const DISPLAY_TIME_ZONE = "Asia/Karachi";
export const TIME_ZONE_LABEL = "PKT";

const formatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: DISPLAY_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "2026-12-20T10:15:00+00:00" -> "2026-12-20 15:15" (Asia/Karachi). */
export function formatTimestamp(ts: string | null) {
  if (!ts) return "—";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "—";
  const p = Object.fromEntries(formatter.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}
