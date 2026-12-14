// Quick log from the iOS Shortcut / Android shortcut. Auth = personal token, no Google session needed.
// GET or POST  ?t=<token>&q=1|0.5   (POST body may also be JSON {t, q})
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type" };

// The app's day runs 4am to 4am IST.
function istDay(): string {
  return new Date(Date.now() + 5.5 * 3600e3 - 4 * 3600e3).toISOString().slice(0, 10);
}
function reply(status: number, text: string, extra: Record<string, unknown> = {}) {
  return new Response(JSON.stringify({ ok: status === 200, text, ...extra }), {
    status, headers: { ...cors, "content-type": "application/json; charset=utf-8" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const url = new URL(req.url);
  let t = url.searchParams.get("t") ?? "";
  let q = url.searchParams.get("q") ?? "1";
  let src = url.searchParams.get("s") ?? "shortcut";
  if (req.method === "POST") {
    try {
      const b = await req.json();
      t = b.t ?? t; q = String(b.q ?? q); src = b.s ?? src;
    } catch { /* query params only */ }
  }
  const test = q === "test";
  const qty = q === "0.5" || q === "½" || q === ".5" ? 0.5 : q === "1" ? 1 : NaN;
  if (!t || (!test && !Number.isFinite(qty))) return reply(400, "Couldn't save, try again");
  if (!["shortcut", "android", "app"].includes(src)) src = "shortcut";

  const { data: tok } = await db.from("tokens").select("user_id").eq("quicklog", t).maybeSingle();
  if (!tok) return reply(401, "Couldn't save, check setup");
  // Setup check: confirms the code works without logging anything.
  if (test) return reply(200, "✅ Connected. Nothing was logged.");

  const { data: log, error } = await db.from("smoke_logs")
    .insert({ user_id: tok.user_id, day: istDay(), qty, source: src }).select("id").single();
  if (error) return reply(500, "Couldn't save, try again");
  await db.from("feed").insert({
    user_id: tok.user_id, kind: "log", text: qty === 1 ? "logged 1" : "logged ½", data: { log_id: log.id, qty },
  });
  return reply(200, "💧 Logged");
});
