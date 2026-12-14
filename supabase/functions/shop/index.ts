import { createClient } from "npm:@supabase/supabase-js@2.95.3";
const env = (k: string) => Deno.env.get(k) || "";
const keys = JSON.parse(env("SUPABASE_PUBLISHABLE_KEYS") || "{}");
const db = createClient(
  env("SUPABASE_URL"),
  JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}").default ||
    env("SUPABASE_SERVICE_ROLE_KEY"),
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-tracking",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (data: unknown, status = 200) =>
  Response.json(data, { headers, status });
const fail = (error = "invalid", status = 400) => reply({ error }, status);
const uuid = /^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
async function notify(id: string) {
  const bot = env("TELEGRAM_BOT_TOKEN"),
    chat_id = env("TELEGRAM_CHAT_ID"),
    url = env("ADMIN_URL");
  if (!bot || !chat_id || !url.startsWith("https://")) return false;
  const { data: o } = await db
    .from("orders")
    .select("*,order_items(name,qty)")
    .eq("id", id)
    .eq("notified", false)
    .maybeSingle();
  if (!o) return false;
  const list = o.order_items
    .map(
      (i: { name: string; qty: number }) => i.qty + " × " + i.name.slice(0, 90),
    )
    .join("\n");
  const text = [
    "PS STORE • #" + id,
    o.customer.replace(/\s+/g, " "),
    o.phone,
    list,
    o.total + " UZS",
    o.payment === "cash" ? "Naqd" : "Karta",
    o.delivery === "pickup" ? "Olib ketish" : "Yetkazib berish",
    url,
  ].join("\n");
  const res = await fetch(
    "https://api.telegram.org/bot" + bot + "/sendMessage",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id, text }),
      signal: AbortSignal.timeout(5000),
    },
  );
  if (!res.ok || !(await res.json()).ok) return false;
  return !(await db.from("orders").update({ notified: true }).eq("id", id))
    .error;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (
    req.method !== "POST" ||
    !req.headers.get("apikey") ||
    !Object.values(keys).includes(req.headers.get("apikey"))
  )
    return fail("key", 401);
  try {
    const action = new URL(req.url).searchParams.get("action") || "";
    if (!["quote", "order", "track", "receipt", "notify"].includes(action))
      return fail();
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "shared";
    const { data: allowed, error } = await db.rpc("shop_limit", {
      bucket: action + ":" + ip,
      maximum: action === "order" ? 12 : action === "receipt" ? 15 : 90,
    });
    if (error) return fail("server", 503);
    if (!allowed) return fail("limit", 429);
    const max = action === "receipt" ? 4194304 : 16384;
    if (Number(req.headers.get("content-length")) > max) return fail();
    const reader = req.body?.getReader();
    if (!reader) return fail();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((size += value.length) > max) {
        await reader.cancel();
        return fail();
      }
      chunks.push(value);
    }
    const buf = new Uint8Array(size);
    let pos = 0;
    for (const chunk of chunks) {
      buf.set(chunk, pos);
      pos += chunk.length;
    }
    if (action === "receipt") {
      const code =
        req.headers.get("content-type") === "image/webp"
          ? req.headers.get("x-tracking")
          : "";
      if (
        !code ||
        !uuid.test(code) ||
        String.fromCharCode(...buf.slice(0, 4)) !== "RIFF" ||
        String.fromCharCode(...buf.slice(8, 12)) !== "WEBP"
      )
        return fail();
      const { data: o } = await db
        .from("orders")
        .select("id")
        .eq("tracking", code)
        .eq("payment", "card")
        .eq("paid", false)
        .neq("status", "cancelled")
        .is("receipt", null)
        .maybeSingle();
      if (!o) return fail();
      const path = crypto.randomUUID() + ".webp";
      const bucket = db.storage.from("receipts");
      if ((await bucket.upload(path, buf, { contentType: "image/webp" })).error)
        return fail("upload");
      const { data } = await db
        .from("orders")
        .update({ receipt: path })
        .eq("id", o.id)
        .is("receipt", null)
        .eq("paid", false)
        .neq("status", "cancelled")
        .select("id")
        .maybeSingle();
      if (!data) {
        await bucket.remove([path]);
        return fail("upload");
      }
      return reply({ ok: true });
    }
    const d = JSON.parse(new TextDecoder().decode(buf));
    if (action === "notify") {
      const auth = req.headers.get("Authorization")?.slice(7);
      if (!auth || !uuid.test(d.id)) return fail();
      const {
        data: { user },
      } = await db.auth.getUser(auth);
      if (
        !user ||
        !(
          await db
            .from("profiles")
            .select("id")
            .eq("id", user.id)
            .eq("is_admin", true)
            .maybeSingle()
        ).data
      )
        return fail("admin", 403);
      return (await notify(d.id)) ? reply({ ok: true }) : fail("telegram");
    }
    if (action === "track") {
      if (!uuid.test(d.code)) return fail("missing");
      const { data } = await db
        .from("orders")
        .select("status,total,paid,payment,receipt")
        .eq("tracking", d.code)
        .maybeSingle();
      return data
        ? reply({ ...data, receipt: Boolean(data.receipt) })
        : fail("missing");
    }
    const submit = action === "order";
    if (
      !Array.isArray(d.items) ||
      !d.items.length ||
      d.items.length > 30 ||
      d.items.some(
        (i: { id: number; qty: number }) =>
          !Number.isSafeInteger(i.id) ||
          !Number.isInteger(i.qty) ||
          i.qty < 1 ||
          i.qty > 20,
      ) ||
      !["pickup", "delivery"].includes(d.delivery) ||
      !["cash", "card"].includes(d.payment) ||
      typeof d.promo !== "string" ||
      d.promo.length > 32
    )
      return fail();
    if (
      submit &&
      (!uuid.test(d.request_id) ||
        !Number.isSafeInteger(d.total) ||
        !/^\+998\d{9}$/.test(d.phone) ||
        ["customer", "address", "phone", "note"].some(
          (k) => typeof d[k] !== "string" || d[k].includes("\0"),
        ) ||
        d.customer.trim().length < 2 ||
        d.customer.length > 80 ||
        d.note.length > 500 ||
        d.address.length > 300 ||
        (d.delivery === "delivery" && d.address.trim().length < 4))
    )
      return fail();
    const r = await db.rpc("checkout", { d, submit });
    if (r.error)
      return fail(
        [
          "limit",
          "stock",
          "promo",
          "closed",
          "changed",
          "card",
          "address",
          "duplicate",
        ].includes(r.error.message)
          ? r.error.message
          : "invalid",
      );
    if (r.data.id) await notify(r.data.id).catch(() => false);
    return reply({
      total: r.data.total,
      tracking: r.data.tracking,
      fee: r.data.fee,
      savings: r.data.savings,
    });
  } catch {
    return fail();
  }
});
