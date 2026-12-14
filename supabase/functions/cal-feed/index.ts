// Private calendar feed: the plans a person said yes to, repeating plans as real repeating events.
// Subscribe once: webcal://…/cal-feed?t=<token>
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const DAYS = ["", "MO", "TU", "WE", "TH", "FR", "SA", "SU"];
function fold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = []; let cur = "";
  for (const ch of line) {
    if (enc.encode(cur + ch).length > (out.length ? 74 : 75)) { out.push(cur); cur = ch; } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}
// IST calendar date of an instant, e.g. "2026-12-14"
const istDate = (d: Date) => new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);

Deno.serve(async (req) => {
  const t = new URL(req.url).searchParams.get("t") ?? "";
  const { data: tok } = t ? await db.from("tokens").select("user_id").eq("calendar", t).maybeSingle() : { data: null };
  if (!tok) return new Response("Not found", { status: 404 });

  const { data: mine } = await db.from("activity_people").select("activity_id").eq("user_id", tok.user_id).eq("status", "going");
  const ids = (mine ?? []).map((r) => r.activity_id);
  const { data: acts } = ids.length
    ? await db.from("activities").select("*").in("id", ids).eq("cancelled", false)
    : { data: [] as Record<string, unknown>[] };
  const { data: skips } = ids.length
    ? await db.from("session_skips").select("activity_id, occ_date").eq("user_id", tok.user_id).in("activity_id", ids)
    : { data: [] as { activity_id: number; occ_date: string }[] };

  const cutoff = Date.now() - 60 * 864e5;
  const now = stamp(new Date());
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//BO//Plans//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:Plans", "X-WR-TIMEZONE:Asia/Kolkata", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H",
  ];
  for (const a of acts ?? []) {
    const start = new Date(a.starts_at as string);
    const rep = a.repeat_freq as string;
    if (rep === "none" && start.getTime() < cutoff) continue;
    if (rep !== "none" && a.repeat_until && new Date(`${a.repeat_until}T23:59:59+05:30`).getTime() < cutoff) continue;
    const end = new Date(start.getTime() + (a.duration_min as number) * 60e3);
    const allDay = a.all_day === true;
    const dOnly = (d: Date) => istDate(d).replace(/-/g, "");
    lines.push("BEGIN:VEVENT", `UID:plan-${a.id}@bo`, `DTSTAMP:${now}`,
      allDay ? `DTSTART;VALUE=DATE:${dOnly(start)}` : `DTSTART:${stamp(start)}`,
      allDay ? `DTEND;VALUE=DATE:${dOnly(end)}` : `DTEND:${stamp(end)}`,
      fold(`SUMMARY:${esc(`${a.emoji} ${a.title}`)}`));
    if (a.place) lines.push(fold(`LOCATION:${esc(a.place as string)}`));
    const atts = (Array.isArray(a.attachments) ? a.attachments : []) as { name: string; url: string }[];
    const desc = [a.description as string | null, ...atts.map((f) => `${f.name}: ${f.url}`)].filter(Boolean).join("\n");
    if (desc) lines.push(fold(`DESCRIPTION:${esc(desc)}`));
    for (const f of atts) lines.push(fold(`ATTACH:${f.url}`));
    if (rep !== "none") {
      let rule = `RRULE:FREQ=${rep.toUpperCase()};INTERVAL=${a.repeat_interval}`;
      const days = (a.repeat_days as number[]) ?? [];
      if (rep === "weekly" && days.length) rule += `;BYDAY=${days.map((d) => DAYS[d]).join(",")}`;
      if (a.repeat_until) rule += `;UNTIL=${String(a.repeat_until).replace(/-/g, "")}T182959Z`;
      else if (a.repeat_count) rule += `;COUNT=${a.repeat_count}`;
      lines.push(rule);
      // Skipped sessions: same time of day as the first session.
      const offsetMs = start.getTime() - new Date(`${istDate(start)}T00:00:00+05:30`).getTime();
      for (const s of (skips ?? []).filter((k) => k.activity_id === a.id)) {
        lines.push(allDay ? `EXDATE;VALUE=DATE:${String(s.occ_date).replace(/-/g, "")}` : `EXDATE:${stamp(new Date(new Date(`${s.occ_date}T00:00:00+05:30`).getTime() + offsetMs))}`);
      }
    }
    if (!allDay) lines.push("BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", fold(`DESCRIPTION:${esc(a.title as string)}`), "END:VALARM");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.join("\r\n") + "\r\n", {
    headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "no-cache" },
  });
});
