import { url, key } from "../config.example.js";
import { createClient, createIcons } from "../assets/lib.js";
import * as icons from "../assets/lib.js";
export const admin =
  location.pathname.endsWith("/admin.html") ||
  location.pathname.endsWith("/admin");
export const db = createClient(url, key, {
  auth: {
    storage: sessionStorage,
    persistSession: admin,
    detectSessionInUrl: false,
    autoRefreshToken: admin,
  },
});
export const $ = (q) => document.querySelector(q);
export const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const icon = (n) => '<i data-lucide="' + n + '"></i>';
export const draw = () => createIcons({ icons });
export const money = (n) => Number(n).toLocaleString("ru-RU") + " UZS";
export const brand =
  '<a href="./" class="brand"><img src="assets/logo.svg" alt="">PS STORE</a>';
export const img = (s) =>
  /^assets\/[\w-]+\.webp$/.test(s)
    ? s
    : /^[a-f\d-]+\.webp$/.test(s)
      ? db.storage.from("catalog").getPublicUrl(s).data.publicUrl
      : "assets/logo.svg";
export const images = (p) =>
  p.product_images.sort((a, b) => a.id - b.id).map((i) => i.src);
let timer;
export function toast(s) {
  const el = $("#toast");
  el.textContent = s;
  el.classList.add("show");
  clearTimeout(timer);
  timer = setTimeout(() => el.classList.remove("show"), 4000);
}
export function modal(title, html) {
  const el = $("dialog");
  el.innerHTML =
    '<div class="row dialoghead"><h2>' +
    esc(title) +
    '</h2><button data-do="close" aria-label="×">' +
    icon("x") +
    "</button></div>" +
    html;
  draw();
  if (!el.open) el.showModal();
  el.scrollTop = 0;
  el.append($("#toast"));
}
$("dialog").addEventListener("close", () => {
  if (!$("dialog").open) document.body.append($("#toast"));
});
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-do=close]")) $("dialog").close();
});
export async function query(p) {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}
export async function all(table, select = "*", sort = "id", asc = true) {
  let out = [];
  for (;;) {
    const rows = await query(
      db
        .from(table)
        .select(select)
        .order(sort, { ascending: asc })
        .range(out.length, out.length + 499),
    );
    out.push(...rows);
    if (rows.length < 500) return out;
  }
}
export async function shop(action, d, tracking) {
  const headers = {
    apikey: key,
    "Content-Type": tracking ? "image/webp" : "application/json",
  };
  if (admin)
    headers.Authorization =
      "Bearer " + (await db.auth.getSession()).data.session.access_token;
  if (tracking) headers["x-tracking"] = tracking;
  const r = await fetch(url + "/functions/v1/shop?action=" + action, {
    method: "POST",
    headers,
    body: tracking ? d : JSON.stringify(d),
  });
  const b = await r.json();
  if (!r.ok) throw Error(b.error || "server");
  return b;
}
export async function optimize(file, limit = 1600) {
  if (
    !file ||
    !file.size ||
    file.size > 12582912 ||
    !/^image\/(jpeg|png|webp)$/.test(file.type)
  )
    throw Error("image");
  const pic = await createImageBitmap(file),
    k = Math.min(1, limit / Math.max(pic.width, pic.height)),
    c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(pic.width * k));
  c.height = Math.max(1, Math.round(pic.height * k));
  c.getContext("2d").drawImage(pic, 0, 0, c.width, c.height);
  pic.close();
  const blob = await new Promise((res) => c.toBlob(res, "image/webp", 0.88));
  if (!blob || blob.type !== "image/webp" || blob.size > 4194304)
    throw Error("image");
  return blob;
}
