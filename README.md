# PS STORE

PlayStation do‘koni. HTML, CSS, ES modullar, Supabase va Telegram. Frontendni yig‘ish uchun Node.js shart emas.

## Joriy loyiha

Supabase loyihasi [play station](https://supabase.com/dashboard/project/fgbstucuaavzxixgkrru). Jadvallar, RLS, Storage, Realtime publication va `shop` Edge Function o‘rnatilgan. Bu loyihada `schema.sql` ni ikkinchi marta bajarmang. `config.example.js` bevosita import qilinadi. Undagi publishable key brauzer uchun ochiq. Maxfiy kalitlarni bu faylga yozmang.

Katalogda 9 ta mahsulot va 3 ta banner bor. Narxlar belgilanmagan, qoldiq nol, buyurtma qabul qilish o‘chiq. Do‘kon egasi ma’lumotlarni kiritguncha sayt katalog sifatida ochiladi.

## 1. Adminni birinchi marta ulash

1. [Supabase Auth](https://supabase.com/dashboard/project/fgbstucuaavzxixgkrru/auth/users) → Add user → Create new user orqali do‘kon egasining emaili va kuchli parolini kiriting. Emailni tasdiqlang. Mijozlar uchun ro‘yxatdan o‘tish kerak emas. Auth sozlamalarida yangi foydalanuvchilar uchun ochiq signup’ni o‘chiring.
2. Yaratilgan foydalanuvchi UID qiymatini nusxalang. SQL Editor’da quyidagi o‘ringa qo‘yib bajaring.

```sql
insert into public.profiles (id, is_admin)
values ('ADMIN-UID'::uuid, true)
on conflict (id) do update set is_admin = true;
```

3. `/admin.html` manzilida kiring. Cloudflare’da `/admin` manzili ham ishlatiladi. Admin sessiyasi joriy tab uchun saqlanadi. Vakolatni tugatish uchun shu UID bo‘yicha `is_admin=false` qiling va Auth sessiyalarini bekor qiling.
4. Sozlamalarda Telegram va Instagram username, telefon, olib ketish manzili, yetkazish haqi va karta to‘lovi uchun ommaviy ko‘rsatmalarni kiriting. Karta maydoni bo‘sh bo‘lsa, karta to‘lovi taklif qilinmaydi. Manzil bo‘sh bo‘lsa, olib ketish yopiq. Maxfiy bank ma’lumotlarini yozmang.
5. Mahsulotlar bo‘limida haqiqiy narx, chegirma foizi va qoldiqni yozing. Bir nechta JPG, PNG yoki WebP tanlash mumkin. Birinchi rasm muqovaga chiqadi. Buyurtma tarixiga bog‘langan mahsulotni yashirish uchun “Faol” belgisini olib tashlang. Rasmlar katalogdan o‘chirilganda eski obyektlar Storage’da qolishi mumkin. Ishlatilmayotgan fayllarni tekshirib tozalang.
6. Banner rasmini, matnini va kategoriya havolasini belgilang. Promokodlar 3–32 belgidan iborat. A–Z, 0–9, pastki chiziq va chiziqcha mumkin. Muddat Toshkent vaqti bilan belgilangan kun oxirigacha. Mahsulot chegirmasidan keyin promokod qo‘llanadi, yetkazishga chegirma berilmaydi.

## 2. Cloudflare Pages

GitHub repozitoriysini Cloudflare Workers & Pages → Create → Pages orqali ulang. Production branch `main`, framework `None`, root repozitoriy ildizi, build command `sh build.sh`, output directory `dist`. Build frontend fayllari va `_headers` ni ajratadi. SQL, README va server kodi saytga chiqmaydi. GitHub’siz joylashtirish uchun `PS-Store-Pages.zip` ni Pages Direct Upload orqali yuklang. Fayl ichida `index.html` ildizda bo‘lishi kerak. Bir loyiha uchun mos deploy usulini boshidan tanlang.

Mahalliy tekshiruv uchun loyiha papkasida bajaring.

```sh
sh build.sh
python3 -m http.server 8080 --directory dist
```

[Do‘kon](http://localhost:8080/) · [Admin](http://localhost:8080/admin.html). Lokal sahifa ham konfiguratsiyada ko‘rsatilgan haqiqiy Supabase’ga ulanadi. Onlayn muhitda HTTPS talab qilinadi.

## 3. Telegram

BotFather orqali bot yarating, botga admin hisobidan /start yuboring yoki uni tegishli yopiq guruhga qo‘shing. [Edge Function Secrets](https://supabase.com/dashboard/project/fgbstucuaavzxixgkrru/functions/secrets) ichida quyidagi uchta qiymatni saqlang.

| Kalit | Qiymat |
|---|---|
| TELEGRAM_BOT_TOKEN | BotFather bergan token |
| TELEGRAM_CHAT_ID | Admin chatining yoki yopiq guruhning raqamli ID qiymati |
| ADMIN_URL | Saytning to‘liq HTTPS admin havolasi |

Webhook kerak emas. Xabar buyurtma saqlangandan keyin yuboriladi. Telegram xatosi buyurtmani bekor qilmaydi. Admin jadvalida Telegram ustuni “Yo‘q” bo‘lsa, buyurtmani ochib Telegram tugmasi orqali qayta yuborish mumkin. Telegram xabarlari mijoz ismi va telefonini o‘z ichiga oladi. Chatga kirishni faqat vakolatli xodimlarga bering.

## 4. Savdoni ishga tushirish

- Egasi mahsulot rasmlaridan tijoratda foydalanish huquqini tekshirsin. Zarur rasmlarni o‘z fotosuratlariga almashtirsin. Dastlabki tasvirlar [PS5](https://www.playstation.com/en-us/ps5/), [PS5 Pro](https://www.playstation.com/en-us/ps5/ps5-pro/) va [DualSense](https://www.playstation.com/en-us/accessories/dualsense-wireless-controller/) sahifalaridan optimallashtirilgan. Brend va tasvirlar tegishli egalariga qarashli.
- Do‘konning mijoz ma’lumotlarini qayta ishlash, yetkazish va qaytarish shartlarini kelishib oling.
- Yopiq tekshiruvda savdoni yoqing. Bitta haqiqiy nazorat buyurtmasini yuboring. Yangi buyurtmani ikkinchi ochiq admin oynasi va Telegram’da tekshiring. Mijozga berilgan UUID kodini saqlang. Kodni olgan shaxs holatni ko‘ra oladi. Kuzatuvda ism, telefon, manzil va chek manzili qaytarilmaydi.
- Karta chekini mijoz kuzatuv oynasida rasm sifatida yuklaydi. Admin uni 90 soniyali havola orqali ochadi. Bankda pul tushganini mustaqil tekshirgach, “To‘lov olindi”ni belgilaydi. Chek yoki karta tanlovi to‘lovni avtomatik tasdiqlamaydi. Naqd to‘lov ham pul olinganda belgilanadi.
- Yakunlangan va bekor qilingan buyurtmalar yopiladi. Bekor qilish qoldiqni qaytaradi. Bank orqali pul qaytarish alohida qo‘lda bajariladi. To‘lanmagan buyurtmalar avtomatik muddati tugamaydi. Admin keraksiz buyurtmalarni bekor qilishi kerak.
- Hisobotga faqat to‘lovi tasdiqlangan yakuniy buyurtmalar kiradi. Tushum yetkazish haqini ham o‘z ichiga oladi. Haftaning boshi dushanba, vaqt zonasi Asia/Tashkent. CSV hisobotda shaxsiy ma’lumotlar yo‘q.
- Katalog va savatchani telefon va desktopda tekshiring. Haqiqiy qoldiqni qayta solishtiring. Sozlamalarda buyurtma qabul qilishni shundan keyin ochiq qoldiring.

## 5. Boshqa Supabase loyihasiga ko‘chirish

Faqat yangi bo‘sh loyihada `schema.sql` faylini SQL Editor orqali bir marta bajaring. `config.example.js` da loyiha URL va publishable key’ni, `_headers` ichida HTTPS va WSS hostlarini yangilang. CLI bilan quyidagilarni bajaring.

```sh
supabase login
supabase functions deploy shop --project-ref YANGI_PROJECT_REF
```

`supabase/config.toml` mehmon so‘rovlari uchun JWT gateway tekshiruvini o‘chiradi. Funksiya loyiha publishable key’ini tekshiradi. Bu ochiq kalit admin vakolati bermaydi. Telegram qayta yuborish uchun alohida Auth sessiyasi va admin profili tekshiriladi. Serverda Supabase taqdim etadigan SUPABASE_URL, SUPABASE_PUBLISHABLE_KEYS va default SUPABASE_SECRET_KEYS yoki service role talab etiladi. SQL’dagi checkout va limit funksiyalarini faqat service role chaqiradi. Bir IP uchun limit, telefon bo‘yicha kutish va request_id orqali takroriy so‘rovlardan himoya ishlatiladi. Ommaviy kampaniyadan oldin trafikni kuzating.

## 6. GitHub’ga lokal yuborish

Agar repozitoriy hali bo‘sh bo‘lsa, manba ZIP’ini oching. GitHub’da yozish huquqi bor hisob bilan Git’ga kirilgan terminalda loyiha ildizidan bajaring.

```sh
git init -b main
git add .
git commit -m "Release PS Store"
git remote add origin https://github.com/Ulliboy711/play-station-.git
git push -u origin main
```

Repozitoriyda yangi commit paydo bo‘lgan bo‘lsa, avval mavjud tarixni tekshiring. Force push ishlatmang.

## Kutubxonalar

`assets/lib.js` ichida @supabase/supabase-js 2.95.3 va Lucide 0.468.0 tanlangan ikonkalari mahalliy ES modulga yig‘ilgan. Manrope Latin va Cyrillic shriftlari ham lokal. Litsenziyalar `assets/licenses.txt` ichida.
