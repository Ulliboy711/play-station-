export const ru = localStorage.lang === "ru";
export const t = (uz, r) => (ru ? r : uz);
export const name = (p) => (ru && p?.ru) || p?.name || "";
export const status = {
  new: t("Yangi", "Новый"),
  confirmed: t("Tasdiqlangan", "Подтверждён"),
  preparing: t("Tayyorlanmoqda", "В работе"),
  shipping: t("Yetkazilmoqda", "В пути"),
  completed: t("Yakunlangan", "Завершён"),
  cancelled: t("Bekor qilingan", "Отменён"),
};
export const errors = {
  closed: t(
    "Do‘kon hozir buyurtma qabul qilmayapti",
    "Магазин пока не принимает заказы",
  ),
  stock: t(
    "Mahsulot yetarli emas. Sahifani yangilang",
    "Недостаточно товара. Обновите страницу",
  ),
  changed: t(
    "Narx o‘zgardi. Qayta hisoblang",
    "Цена изменилась. Пересчитайте заказ",
  ),
  promo: t("Promokod yaroqsiz", "Промокод недействителен"),
  missing: t("Buyurtma topilmadi", "Заказ не найден"),
  limit: t("Biroz kutib qayta urining", "Повторите попытку позже"),
  image: t("JPG, PNG yoki WebP, 12 MB gacha", "JPG, PNG или WebP до 12 МБ"),
  invalid: t("Ma’lumotlarni tekshiring", "Проверьте данные"),
  upload: t("Chek yuklanmadi", "Чек не загружен"),
  server: t(
    "Ulanishda xato. Qayta urining",
    "Ошибка соединения. Повторите попытку",
  ),
};
