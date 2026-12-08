// إشعارات الخطط الذكية. verify_jwt معطّل لأن الدالة تتحقق بنفسها: رمز المستخدم للاشتراك، والسر المحفوظ في القاعدة للإرسال.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://i3zalmadeni.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
const okEndpoint = (e: string) => { try { const u = new URL(e); return u.protocol === "https:" && HOSTS.test(u.hostname); } catch { return false; } };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "method" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));

  const loadKeys = async () => (await db.from("sp_push_keys").select("public_key,private_key").eq("id", 1).maybeSingle()).data;
  let keys = await loadKeys();
  if (!keys) {
    const k = webpush.generateVAPIDKeys();
    await db.from("sp_push_keys").upsert({ id: 1, public_key: k.publicKey, private_key: k.privateKey }, { onConflict: "id", ignoreDuplicates: true });
    keys = await loadKeys();
  }
  if (!keys) return reply({ error: "keys" }, 500);

  const hook = req.headers.get("x-hook-secret");
  if (hook) {
    const { data: h } = await db.from("sp_push_hook").select("secret").eq("id", 1).maybeSingle();
    if (!h || hook !== h.secret) return reply({ error: "forbidden" }, 403);
    const { data: subs } = await db.from("sp_push_subs").select("endpoint,p256dh,auth").in("user_id", body.user_ids || []);
    webpush.setVapidDetails("https://i3zalmadeni.github.io/smart-plans/", keys.public_key, keys.private_key);
    const msg = JSON.stringify({ title: body.title, body: body.body, url: body.url });
    let sent = 0;
    await Promise.all((subs || []).map(async (s) => {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, msg, { TTL: 86400 }); sent++; }
      catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.from("sp_push_subs").delete().eq("endpoint", s.endpoint); // جهاز ألغى اشتراكه
        else console.error("push failed", code, (e as { body?: string }).body);
      }
    }));
    return reply({ sent });
  }

  const { data: { user } } = await db.auth.getUser((req.headers.get("Authorization") || "").replace(/^Bearer /, ""));
  if (!user) return reply({ error: "login" }, 401);
  if (body.action === "key") return reply({ key: keys.public_key });
  const sub = body.subscription;
  if (!sub || !okEndpoint(sub.endpoint)) return reply({ error: "subscription" }, 400);
  if (body.action === "unsubscribe") {
    await db.from("sp_push_subs").delete().eq("endpoint", sub.endpoint).eq("user_id", user.id);
    return reply({ ok: true });
  }
  if (body.action === "subscribe" && sub.keys?.p256dh && sub.keys?.auth) {
    const { count } = await db.from("staff_members").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("is_active", true);
    if (!count) return reply({ error: "forbidden" }, 403);
    const { error } = await db.from("sp_push_subs").upsert({ endpoint: sub.endpoint, user_id: user.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth, updated_at: new Date().toISOString() });
    return error ? reply({ error: "save" }, 500) : reply({ ok: true });
  }
  return reply({ error: "action" }, 400);
});
