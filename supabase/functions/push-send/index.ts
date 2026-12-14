// Web push for invites, accepts and settle-up requests.
// GET  → { publicKey }   (VAPID public key for the browser)
// POST → sends every queued push notification, marks them sent.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info" };

async function keys(): Promise<{ publicKey: string; privateKey: string }> {
  const { data } = await db.from("app_secrets").select("name, value").in("name", ["vapid_public", "vapid_private"]);
  const m = Object.fromEntries((data ?? []).map((r) => [r.name, r.value]));
  if (m.vapid_public && m.vapid_private) return { publicKey: m.vapid_public, privateKey: m.vapid_private };
  const k = webpush.generateVAPIDKeys();
  await db.from("app_secrets").upsert([{ name: "vapid_public", value: k.publicKey }, { name: "vapid_private", value: k.privateKey }]);
  return k;
}

// Which screen a tapped notification opens.
const GO: Record<string, string> = { join_request: "squad", duel: "play", invite: "plans", accept: "plans", cancel: "plans", settle: "money", renewal: "money" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const k = await keys();
  if (req.method === "GET") return Response.json({ publicKey: k.publicKey }, { headers: cors });

  webpush.setVapidDetails("mailto:bothratanmay007@gmail.com", k.publicKey, k.privateKey);
  const { data: queue } = await db.from("notifications").select("id, user_id, text, kind")
    .eq("push", true).eq("pushed", false).order("id").limit(50);
  let sent = 0;
  for (const n of queue ?? []) {
    await db.from("notifications").update({ pushed: true }).eq("id", n.id);
    const { data: subs } = await db.from("push_subs").select("*").eq("user_id", n.user_id);
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ title: "BO", body: n.text, tag: `${n.kind}-${n.id}`, url: `./?go=${GO[n.kind as string] ?? "today"}` }), { TTL: 86400 });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.from("push_subs").delete().eq("id", s.id);
      }
    }
  }
  return Response.json({ sent }, { headers: cors });
});
