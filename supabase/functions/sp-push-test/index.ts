// تجربة الإشعارات: يرسل إشعاراً تجريبياً ثابت النص إلى جهاز المستخدم المسجَّل الذي طلبه. لا يُحفظ اشتراك الجهاز.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://i3zalmadeni.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
// خدمات الإشعارات المعروفة فقط (أبل، قوقل، موزيلا، مايكروسوفت)
const HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "method" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) return reply({ error: "login" }, 401);

  let { data: keys } = await admin.from("sp_push_keys").select("public_key,private_key").eq("id", 1).maybeSingle();
  if (!keys) {
    const k = webpush.generateVAPIDKeys();
    await admin.from("sp_push_keys").upsert({ id: 1, public_key: k.publicKey, private_key: k.privateKey }, { onConflict: "id", ignoreDuplicates: true });
    ({ data: keys } = await admin.from("sp_push_keys").select("public_key,private_key").eq("id", 1).maybeSingle());
  }
  if (!keys) return reply({ error: "keys" }, 500);

  const body = await req.json().catch(() => ({}));
  if (body.action === "key") return reply({ key: keys.public_key });

  const sub = body.subscription;
  let host = "";
  try { const u = new URL(sub.endpoint); if (u.protocol === "https:") host = u.hostname; } catch { /* رابط غير صالح */ }
  if (!HOSTS.test(host)) return reply({ error: "subscription" }, 400);

  await new Promise((r) => setTimeout(r, 8000)); // مهلة ليغلق المستخدم التطبيق ويرى الإشعار يصل
  try {
    webpush.setVapidDetails("https://i3zalmadeni.github.io/smart-plans/", keys.public_key, keys.private_key);
    await webpush.sendNotification(sub, JSON.stringify({ title: "الخطط الذكية", body: "هذا إشعار تجريبي. وصلك بنجاح.", url: "./push.html" }), { TTL: 300, urgency: "high" });
    return reply({ ok: true });
  } catch (e) {
    console.error("push failed", (e as { statusCode?: number }).statusCode, (e as { body?: string }).body);
    return reply({ error: "send", status: (e as { statusCode?: number }).statusCode ?? null }, 502);
  }
});
