import {
  db,
  $,
  esc,
  icon,
  draw,
  money,
  brand,
  img,
  images,
  toast,
  modal,
  all,
  shop,
  optimize,
} from "./supabase.js";
import { ru, t, name, status, errors } from "./i18n.js";
const catalog = t("Katalog", "Каталог"),
  track = t("Buyurtmani kuzatish", "Отследить заказ"),
  favs = t("Sevimlilar", "Избранное"),
  bag = t("Savatcha", "Корзина"),
  total = t("Jami", "Итого"),
  buy = t("Buyurtma berish", "Оформить заказ"),
  details = t("Batafsil", "Подробнее"),
  price = t("Narxi kutilmoqda", "Цена уточняется"),
  filters = t("Filtr", "Фильтр"),
  again = t("Qayta urinish", "Повторить"),
  codeLabel = t("Kuzatuv kodi", "Код отслеживания");
const read = (k, f) => {
  try {
    return JSON.parse(localStorage[k]) ?? f;
  } catch {
    return f;
  }
};
let products = [],
  cats = [],
  slides = [],
  store = {},
  cart = read("cart", {}),
  liked = read("liked", []),
  slide = 0,
  cat = 0,
  low = 0,
  high = Infinity,
  mode = "",
  term = "",
  ready = false;
const product = (id) => products.find((p) => p.id === id),
  category = (id) => cats.find((c) => c.id === id),
  unit = (p) => Math.floor((p.price * (100 - p.discount) + 50) / 100),
  sum = () => Object.values(cart).reduce((a, b) => a + b, 0);
const btn = (a, label, i = "", cls = "", id = "") =>
  `<button class="${cls}" data-do="${a}" data-id="${id}">${i ? icon(i) : ""}${label}</button>`;
const heart = (id) =>
  `<button class="heart ${liked.includes(id) ? "on" : ""}" data-do="like" data-id="${id}" aria-label="${favs}" aria-pressed="${liked.includes(id)}">${icon("heart")}</button>`;
const cost = (p) =>
  p.price
    ? `<strong>${money(unit(p))}</strong> ${p.discount ? "<del>" + money(p.price) + "</del>" : ""}`
    : price;
const count = () => {
  document
    .querySelectorAll(".badge")
    .forEach((b) => (b.textContent = sum() || ""));
};
function save() {
  localStorage.cart = JSON.stringify(cart);
  localStorage.liked = JSON.stringify(liked);
  count();
}
function shell() {
  document.documentElement.lang = ru ? "ru" : "uz";
  document.title =
    "PS Store — " + t("PlayStation do‘koni", "Магазин PlayStation");
  const search = t("Mahsulot izlash", "Поиск товаров");
  $("#top").innerHTML =
    brand +
    btn("catalog", catalog, "layout-grid", "blue desktop") +
    `<label class="search">${icon("search")}<input type="search" id="search" placeholder="${search}..." aria-label="${search}"></label>` +
    btn("lang", ru ? "RU" : "UZ", "globe", "plain") +
    btn("track", t("Buyurtma", "Заказ"), "truck", "desktop plain") +
    btn("liked", `<span class="sr">${favs}</span>`, "heart", "desktop plain") +
    btn(
      "cart",
      `<span class="sr">${bag}</span><b class="badge"></b>`,
      "shopping-bag",
      "plain",
    );
  $("nav").innerHTML = [
    ["home", t("Bosh sahifa", "Главная"), "home"],
    ["catalog", catalog, "layout-grid"],
    ["liked", favs, "heart"],
    ["track", t("Kuzatuv", "Заказ"), "truck"],
    ["cart", bag + '<b class="badge"></b>', "shopping-bag"],
  ]
    .map((a) => btn(...a))
    .join("");
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.id === "search")
      $("#catalog").scrollIntoView();
  });
  $("#search").oninput = (e) => {
    term = e.target.value.toLowerCase().trim();
    mode = "";
    render();
  };
  $("#filters").innerHTML = icon("sliders-horizontal") + filters;
  count();
  draw();
}
function banner() {
  const b = slides[slide],
    el = $("#hero");
  el.hidden = !b || !!term || !!mode || !!cat || !!low || high < Infinity;
  if (el.hidden) return;
  const pro = b.src === "assets/hero.webp";
  el.className = pro ? "pro" : "custom";
  el.innerHTML = `<img src="${img(b.src)}" alt="" fetchpriority="high"><div class="copy"><small>${pro ? t("Konsollar", "Консоли") : esc(name(category(b.category_id)) || "PS STORE")}</small><h1>${esc(name(b))}</h1>${pro ? "<p>" + t("2 TB SSD  ·  4K HDR  ·  120 Hz", "2 ТБ SSD  ·  4K HDR  ·  120 Гц") + "</p>" : ""}${btn("banner", t("Ko‘rish", "Смотреть") + icon("arrow-right"), "", "blue")}</div>${slides.length > 1 ? `<div class="dots">${slides.map((_, i) => `<button aria-label="${i + 1}" class="${slide === i ? "active" : ""}" data-do="slide" data-id="${i}"></button>`).join("")}</div><div class="arrows row">${btn("prev", '<span class="sr">−</span>', "chevron-left") + btn("next", '<span class="sr">+</span>', "chevron-right")}</div>` : ""}`;
}
function render() {
  if (!ready) return;
  banner();
  const list = products.filter(
    (p) =>
      (!cat || cat === p.category_id) &&
      (mode !== "liked" || liked.includes(p.id)) &&
      (mode !== "sale" || (p.discount && p.price)) &&
      (p.price
        ? unit(p) >= low && unit(p) <= high
        : !low && high === Infinity) &&
      [p.name, p.ru, name(category(p.category_id))]
        .join(" ")
        .toLowerCase()
        .includes(term),
  );
  $(".section h2").textContent =
    mode === "liked"
      ? favs
      : term
        ? t("Qidiruv natijalari", "Результаты поиска")
        : t("Mahsulotlar", "Товары");
  $("#count").textContent = list.length;
  $("#filters").classList.toggle("blue", !!low || high < Infinity);
  $("#cats").innerHTML =
    btn(
      "category",
      t("Barchasi", "Все"),
      "",
      "chip " + (!cat && mode !== "sale" ? "active" : ""),
      0,
    ) +
    btn(
      "sale",
      t("Aksiyalar", "Акции"),
      "tag",
      "chip " + (mode === "sale" ? "active" : ""),
    ) +
    cats
      .map((c) =>
        btn(
          "category",
          esc(name(c)),
          "",
          "chip " + (cat === c.id ? "active" : ""),
          c.id,
        ),
      )
      .join("");
  $("#grid").innerHTML =
    list
      .map(
        (p) =>
          `<article>${heart(p.id)}${p.discount && p.price ? '<b class="sale">−' + p.discount + "%</b>" : ""}<button data-do="detail" data-id="${p.id}" class="card"><div class="photo"><img loading="lazy" src="${img(images(p)[0])}" alt=""></div><small>${esc(name(category(p.category_id)))}</small><h3>${esc(name(p))}</h3><div>${cost(p)}</div></button>${p.price && p.stock && store.open ? btn("add", bag, "shopping-bag", "wide", p.id) : btn("detail", details + icon("arrow-up-right"), "", "wide", p.id)}</article>`,
      )
      .join("") ||
    `<div class="empty">${t("Mahsulot topilmadi", "Товаров нет")}${btn("catalog", catalog)}</div>`;
  draw();
}
function reset() {
  term = mode = "";
  cat = low = 0;
  high = Infinity;
  $("#search").value = "";
}
function detail(id) {
  const p = product(id),
    pics = images(p).map(img);
  modal(
    name(p),
    `<div class="gallery"><img id="mainpic" src="${pics[0] || img()}" alt="${esc(name(p))}">${pics.length > 1 ? pics.map((s, i) => btn("photo", `<img src="${s}" alt="${i + 1}">`)).join("") : ""}</div><p>${esc((ru && p.description_ru) || p.description)}</p><h3>${cost(p)}</h3><div class="row">${p.price && p.stock && store.open ? btn("add", t("Savatchaga qo‘shish", "В корзину"), "shopping-bag", "blue", id) : p.price ? (!p.stock ? t("Tugagan", "Нет в наличии") : errors.closed) : ""}${heart(id)}</div>`,
  );
}
function showCart() {
  const lines = Object.entries(cart).map(([k, q]) => [product(+k), q]);
  modal(
    bag,
    lines.length
      ? lines
          .map(
            ([p, q]) =>
              `<div class="line"><img width="66" src="${img(images(p)[0])}" alt=""><div>${esc(name(p))}<br><strong>${money(unit(p) * q)}</strong></div><div class="row">${btn("minus", "−", "", "", p.id)}${q}${btn("plus", "+", "", "", p.id)}${btn("remove", '<span class="sr">×</span>', "trash-2", "plain", p.id)}</div></div>`,
          )
          .join("") +
          `<h3>${total} · ${money(lines.reduce((a, [p, q]) => a + unit(p) * q, 0))}</h3>` +
          (store.open
            ? btn("checkout", buy, "arrow-right", "blue wide")
            : errors.closed)
      : `<p>${t("Savatcha bo‘sh", "Корзина пуста")}</p>` +
          btn("catalog", catalog, "layout-grid", "blue"),
  );
}
function checkout() {
  modal(
    buy,
    `<form id="checkout"><label>${t("Ism", "Имя")}<input name="customer" autocomplete="name" minlength="2" maxlength="80" required></label><label>${t("Telefon", "Телефон")}<input name="phone" type="tel" value="+998" pattern="[+]998[0-9]{9}" maxlength="13" required></label>
 <select aria-label="Delivery" name="delivery"><option value="delivery">${t("Yetkazib berish", "Доставка")} · ${money(store.delivery_fee)}</option>${store.address ? '<option value="pickup">' + t("Olib ketish", "Самовывоз") + "</option>" : ""}</select>
 <label id="address">${t("Manzil", "Адрес")}<input name="address" required minlength="4" maxlength="300"></label><p hidden id="pickup">${esc(store.address)}</p>
 <select aria-label="Payment" name="payment"><option value="cash">${t("Naqd", "Наличные")}</option>${store.card_info ? '<option value="card">' + t("Karta • qo‘lda tasdiqlash", "Карта • ручная проверка") + "</option>" : ""}</select>
 <label>${t("Izoh", "Примечание")}<input name="note" maxlength="500"></label><label>${t("Promokod", "Промокод")}<input name="promo" maxlength="32"></label><div id="quote"></div><button class="blue">${t("Hisoblash", "Рассчитать")}</button></form>`,
  );
  const f = $("#checkout"),
    a = f.elements;
  let quote = null;
  f.oninput = () => {
    quote = null;
    $("#quote").textContent = "";
    f.querySelector("button").textContent = t("Hisoblash", "Рассчитать");
    const pickup = a.delivery.value === "pickup";
    $("#address").hidden = a.address.disabled = pickup;
    $("#pickup").hidden = !pickup;
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = {
      ...Object.fromEntries(new FormData(f)),
      items: Object.entries(cart).map(([id, qty]) => ({ id: +id, qty })),
    };
    const b = f.querySelector("button");
    if (b.disabled) return;
    b.disabled = true;
    const modalEl = $("dialog"),
      close = $(".dialoghead button"),
      lock = (e) => e.preventDefault();
    if (quote) {
      modalEl.addEventListener("cancel", lock);
      close.disabled = true;
      for (const input of f.querySelectorAll("input,select"))
        input.disabled = true;
    }
    try {
      if (!quote) {
        const before = JSON.stringify(d),
          q = await shop("quote", d);
        if (!f.isConnected) return;
        if (
          before !==
          JSON.stringify({
            ...Object.fromEntries(new FormData(f)),
            items: d.items,
          })
        )
          return;
        quote = q;
        $("#quote").textContent =
          t("Chegirma", "Скидка") +
          " −" +
          money(q.savings) +
          " · " +
          total +
          " " +
          money(q.total);
        b.textContent = t("Tasdiqlash", "Подтвердить");
      } else {
        const signature = Array.from(
          new Uint8Array(
            await crypto.subtle.digest(
              "SHA-256",
              new TextEncoder().encode(JSON.stringify([d, quote.total])),
            ),
          ),
        ).join("-");
        let pending = read("pending", {});
        if (
          pending.signature !== signature ||
          Date.now() - pending.created > 86400000
        ) {
          pending = {
            signature,
            created: Date.now(),
            request_id: crypto.randomUUID(),
          };
          localStorage.pending = JSON.stringify(pending);
        }
        const r = await shop("order", {
          ...d,
          total: quote.total,
          request_id: pending.request_id,
        });
        localStorage.last = r.tracking;
        delete localStorage.pending;
        cart = {};
        save();
        tracking(r.tracking, true);
        load();
      }
    } catch (err) {
      if (err.message === "changed") f.oninput();
      toast(errors[err.message] || errors.server);
    } finally {
      modalEl.removeEventListener("cancel", lock);
      close.disabled = false;
      for (const input of f.querySelectorAll("input,select"))
        input.disabled = false;
      a.address.disabled = a.delivery.value === "pickup";
      b.disabled = false;
    }
  };
}
function tracking(code = localStorage.last || "", created = false) {
  modal(
    created ? t("Buyurtma qabul qilindi", "Заказ принят") : track,
    `<form id="track"><label>${codeLabel}<input required maxlength="36" name="code" value="${esc(code)}"></label><button>${track}</button></form><div id="result"></div>`,
  );
  const f = $("#track"),
    result = $("#result");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const id = f.elements.code.value.trim();
    result.textContent = "…";
    try {
      const o = await shop("track", { code: id });
      result.innerHTML = `<h3>${status[o.status]} · ${money(o.total)}</h3><p>${o.paid ? t("To‘langan", "Оплачено") : t("To‘lov tasdiqlanmagan", "Оплата не подтверждена")}</p>`;
      if (o.payment === "card" && !o.paid && o.status !== "cancelled") {
        result.innerHTML += o.receipt
          ? t("Chek tekshiruvda", "Чек на проверке")
          : `<p>${esc(store.card_info)}</p><form id="receipt"><input type="file" accept="image/jpeg,image/png,image/webp" required><button class="blue">${t("Chek yuklash", "Загрузить чек")}</button></form>`;
        if ($("#receipt"))
          $("#receipt").onsubmit = async (ev) => {
            ev.preventDefault();
            const b = ev.target.querySelector("button");
            b.disabled = true;
            try {
              await shop(
                "receipt",
                await optimize(ev.target.querySelector("input").files[0], 2200),
                id,
              );
              f.requestSubmit();
            } catch (err) {
              toast(errors[err.message] || errors.server);
            } finally {
              b.disabled = false;
            }
          };
      }
    } catch (err) {
      result.textContent = errors[err.message] || errors.server;
    }
  };
  if (code) f.requestSubmit();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-do]");
  if (!b) return;
  const a = b.dataset.do,
    id = Number(b.dataset.id),
    p = product(id);
  if (a === "lang") {
    localStorage.lang = ru ? "uz" : "ru";
    location.reload();
    return;
  }
  if (a === "retry") return load();
  if (a === "track" && ready) return tracking();
  if (a === "cart" && ready) return showCart();
  if (!ready) return toast(t("Katalog yuklanmoqda", "Каталог загружается"));
  if (a === "detail") return detail(id);
  if (a === "photo") {
    $("#mainpic").src = b.querySelector("img").src;
    return;
  }
  if (a === "checkout") return checkout();
  if (a === "like") {
    liked = liked.includes(id) ? liked.filter((v) => v !== id) : [...liked, id];
    save();
    b.outerHTML = heart(id);
    render();
    return;
  }
  if (["plus", "minus", "remove", "add"].includes(a)) {
    const q = a === "remove" ? 0 : (cart[id] || 0) + (a === "minus" ? -1 : 1);
    if (
      q > Math.min(20, p.stock) ||
      (!cart[id] && Object.keys(cart).length >= 30)
    )
      return toast(t("Miqdor chegarasiga yetildi", "Достигнут лимит"));
    if (q) cart[id] = q;
    else delete cart[id];
    save();
    if (a === "add") {
      $("dialog").close();
      toast(t("Savatchaga qo‘shildi", "Добавлено в корзину"));
    } else showCart();
    return;
  }
  if (["next", "prev", "slide"].includes(a)) {
    slide =
      a === "slide"
        ? id
        : (slide + (a === "prev" ? -1 : 1) + slides.length) % slides.length;
    banner();
    draw();
    return;
  }
  if (a === "filter") {
    modal(
      filters,
      `<form id="range"><select name="category" aria-label="${catalog}"><option value="0">${catalog}</option>${cats.map((c) => `<option value="${c.id}" ${cat === c.id ? "selected" : ""}>${esc(name(c))}</option>`).join("")}</select><label>Min · UZS<input name="min" type="number" min="0" value="${low}"></label><label>Max · UZS<input name="max" type="number" min="0" value="${isFinite(high) ? high : ""}"></label><button class="blue">${t("Qo‘llash", "Применить")}</button></form>` +
        btn("catalog", t("Tozalash", "Очистить"), "", "plain"),
    );
    $("#range").onsubmit = (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target),
        l = +f.get("min"),
        h = Number(f.get("max") || Infinity);
      if (l > h) return toast(errors.invalid);
      low = l;
      high = h;
      cat = +f.get("category");
      $("dialog").close();
      render();
    };
    return;
  }
  if (["catalog", "home", "liked", "banner"].includes(a)) {
    reset();
    $("dialog").close();
    if (a === "liked") mode = "liked";
    if (a === "banner") cat = slides[slide].category_id || 0;
  } else if (a === "category") {
    cat = id;
    if (mode === "sale") mode = "";
  } else if (a === "sale") {
    cat = 0;
    mode = mode === "sale" ? "" : "sale";
  } else return;
  render();
  if (a === "home") window.scrollTo(0, 0);
  else if (["category", "sale"].includes(a))
    $("#cats .active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  else $("#catalog").scrollIntoView();
});
async function load() {
  try {
    [products, cats, slides, [store]] = await Promise.all([
      all("products", "*,product_images(*)"),
      all("categories"),
      all("banners"),
      all("store_settings"),
    ]);
    for (const id in cart) {
      const p = product(+id);
      if (!p?.price || !p.stock) delete cart[id];
      else cart[id] = Math.min(cart[id], p.stock, 20);
    }
    save();
    const link = (h, base, i) =>
      /^[\w.]{1,40}$/.test(h)
        ? `<a href="https://${base}/${h}">${icon(i)} @${h}</a>`
        : "";
    $("#foot").innerHTML =
      brand +
      `<span>${esc(store.address)} ${esc(store.phone)}</span>` +
      link(store.telegram, "t.me", "send") +
      link(store.instagram, "instagram.com", "instagram");
    ready = true;
    render();
  } catch (err) {
    $("#hero").hidden = true;
    $("#grid").innerHTML =
      `<div class="empty">${errors.server}${btn("retry", again)}</div>`;
  }
}
shell();
load();
