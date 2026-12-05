# استقرار فعلی — ۵ دسامبر ۲۰۲۶

- سرور: `167.88.174.11` — Ubuntu 24.04، چهار گیگابایت RAM.
- پروژه روی سرور: `/opt/jobradar`.
- اجرا: `docker compose -f compose.public.yaml`؛ یک نمونه، restart خودکار و healthcheck.
- آدرس عمومی: http://167.88.174.11/ روی پورت ۸۰؛ بدون نیاز به تونل SSH.
- ارتباط فعلی HTTP است؛ برای HTTPS با دامنه از compose.yaml استفاده کنید.
- کلید رمزنگاری اختصاصی: `/opt/jobradar/.env` با دسترسی 600؛ داخل مخزن نیست.
- داده‌ها: volume پایدار `jobradar_app_data`.
- بکاپ روزانه: `jobradar-backup.timer` حدود 03:00 UTC؛ فایل‌ها در `/opt/jobradar/backups`، نگهداری ۱۴ روز.
- حساب مدیر ساخته نشده؛ مالک پنل در اولین ورود رمز دلخواه تعیین می‌کند.
- DeepSeek و زمان‌بندی تا تنظیم ترجیحات و کلید، غیرفعال‌اند.

دسترسی فعلی مستقیم است: [بازکردن پنل](http://167.88.174.11/). دستور زیر فقط مربوط به حالت تونل قبلی است:

```bash
ssh -N -o ServerAliveInterval=30 -o ExitOnForwardFailure=yes -L 127.0.0.1:3100:127.0.0.1:3100 root@167.88.174.11
```

در اولین ورود، توکن راه‌اندازی ارسال‌شده را وارد و رمز پنل را جداگانه انتخاب کنید. توکن در فایل .env روی سرور نگه داشته می‌شود.

ترتیب شروع: ساخت حساب ← ترجیحات شغلی و کشور/شهر ← افزودن برد شرکت‌ها ← واردکردن کلید DeepSeek و سقف بودجه ← ذخیرهٔ تنظیمات ← جست‌وجوی دستی ← فعال‌کردن زمان‌بندی.

تست شبکه از خود VPS با دیتابیس موقت: پنج منبع، ۱۳۵۲ آگهی دریافتی، ۳۲ نتیجه با ترجیحات اولیه و صفر توکن AI؛ همهٔ منابع موفق بودند. هیچ آگهی آزمایشی یا حساب تستی در دیتابیس اصلی وارد نشده است. مرورگر واقعی نیز صفحهٔ راه‌اندازی VPS را از تونل بدون خطای جاوااسکریپت باز کرد. پرداخت واقعی DeepSeek تا ورود کلید کاربر آزمایش نشده است.

بررسی سرویس و بکاپ:

```bash
cd /opt/jobradar
docker compose -f compose.public.yaml ps
docker compose -f compose.public.yaml logs --tail=100 app
systemctl status jobradar-backup.timer
COMPOSE_FILE=compose.public.yaml ./deploy/backup.sh
```


## به‌روزرسانی زبان و جست‌وجوی مادرید

- رابط انگلیسی پیش‌فرض، فارسی قابل‌انتخاب، ذخیرهٔ انتخاب زبان در مرورگر؛ LTR/RTL و تاریخ/عدد هماهنگ.
- ترجیحات جغرافیایی مالک روی Spain / Madrid قرار می‌گیرند؛ همهٔ شیوه‌های کار و انواع همکاری در حالت اولیه مجازند.
- انتخاب چندگانهٔ حضوری، هیبریدی، دورکار؛ پاره‌وقت، قراردادی، کارآموزی، تمام‌وقت، فریلنس و موقت.
- منابع اولیهٔ جدید: Fever، Celonis و Datadog؛ قابل‌غیرفعال‌کردن از پنل.
- درخواست GET در خطای موقت درگاه حداکثر دو بار تکرار می‌شود؛ عملیات تغییر داده و درخواست پولی AI تکرار نمی‌شوند.
- مقدار 502 از پراکسی محلی کاربر گزارش شد؛ در بررسی مستقیم VPS بازتولید نشد. در صورت تداوم، مسیر IP سرور را از پراکسی/VPN مستثنا کنید.


## موتور اصلی کشف زندهٔ وب

- جست‌وجوی اصلی از DeepSeek Search API با کلید ذخیره‌شده انجام می‌شود؛ منابع قبلی مکمل‌اند.
- کلمات اولیه: Backend، Software Engineer و Fullstack؛ قابل‌ویرایش در پنل. مکان: Spain / Madrid.
- بودجهٔ اولیه: ۲ جست‌وجو در هر اجرا، ۸ درخواست در روز UTC؛ مستقل از سقف توکن ارزیابی.
- صفحهٔ Web discoveries عبارت جست‌وجو، URL، خلاصه، وضعیت بررسی و وضعیت اپلای هر یافته را نشان می‌دهد.
- بردهای شرکت‌ها از URLهای تازه کشف و اضافه می‌شوند؛ موتور کشف فهرست شرکت ثابت ندارد.
- لینک‌های غیرقابل‌استخراج یا تأییدنشده جدا از آگهی‌های ساختاریافته هستند.
- دستور یک‌بارهٔ پیکربندی: `docker compose -f compose.public.yaml exec -T app node server/configure-web-discovery.js`.
- تست نگهدارندهٔ اجرای کامل: `docker compose -f compose.public.yaml exec -T app node server/audit-live-search.js`؛ یک اجرای واقعی با رعایت بودجه ایجاد می‌کند.


### Apply the four-hour profile and intentionally reset old listings

Back up first with the running service, then stop it before using the one-time maintenance command:

```bash
COMPOSE_FILE=compose.public.yaml ./deploy/backup.sh
docker compose -f compose.public.yaml stop app
docker compose -f compose.public.yaml run --rm --no-deps app node server/configure-search-profile.js --reset-results
docker compose -f compose.public.yaml up -d --wait app
```

Omit `--reset-results` to preserve existing listings. The one-time marker prevents repeated purges. API keys, accounts, sources and request/token usage ledgers are retained. The next scheduled sweep is four hours later; start **New search** in the panel for an immediate sweep.


### Upgrade discovery throughput without resetting results

```bash
COMPOSE_FILE=compose.public.yaml ./deploy/backup.sh
docker compose -f compose.public.yaml stop app
docker compose -f compose.public.yaml run --rm --no-deps app node server/configure-coverage.js
docker compose -f compose.public.yaml up -d --wait app
```

This preserves all listings, review states and financial limits. Monitoring records `verification` runs for the unpaid Search backlog worker; normal search sweeps retain the four-hour schedule.
