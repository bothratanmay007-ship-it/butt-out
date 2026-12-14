// Google Calendar connection and sync.
//   GET  /gcal/start?s=<nonce>   → Google sign-in
//   GET  /gcal/callback          ← Google sends the person back here; we store access and sync
//   POST /gcal/sync              → sync everyone connected (idempotent; called after changes and every 15 min)
//   POST /gcal/disconnect        → (signed-in user) remove access and the BO Plans calendar
// Needs secrets GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (the same OAuth client used for Google sign-in).
import { createClient } from "npm:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const db = createClient(SB_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID") ?? "";
const CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET") ?? "";
const APP = "https://bothratanmay007-ship-it.github.io/butt-out/";
const REDIRECT = "https://cprvriofpklytbjpxujn.supabase.co/functions/v1/gcal/callback";
const SCOPE = "openid email https://www.googleapis.com/auth/calendar.app.created";
const API = "https://www.googleapis.com/calendar/v3";
const TZ = "Asia/Kolkata";
const DAYS = ["", "MO", "TU", "WE", "TH", "FR", "SA", "SU"];
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info" };

const back = (q: Record<string, string>) => Response.redirect(`${APP}?${new URLSearchParams(q)}`, 302);
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "content-type": "application/json" } });

// "2026-12-20T12:30:00.000Z" → "2026-12-20T18:00:00" (IST wall time)
const istLocal = (d: Date) => new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 19);
const istDate = (d: Date) => istLocal(d).slice(0, 10);

async function token(refresh: string): Promise<string> {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, refresh_token: refresh, grant_type: "refresh_token" }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error === "invalid_grant" ? "reconnect" : `token: ${j.error ?? r.status}`);
  return j.access_token;
}

async function g(access: string, method: string, path: string, body?: unknown) {
  const r = await fetch(API + path, {
    method, headers: { authorization: `Bearer ${access}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 204) return { status: 204, data: null };
  const data = await r.json().catch(() => null);
  return { status: r.status, data };
}

async function ensureCalendar(access: string, userId: string, calId: string | null): Promise<string> {
  if (calId) {
    const r = await g(access, "GET", `/calendars/${encodeURIComponent(calId)}`);
    if (r.status === 200) return calId;
  }
  const c = await g(access, "POST", "/calendars", { summary: "BO Plans", description: "Plans from BO. Managed automatically.", timeZone: TZ });
  if (c.status !== 200) throw new Error(`calendar: ${c.status}`);
  await db.from("gcal_events").delete().eq("user_id", userId);
  await db.from("gcal_links").update({ calendar_id: c.data.id }).eq("user_id", userId);
  // Make it orange, to match BO.
  await g(access, "PATCH", `/users/me/calendarList/${encodeURIComponent(c.data.id)}?colorRgbFormat=false`, { colorId: "6" });
  return c.data.id;
}

type Act = Record<string, unknown>;
function eventFor(a: Act, skips: string[]) {
  const start = new Date(a.starts_at as string);
  const end = new Date(start.getTime() + (a.duration_min as number) * 60e3);
  const allDay = a.all_day === true;
  const atts = (Array.isArray(a.attachments) ? a.attachments : []) as { name: string; url: string }[];
  const description = [a.description as string | null, ...atts.map((f) => `${f.name}: ${f.url}`), "", "From BO"].filter((x) => x !== null).join("\n").trim();
  const ev: Record<string, unknown> = {
    summary: `${a.emoji} ${a.title}`,
    location: (a.place as string) || undefined,
    description,
    start: allDay ? { date: istDate(start) } : { dateTime: istLocal(start), timeZone: TZ },
    end: allDay ? { date: istDate(end) } : { dateTime: istLocal(end), timeZone: TZ },
    reminders: allDay ? { useDefault: false, overrides: [] } : { useDefault: false, overrides: [{ method: "popup", minutes: 60 }] },
    source: { title: "BO", url: APP },
  };
  const rep = a.repeat_freq as string;
  if (rep !== "none") {
    let rule = `RRULE:FREQ=${rep.toUpperCase()};INTERVAL=${a.repeat_interval}`;
    const days = (a.repeat_days as number[]) ?? [];
    if (rep === "weekly" && days.length) rule += `;BYDAY=${days.map((d) => DAYS[d]).join(",")}`;
    if (a.repeat_until) rule += allDay ? `;UNTIL=${String(a.repeat_until).replace(/-/g, "")}` : `;UNTIL=${String(a.repeat_until).replace(/-/g, "")}T182959Z`;
    else if (a.repeat_count) rule += `;COUNT=${a.repeat_count}`;
    const rec = [rule];
    const time = istLocal(start).slice(10).replace(/:/g, ""); // "T180000"
    for (const d of skips) rec.push(allDay ? `EXDATE;VALUE=DATE:${d.replace(/-/g, "")}` : `EXDATE;TZID=${TZ}:${d.replace(/-/g, "")}${time}`);
    ev.recurrence = rec;
  }
  return ev;
}

async function hashOf(x: unknown) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(x)));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

async function syncUser(link: { user_id: string; refresh_token: string; calendar_id: string | null }) {
  const uid = link.user_id;
  try {
    const access = await token(link.refresh_token);
    const cal = await ensureCalendar(access, uid, link.calendar_id);
    const { data: mine } = await db.from("activity_people").select("activity_id").eq("user_id", uid).eq("status", "going");
    const ids = (mine ?? []).map((r) => r.activity_id as number);
    const { data: acts } = ids.length ? await db.from("activities").select("*").in("id", ids).eq("cancelled", false) : { data: [] as Act[] };
    const { data: skips } = ids.length ? await db.from("session_skips").select("activity_id, occ_date").eq("user_id", uid).in("activity_id", ids) : { data: [] };
    const { data: have } = await db.from("gcal_events").select("*").eq("user_id", uid);
    const cutoff = Date.now() - 30 * 864e5;
    const want = new Map<number, Act>();
    for (const a of acts ?? []) {
      if (a.repeat_freq === "none" && new Date(a.starts_at as string).getTime() < cutoff) continue;
      want.set(a.id as number, a);
    }
    const path = (id?: string) => `/calendars/${encodeURIComponent(cal)}/events${id ? "/" + encodeURIComponent(id) : ""}`;
    // Add or update
    for (const [id, a] of want) {
      const ev = eventFor(a, (skips ?? []).filter((s) => s.activity_id === id).map((s) => s.occ_date as string));
      const h = await hashOf(ev);
      const cur = (have ?? []).find((x) => x.activity_id === id);
      if (cur && cur.hash === h) continue;
      let r = cur ? await g(access, "PUT", path(cur.google_event_id), ev) : null;
      if (!r || r.status === 404 || r.status === 410) r = await g(access, "POST", path(), ev);
      if (r.status !== 200) throw new Error(`event ${id}: ${r.status} ${JSON.stringify(r.data?.error?.message ?? "")}`);
      await db.from("gcal_events").upsert({ user_id: uid, activity_id: id, google_event_id: r.data.id, hash: h });
    }
    // Remove what's no longer yours (left, declined, cancelled)
    for (const cur of have ?? []) {
      if (want.has(cur.activity_id)) continue;
      await g(access, "DELETE", path(cur.google_event_id));
      await db.from("gcal_events").delete().eq("user_id", uid).eq("activity_id", cur.activity_id);
    }
    await db.from("gcal_links").update({ last_sync: new Date().toISOString(), last_error: null }).eq("user_id", uid);
    return { ok: true };
  } catch (e) {
    await db.from("gcal_links").update({ last_error: String((e as Error).message).slice(0, 200) }).eq("user_id", uid);
    return { ok: false, error: (e as Error).message };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const url = new URL(req.url);
  const route = url.pathname.split("/").filter(Boolean).pop();

  if (route === "start") {
    if (!CLIENT_ID || !CLIENT_SECRET) return back({ gcal: "error", msg: "Google Calendar isn’t switched on yet. Ask the squad admin." });
    const s = url.searchParams.get("s") ?? "";
    const { data: st } = await db.from("gcal_states").select("user_id, created_at").eq("nonce", s).maybeSingle();
    if (!st || Date.now() - new Date(st.created_at).getTime() > 15 * 60e3) return back({ gcal: "error", msg: "That link expired. Try again." });
    const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    auth.search = new URLSearchParams({
      client_id: CLIENT_ID, redirect_uri: REDIRECT, response_type: "code", scope: SCOPE,
      access_type: "offline", prompt: "consent select_account", include_granted_scopes: "true", state: s,
    }).toString();
    return Response.redirect(auth.toString(), 302);
  }

  if (route === "callback") {
    const err = url.searchParams.get("error");
    if (err) return back({ gcal: "error", msg: err === "access_denied" ? "Cancelled. Nothing was connected." : "Google said no. Try again." });
    const code = url.searchParams.get("code") ?? "", s = url.searchParams.get("state") ?? "";
    const { data: st } = await db.from("gcal_states").select("user_id").eq("nonce", s).maybeSingle();
    if (!st) return back({ gcal: "error", msg: "That link expired. Try again." });
    await db.from("gcal_states").delete().eq("nonce", s);
    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: CLIENT_ID, client_secret: CLIENT_SECRET, redirect_uri: REDIRECT, grant_type: "authorization_code" }),
    });
    const t = await r.json();
    if (!r.ok || !t.refresh_token) return back({ gcal: "error", msg: "Couldn’t connect. Try again." });
    if (!String(t.scope ?? "").includes("calendar.app.created")) return back({ gcal: "error", msg: "Calendar access wasn’t ticked. Try again and allow it." });
    let email = "";
    try { email = JSON.parse(atob(String(t.id_token).split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email ?? ""; } catch { /* optional */ }
    const { data: old } = await db.from("gcal_links").select("calendar_id").eq("user_id", st.user_id).maybeSingle();
    await db.from("gcal_links").upsert({ user_id: st.user_id, google_email: email, refresh_token: t.refresh_token, calendar_id: old?.calendar_id ?? null, connected_at: new Date().toISOString(), last_error: null });
    const res = await syncUser({ user_id: st.user_id, refresh_token: t.refresh_token, calendar_id: old?.calendar_id ?? null });
    return back(res.ok ? { gcal: "ok" } : { gcal: "error", msg: "Connected, but the first sync failed. It will retry." });
  }

  if (route === "sync" && req.method === "POST") {
    const { data: links } = await db.from("gcal_links").select("user_id, refresh_token, calendar_id");
    const out = [];
    for (const l of links ?? []) out.push(await syncUser(l));
    return json({ synced: out.filter((x) => x.ok).length, failed: out.filter((x) => !x.ok).length });
  }

  if (route === "disconnect" && req.method === "POST") {
    const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ error: "Sign in first." }, 401);
    const { data: l } = await db.from("gcal_links").select("*").eq("user_id", u.user.id).maybeSingle();
    if (l) {
      try {
        const access = await token(l.refresh_token);
        if (l.calendar_id) await g(access, "DELETE", `/calendars/${encodeURIComponent(l.calendar_id)}`);
      } catch { /* token may already be revoked */ }
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(l.refresh_token)}`, { method: "POST" }).catch(() => undefined);
      await db.from("gcal_events").delete().eq("user_id", u.user.id);
      await db.from("gcal_links").delete().eq("user_id", u.user.id);
    }
    return json({ ok: true });
  }

  return json({ error: "not found" }, 404);
});
