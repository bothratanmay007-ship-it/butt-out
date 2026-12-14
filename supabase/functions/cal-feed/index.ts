// Private calendar feed: the plans a person said yes to. Subscribe once: webcal://…/cal-feed?t=<token>
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
// Fold long lines at 75 octets as RFC 5545 asks.
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = []; let cur = "";
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > (out.length ? 74 : 75)) { out.push(cur); cur = ch; } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}

Deno.serve(async (req) => {
  const t = new URL(req.url).searchParams.get("t") ?? "";
  const { data: tok } = t ? await db.from("tokens").select("user_id").eq("calendar", t).maybeSingle() : { data: null };
  if (!tok) return new Response("Not found", { status: 404 });

  const since = new Date(Date.now() - 60 * 864e5).toISOString();
  const { data: mine } = await db.from("activity_people").select("activity_id")
    .eq("user_id", tok.user_id).eq("status", "going");
  const ids = (mine ?? []).map((r) => r.activity_id);
  const { data: acts } = ids.length
    ? await db.from("activities").select("*").in("id", ids).eq("cancelled", false).gte("starts_at", since)
    : { data: [] as Record<string, unknown>[] };

  const now = stamp(new Date());
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//BO//Plans//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:Plans", "X-WR-TIMEZONE:Asia/Kolkata", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H",
  ];
  for (const a of acts ?? []) {
    const start = new Date(a.starts_at as string);
    const end = new Date(start.getTime() + (a.duration_min as number) * 60e3);
    lines.push("BEGIN:VEVENT", `UID:plan-${a.id}@bo`, `DTSTAMP:${now}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
      fold(`SUMMARY:${esc(`${a.emoji} ${a.title}`)}`));
    if (a.place) lines.push(fold(`LOCATION:${esc(a.place as string)}`));
    lines.push("BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", fold(`DESCRIPTION:${esc(a.title as string)}`), "END:VALARM", "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.join("\r\n") + "\r\n", {
    headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "no-cache" },
  });
});
