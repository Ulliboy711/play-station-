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
  query,
  shop,
  optimize,
} from "./supabase.js";
import { t, status, name, ru } from "./i18n.js";
const tabs = {
  dashboard: [t("Hisobot", "Сводка"), "chart-column"],
  orders: [t("Buyurtmalar", "Заказы"), "truck"],
  products: [t("Mahsulotlar", "Товары"), "package"],
  categories: [t("Kategoriyalar", "Категории"), "layers"],
  banners: [t("Bannerlar", "Баннеры"), "image"],
  promo_codes: [t("Promokodlar", "Промокоды"), "tag"],
  store_settings: [t("Sozlamalar", "Настройки"), "settings"],
};
const group = t("Kategoriya", "Категория"),
  stock = t("Qoldiq", "Остаток"),
  price = t("Narx", "Цена"),
  save = t("Saqlash", "Сохранить"),
  remove = t("O‘chirish", "Удалить"),
  paid = t("To‘lov olindi", "Оплата получена"),
  active = t("Faol", "Активно"),
  yes = t("Ha", "Да"),
  no = t("Yo‘q", "Нет"),
  none = t("Ma’lumot yo‘q", "Нет данных"),
  cash = t("Naqd", "Наличные"),
  card = t("Karta", "Карта"),
  pickup = t("Olib ketish", "Самовывоз"),
  delivery = t("Yetkazish", "Доставка");
let page = "dashboard",
  data = {},
  channel,
  seq = 0,
  live = false;
const idKey = (table) => (table === "promo_codes" ? "code" : "id");
const button = (a, label, i = "", id = "", cls = "") =>
  `<button type="button" class="${cls}" data-do="${a}" data-id="${esc(id)}" aria-label="${esc(label || a)}">${i ? icon(i) : ""}${label}</button>`;
const category = (id) => name(data.categories.find((c) => c.id === id));
const date = (s) =>
  new Date(s).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent" });
const day = (s) => new Date(+new Date(s) + 18000000).toISOString().slice(0, 10);
const short = (o) => "#" + o.id.slice(0, 8);
function warn(e) {
  if (e.message === "stale")
    return toast(
      t("Qoldiq o‘zgardi. Yangilang", "Остаток изменился. Обновите"),
    );
  toast(
    e.code === "23503"
      ? t(
          "Boshqa yozuvga bog‘langan. Faollikni o‘chiring",
          "Есть связанные записи. Отключите показ",
        )
      : e.message === "payment"
        ? t("Avval to‘lovni tekshiring", "Сначала проверьте оплату")
        : e.message === "telegram"
          ? "Telegram • " + t("Sozlamalarni tekshiring", "Проверьте настройки")
          : t(
              "Amal bajarilmadi. Ma’lumot va ulanishni tekshiring",
              "Ошибка. Проверьте данные и соединение",
            ),
  );
}
function login() {
  $("#root").innerHTML =
    `<form id="login">${brand}<h2>Admin</h2><input type="email" name="email" placeholder="Email" autocomplete="username" required><input type="password" name="password" placeholder="${t("Parol", "Пароль")}" autocomplete="current-password" required><button class="blue">${t("Kirish", "Войти")}</button></form>`;
  $("#login").onsubmit = async (e) => {
    e.preventDefault();
    const b = e.target.querySelector("button");
    b.disabled = true;
    try {
      const { user } = await query(
        db.auth.signInWithPassword(Object.fromEntries(new FormData(e.target))),
      );
      await start(user);
    } catch {
      toast(t("Kirish rad etildi", "Вход отклонён"));
    } finally {
      b.disabled = false;
    }
  };
}
const primary = ["dashboard", "orders", "products"];
const moreLabel = t("Ko‘proq", "Ещё");
function secondaryMenu() {
  return (
    Object.entries(tabs)
      .filter(([k]) => !primary.includes(k))
      .map(([k, [title, i]]) =>
        button("page", title, i, k, k === page ? "active" : ""),
      )
      .join("") +
    button("lang", ru ? "UZ" : "RU", "globe") +
    button("exit", t("Chiqish", "Выйти"), "log-out")
  );
}
function renderShell() {
  const links = primary.map((k) => button("page", ...tabs[k], k)).join("");
  $("#root").innerHTML =
    `<aside>${brand}${links}<div class="extra-links">${secondaryMenu()}</div>${button("more", moreLabel, "menu", "", "more-tab")}</aside><main></main>`;
}
function highlightPage() {
  document.querySelectorAll("aside button").forEach((b) => {
    const current =
      b.dataset.do === "more" ? !primary.includes(page) : b.dataset.id === page;
    b.classList.toggle("active", current);
    if (current) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
}
async function start(user) {
  if (!user) return login();
  const profile = await query(
    db.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
  );
  if (!profile?.is_admin) {
    await db.auth.signOut({ scope: "local" });
    login();
    throw Error("admin");
  }
  renderShell();
  draw();
  channel = db
    .channel("orders-admin")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "orders" },
      (payload) => {
        if (payload.eventType === "INSERT")
          toast(t("Yangi buyurtma", "Новый заказ"));
        if (["orders", "dashboard", "products"].includes(page)) refresh();
      },
    )
    .subscribe((state) => {
      live = state === "SUBSCRIBED";
      if ($("#live")) $("#live").textContent = live ? "● Live" : "○";
    });
  await refresh();
}
async function refresh() {
  const ticket = ++seq;
  highlightPage();
  const list = {
    dashboard: ["orders", "products"],
    products: ["categories", "products"],
    banners: ["categories", "banners"],
  }[page] || [page];
  try {
    const entries = await Promise.all(
      list.map(async (k) => [
        k,
        await all(
          k,
          k === "orders"
            ? "*,order_items(*)"
            : k === "products"
              ? "*,product_images(*)"
              : "*",
          k === "orders" ? "created_at" : idKey(k),
          k !== "orders",
        ),
      ]),
    );
    if (ticket !== seq) return;
    Object.assign(data, Object.fromEntries(entries));
    const actions =
      page === "dashboard"
        ? button("csv", "CSV", "download")
        : ["orders", "store_settings"].includes(page)
          ? ""
          : button("edit", t("Qo‘shish", "Добавить"), "plus", "", "blue");
    $("main").innerHTML =
      `<div class="row"><h2>${tabs[page][0]}</h2><span id="live">${live ? "● Live" : "○"}</span>${actions}${button("refresh", "", "refresh-cw")}</div>` +
      (page === "dashboard" ? dashboard()
        : page === "store_settings" ? settingsForm(data.store_settings[0] || {})
        : table());
    if (page === "store_settings")
      bindEditor($("#settings"), page, data.store_settings[0] || {});
    draw();
  } catch (e) {
    warn(e);
    $("main").innerHTML = button("refresh", t("Qayta urinish", "Повторить"));
  }
}
const sales = () =>
  data.orders.filter((o) => o.status === "completed" && o.paid);
const amount = (rows) => rows.reduce((a, o) => a + o.total, 0);
const pair = (a, b) =>
  `<div class="row"><span>${esc(a)}</span><b>${esc(b)}</b></div>`;
function dashboard() {
  const sold = sales(),
    today = day(Date.now()),
    offset = (new Date(today).getUTCDay() + 6) % 7,
    ago = (i) => day(Date.now() - i * 86400000);
  const since = (d) =>
    money(amount(sold.filter((o) => day(o.completed_at) >= d)));
  const stats = [
    [t("Bugun", "Сегодня"), since(today)],
    [t("Shu hafta", "Эта неделя"), since(ago(offset))],
    [t("Shu oy", "Этот месяц"), since(today.slice(0, 7))],
    [t("Jami tushum", "Вся выручка"), money(amount(sold))],
    [tabs.orders[0], data.orders.length],
  ];
  const days = Array.from({ length: 7 }, (_, i) => ago(6 - i)),
    values = days.map((d) =>
      amount(sold.filter((o) => day(o.completed_at) === d)),
    );
  const best = new Map();
  for (const o of sold)
    for (const i of o.order_items)
      best.set(i.product_id, {
        name: i.name,
        q: (best.get(i.product_id)?.q || 0) + i.qty,
      });
  return `<div class="stats">${stats.map(([a, b]) => `<div class="box">${a}<strong>${b}</strong></div>`).join("")}</div>
 <div class="box"><h3>${t("Oxirgi 7 kun", "Последние 7 дней")} · UZS</h3><div class="chart">${days.map((d, i) => `<div class="bar">${d.slice(5)}<meter min="0" max="${Math.max(1, ...values)}" value="${values[i]}"></meter>${values[i].toLocaleString("ru-RU")}</div>`).join("")}</div></div>
 <div class="box"><h3>${t("Eng ko‘p sotilganlar", "Лидеры продаж")}</h3>${
   [...best.values()]
     .sort((a, b) => b.q - a.q)
     .slice(0, 10)
     .map((i) => pair(i.name, i.q))
     .join("") || none
 }</div>
 <div class="box"><h3>${stock} ≤ 5</h3>${
   data.products
     .filter((p) => p.stock <= 5 && p.active)
     .map((p) => pair(name(p), p.stock))
     .join("") || none
 }</div>`;
}
function csv() {
  const rows = [
    [
      "ID",
      "Tashkent",
      "Items",
      "Promo",
      "Discount",
      "Delivery",
      "Total UZS",
      "Payment",
    ],
    ...sales().map((o) => [
      o.id,
      date(o.completed_at),
      o.order_items.map((i) => i.name + " × " + i.qty).join(", "),
      o.promo,
      o.savings,
      o.fee,
      o.total,
      o.payment,
    ]),
  ];
  const str = rows
    .map((r) =>
      r
        .map(
          (v) =>
            '"' +
            String(v ?? "")
              .replace(/^\s*[=+@-]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff" + str], { type: "text/csv;charset=utf-8" }),
  );
  a.download = "ps-store-" + day(Date.now()) + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function table() {
  const labels = {
    products: ["", tabs.products[0], group, price, "%", stock, active],
    categories: ["UZ", "RU"],
    orders: [
      "ID",
      "Tashkent",
      t("Mijoz", "Клиент"),
      "UZS",
      "Status",
      paid,
      "Telegram",
    ],
    promo_codes: ["Code", "%", t("Muddat", "Срок"), active],
    banners: ["", "UZ", "RU", group, active],

  }[page];
  return `<div class="table"><table><thead><tr>${labels.map((h) => "<th>" + h + "</th>").join("")}<th></th></tr></thead><tbody>${data[
    page
  ]
    .map((r) => {
      const id = r[idKey(page)],
        on = r.active ? yes : no;
      let cells;
      switch (page) {
        case "products":
          cells = [
            null,
            name(r),
            category(r.category_id),
            r.price ? money(r.price) : "—",
            r.discount,
            r.stock,
            on,
          ];
          break;
        case "orders":
          cells = [
            short(r),
            date(r.created_at),
            r.customer,
            money(r.total),
            status[r.status],
            r.paid ? yes : no,
            r.notified ? yes : no,
          ];
          break;
        case "banners":
          cells = [null, r.name, r.ru, category(r.category_id), on];
          break;
        case "categories":
          cells = [r.name, r.ru];
          break;
        case "promo_codes":
          cells = [r.code, r.percent, r.expires || "—", on];
          break;

      }
      return (
        "<tr>" +
        cells
          .map(
            (c) =>
              "<td>" +
              (c === null
                ? `<img alt="" src="${img(r.src || images(r)[0])}">`
                : esc(c)) +
              "</td>",
          )
          .join("") +
        "<td>" +
        button("edit", "", "pencil", id) +
        (!["orders", "store_settings"].includes(page)
          ? button("delete", "", "trash-2", id, "danger")
          : "") +
        "</td></tr>"
      );
    })
    .join("")}</tbody></table>${data[page].length ? "" : none}</div>`;
}
function order(o) {
  const closed = ["completed", "cancelled"].includes(o.status);
  modal(
    short(o),
    `<p>${esc([o.id, o.customer, o.phone, o.delivery === "pickup" ? pickup : delivery, o.address, o.note].join("\n"))}</p>${o.order_items.map((i) => pair(i.name + " × " + i.qty, money(i.qty * i.price))).join("")}${pair(o.promo || "%", money(o.savings))}${pair(delivery, money(o.fee))}<h3>${o.payment === "cash" ? cash : card} · ${money(o.total)}</h3>
 ${o.receipt ? button("receipt", t("Chekni ochish", "Открыть чек"), "image", o.id) + '<img id="receiptImg" alt="">' : ""}
 ${!o.notified ? button("notify", "Telegram", "send", o.id) : ""}
 <form id="manage"><select name="status" ${closed ? "disabled" : ""}>${Object.keys(
   status,
 )
   .map(
     (k) =>
       `<option value="${k}" ${k === o.status ? "selected" : ""}>${status[k]}</option>`,
   )
   .join(
     "",
   )}</select><label><input name="paid" type="checkbox" ${o.paid ? "checked" : ""} ${closed || o.paid ? "disabled" : ""}>${paid}</label>${closed ? "" : '<button class="blue">' + save + "</button>"}</form>`,
  );
  submit($("#manage"), async (f) => {
    const received = f.elements.paid.checked,
      next = f.elements.status.value;
    if (next === "completed" && !received) throw Error("payment");
    if (
      ((received && !o.paid) || next === "cancelled") &&
      !confirm(status[next] + " · " + paid + "? " + (received ? yes : no))
    )
      return false;
    await query(
      db.rpc("manage_order", {
        oid: o.id,
        next_status: next,
        payment_received: received,
      }),
    );
  });
}
function submit(f, action) {
  f.onsubmit = async (e) => {
    e.preventDefault();
    const b = f.querySelector("button[type=submit],button:not([type])");
    if (!b || b.disabled) return;
    b.disabled = true;
    try {
      if ((await action(f)) === false) return;
      if (f.closest("dialog")) $("dialog").close();
      await refresh();
      toast(t("Saqlandi", "Сохранено"));
    } catch (err) {
      warn(err);
    } finally {
      b.disabled = false;
    }
  };
}
const fields = {
  categories: { name: "UZ", ru: "RU" },
  products: {
    name: "UZ",
    ru: "RU",
    category_id: group,
    description: "UZ • " + t("Tavsif", "Описание"),
    description_ru: "RU • " + t("Tavsif", "Описание"),
    price: price + " · UZS",
    discount: "%",
    stock,
    active,
  },
  banners: { name: "UZ", ru: "RU", category_id: group, active },
  promo_codes: {
    code: "Code",
    percent: "%",
    expires: t("Oxirgi kun", "Последний день"),
    active,
  },
  store_settings: {
    telegram: "Telegram • username",
    instagram: "Instagram • username",
    phone: t("Telefon", "Телефон"),
    address: t("Olib ketish manzili", "Адрес самовывоза"),
    delivery_fee: delivery + " · UZS",
    card_info: t(
      "Karta raqami va egasi",
      "Номер карты и имя владельца",
    ),
    open: t("Buyurtma qabul qilish", "Принимать заказы"),
  },
};
const nums = [
  "price",
  "discount",
  "stock",
  "delivery_fee",
  "percent",
  "category_id",
];
const checks = ["active", "open"];
function field(k, label, r) {
  const value = esc(r[k]),
    required = [
      "name",
      "code",
      "percent",
      "stock",
      "discount",
      "delivery_fee",
    ].includes(k)
      ? "required"
      : "";
  let input;
  if (checks.includes(k))
    return `<label><input type="checkbox" name="${k}" ${(r[k] ?? k === "active") ? "checked" : ""}>${label}</label>`;
  if (k === "category_id")
    input = `<select name="category_id" ${page === "products" ? "required" : ""}><option value="">—</option>${data.categories.map((c) => `<option value="${c.id}" ${r[k] === c.id ? "selected" : ""}>${esc(name(c))}</option>`).join("")}</select>`;
  else if (nums.includes(k))
    input = `<input name="${k}" type="number" min="${k === "price" ? 100 : k === "percent" ? 1 : 0}" max="${{ discount: 99, percent: 99, stock: 1000000, delivery_fee: 10000000 }[k] || 1000000000}" value="${value || (k === "price" ? "" : "0")}" ${required}>`;
  else if (k === "card_info")
    input = `<textarea name="card_info" rows="3" maxlength="4000" placeholder="8600 XXXX XXXX XXXX&#10;Ali V.">${value}</textarea><small>${t("Mijozlar bu ma’lumotni ko‘radi. PIN va CVV yozmang. Karta orqali to‘lovni o‘chirish uchun maydonni bo‘sh qoldiring.", "Эти данные видны покупателям. Не указывайте PIN и CVV. Оставьте поле пустым, чтобы отключить оплату картой.")}</small>`;
  else if (k.startsWith("description"))
    input = `<textarea name="${k}" maxlength="4000">${value}</textarea>`;
  else
    input = `<input name="${k}" type="${k === "expires" ? "date" : "text"}" value="${value}" maxlength="${page === "categories" ? 90 : 140}" ${required} ${k === "code" && r.code ? "readonly" : ""} ${k === "code" ? 'pattern="[A-Za-z0-9_\\-]{3,32}"' : ""}>`;
  return `<label>${label}${input}</label>`;
}
async function upload(file) {
  const path = crypto.randomUUID() + ".webp";
  await query(
    db.storage
      .from("catalog")
      .upload(path, await optimize(file), { contentType: "image/webp" }),
  );
  return path;
}
function settingsForm(r) {
  const input = (key) => field(key, fields.store_settings[key], r);
  return `<form id="settings">
    <div class="switch-row">${input("open")}</div>
    <section><h3>${t("Aloqa", "Контакты")}</h3>
      ${input("phone")}
      <div class="social">${input("telegram")}${input("instagram")}</div>
    </section>
    <section><h3>${t("Yetkazish va olib ketish", "Доставка и самовывоз")}</h3>
      ${input("address")}${input("delivery_fee")}
    </section>
    <section><h3>${t("Karta orqali to‘lov", "Оплата картой")}</h3>
      ${input("card_info")}
    </section>
    <div class="settings-actions">
      <button type="reset">${t("Bekor qilish", "Отменить")}</button>
      <button type="submit" class="blue">${save}</button>
    </div>
  </form>`;
}
function edit(r = {}) {
  if (page === "orders") return order(r);
  const tableName = page,
    product = page === "products",
    banner = page === "banners",
    pics = product && r.id ? images(r) : [];
  const files =
    product || banner
      ? `<label>JPG, PNG, WebP ≤ 12 MB<input name="files" type="file" accept="image/png,image/jpeg,image/webp" ${product ? "multiple" : r.src ? "" : "required"}></label>`
      : "";
  modal(
    tabs[page][0],
    `<form id="edit">${Object.entries(fields[page])
      .map(([k, label]) => field(k, label, r))
      .join(
        "",
      )}${pics.map((s, i) => `<label><input type="checkbox" name="remove" value="${i}"><img src="${img(s)}" alt="">${remove}</label>`).join("")}${files}<button class="blue">${save}</button></form>`,
  );
  bindEditor($("#edit"), tableName, r, pics);
}
function bindEditor(form, tableName, r, pics = []) {
  const product = tableName === "products", banner = tableName === "banners";
  submit(form, async (f) => {
    const fd = new FormData(f),
      row = {};
    for (const k in fields[tableName]) {
      const v = String(fd.get(k) ?? "").trim();
      row[k] = checks.includes(k)
        ? fd.has(k)
        : nums.includes(k)
          ? v === ""
            ? null
            : +v
          : k === "expires"
            ? v || null
            : k === "code"
              ? v.toUpperCase()
              : ["telegram", "instagram"].includes(k)
                ? v.replace(/^@/, "")
                : v;
    }
    if (
      tableName === "store_settings" &&
      [row.telegram, row.instagram].some((s) => s && !/^[\w.]{1,40}$/.test(s))
    )
      throw Error("contact");
    const files = fd.getAll("files").filter((f) => f.size);
    if (product) {
      const keep = pics.filter(
        (s, i) => !fd.getAll("remove").includes(String(i)),
      );
      for (const file of files) keep.push(await upload(file));
      await query(
        db.rpc("save_product", {
          pid: r.id || null,
          original_stock: r.stock ?? null,
          fields: row,
          photos: keep,
        }),
      );
    } else {
      if (banner && files.length) row.src = await upload(files[0]);
      const key = idKey(tableName),
        table = db.from(tableName);
      await query(
        (r[key] ? table.update(row).eq(key, r[key]) : table.insert(row))
          .select()
          .single(),
      );
    }
  });
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-do]");
  if (!b) return;
  const { do: a, id } = b.dataset,
    k = idKey(page),
    r = data[page]?.find((o) => String(o[k]) === id);
  try {
    if (a === "more") {
      modal(
        moreLabel,
        `<div class="more-list">${secondaryMenu()}${brand}</div>`,
      );
      return;
    }
    if (a === "lang") {
      localStorage.lang = ru ? "uz" : "ru";
      location.reload();
    }
    if (a === "exit") {
      await db.removeAllChannels();
      await db.auth.signOut({ scope: "local" });
      location.reload();
    }
    if (a === "page" || a === "refresh") {
      if (a === "page") {
        if ($("dialog").open) $("dialog").close();
        window.scrollTo(0, 0);
      }
      page = id || page;
      await refresh();
    }
    if (a === "csv") csv();
    if (a === "edit") edit(r);
    if (a === "delete" && confirm(remove + " · " + (r.name || id) + "?")) {
      await query(db.from(page).delete().eq(k, id).select().single());
      await refresh();
    }
    if (a === "receipt")
      $("#receiptImg").src = (
        await query(db.storage.from("receipts").createSignedUrl(r.receipt, 90))
      ).signedUrl;
    if (a === "notify") {
      b.disabled = true;
      await shop("notify", { id });
      b.remove();
      await refresh();
    }
  } catch (err) {
    warn(err);
  } finally {
    b.disabled = false;
  }
});
db.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") {
    seq++;
    $("dialog").close();
    data = {};
    login();
  }
});
document.documentElement.lang = ru ? "ru" : "uz";
db.auth
  .getSession()
  .then(({ data }) => start(data.session?.user))
  .catch((e) => {
    login();
    warn(e);
  });
