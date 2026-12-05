# JobRadar — رادار شخصی فرصت‌های شغلی

پنل فارسی و راست‌به‌چپ با **Node.js 22 + Express، React، SQLite WAL**. آگهی‌های واقعی را در زمان‌بندی دلخواه جمع‌آوری، فیلتر و مرتب می‌کند. هیچ درخواست استخدامی خودکار ارسال نمی‌شود.

## اجرا روی سیستم خودتان

```bash
npm ci
npm run build
npm start
# http://127.0.0.1:3100
```

برای توسعه: `npm run dev` و آدرس `http://127.0.0.1:5173`. در اولین ورود رمز حداقل ۱۲ کاراکتری بسازید. سپس ترجیحات شغلی، منابع، کلید DeepSeek و زمان‌بندی را در پنل تعیین کنید. اجرای خودکار و تحلیل AI در نصب جدید خاموش‌اند. هیچ آگهی ساختگی در برنامهٔ اصلی درج نمی‌شود.

## امکانات

- داشبورد آمار، روند ۱۴روزه، اجرای بعدی و بودجهٔ AI.
- جست‌وجوی عنوان، شرکت و مکان؛ فیلتر دورکاری، کشور، شهر، نوع همکاری، سن آگهی، مهارت و کلمات ممنوع.
- جزئیات کامل، لینک اصلی، حقوق در صورت ارائهٔ منبع، امتیاز تطبیق محلی و امتیاز انتخابی DeepSeek.
- وضعیت‌های جدید، پسندیده، نامناسب، اپلای‌شده، مصاحبه، پیشنهاد، ردشده و حذف‌شده؛ یادداشت و تاریخچه.
- مسیر اپلای به‌صورت ستون‌های مراحل؛ خروجی CSV با پیشگیری از فرمول‌های ناخواسته.
- پایش منابع، خطاها، زمان اجرا، ضربان اجرا، تعداد دریافت/جدید/تکراری/فیلترشده و دفتر مصرف AI.
- ورود با رمز هش‌شدهٔ scrypt، نشست HttpOnly و SameSite، محدودیت تلاش ورود و بررسی Origin.
- کلید DeepSeek با AES-256-GCM در سرور ذخیره می‌شود و به مرورگر برنمی‌گردد.

## منابع و محدودیت پوشش

| منبع | نحوهٔ افزودن | محدوده |
| --- | --- | --- |
| Remotive | پیش‌فرض | فید عمومی فرصت‌های دورکار؛ پوشش همان فید |
| Arbeitnow | پیش‌فرض | آخرین صفحهٔ فید عمومی، با تمرکز بر آلمان |
| Greenhouse | نام واقعی شرکت + شناسه یا URL برد | برد عمومی شرکت |
| Lever | نام واقعی شرکت + شناسه یا URL برد جهانی | برد عمومی شرکت؛ برد EU فعلاً پشتیبانی نمی‌شود |
| Ashby | نام واقعی شرکت + شناسه یا URL برد | مشاغل منتشرشده و قابل‌نمایش شرکت |
| RSS / Atom | URL عمومی HTTPS | حداکثر ۳۰۰ مورد هر فید |
| صفحهٔ شرکت | URL استخدام عمومی HTTPS | JSON-LD نوع JobPosting در صفحه یا حداکثر ۸ لینک داخلی |

نام شرکت در منابع ATS را دقیق و یکسان بنویسید. صفحات شرکت باید HTML قابل‌خواندن و دادهٔ استاندارد داشته باشند. سایت‌های وابسته به ورود یا رندر جاوااسکریپت مانند LinkedIn مستقیماً پشتیبانی نمی‌شوند. این برنامه تمام اینترنت را ایندکس نمی‌کند؛ کیفیت پوشش به منابع فعال بستگی دارد. برای منابع شرکت/RSS، robots.txt و فاصلهٔ خزیدن رعایت می‌شود. در صورت خطای robots، خزیدن متوقف می‌شود.

کشور و شهر در اطلاعات مکان جست‌وجو می‌شوند؛ برای کشورهای رایج، نام و کدهای متداول تطبیق داده می‌شود. نام‌ها را ترجیحاً انگلیسی وارد کنید. شهرِ تنها بدون کشور همیشه قابل تعیین کشور نیست؛ آگهی دارای مکان نامشخص با فیلتر مکانی سخت کنار گذاشته می‌شود. دورکاری نشانهٔ مجوز کار از تمام کشورها یا اسپانسر ویزا نیست. آگهی بی‌تاریخ از فیلتر سن عبور می‌کند و تاریخش «اعلام نشده» نمایش داده می‌شود.

## تشخیص تکراری و نگهداری وضعیت

شناسهٔ آگهی در منبع، URL بدون پارامترهای رهگیری، و اثرانگشت عنوان + شرکت نرمال‌شده + مکان بررسی می‌شوند. آگهی تکراری دوباره درج نمی‌شود و وضعیت کاربر هرگز با دریافت مجدد بازنشانی نمی‌شود. «حذف» نرم است؛ رکورد برای جلوگیری از ظهور مجدد نگه داشته می‌شود. عنوان‌ها/مکان‌های بسیار متفاوت ممکن است به‌عنوان فرصت جداگانه تشخیص داده شوند؛ تطبیق معناییِ نامطمئن خودکار ادغام نمی‌شود.

فهرست پیش‌فرض فقط موارد جدید و پسندیدهٔ منطبق با ترجیحات فعلی را نشان می‌دهد. اپلای‌ها و مراحل بعد در تب‌های مستقل و مسیر اپلای در دسترس‌اند. تغییر ترجیحات رکوردها و تاریخچه را حذف نمی‌کند.

## کنترل مصرف DeepSeek

کشف زندهٔ وب با Search API دیپ‌سیک انجام می‌شود و سقف درخواست جدا دارد؛ استخراج ساختاریافته از منابع بدون مصرف توکن مدل است. پس از فیلتر و حذف تکراری‌ها، آگهی‌های بالای حداقل امتیاز محلی به‌ترتیب امتیاز و تا سقف هر اجرا بررسی می‌شوند. متن شرح محدود و پاسخ حداکثر ۳۰۰ توکن است؛ thinking غیرفعال است. نتیجه بر اساس مدل، پروفایل و متن مؤثر کش می‌شود. پروفایل/متن تغییر کند، تحلیل مجدد مجاز می‌شود.

پیش از هر درخواست، بودجهٔ محافظه‌کارانه بر اساس اندازهٔ ورودی و سقف خروجی رزرو و پس از پاسخ با usage واقعی اصلاح می‌شود. مصرف گزارش‌نشده، timeout یا خاموشی حین درخواست، رزروشده باقی می‌ماند؛ درخواست پولی خودکار retry نمی‌شود. مرز روز UTC است. مدل از پنل قابل‌تغییر است و باید در حساب DeepSeek شما در دسترس باشد. بدون کلید واقعی، تست AI فقط با پاسخ شبیه‌سازی‌شده انجام می‌شود.

## استقرار Ubuntu با Docker و HTTPS

نیاز پیشنهادی: Ubuntu، یک vCPU، حداقل ۱ گیگابایت RAM، Docker Engine و Docker Compose v2. DNS دامنه را به VPS متصل کنید. پورت‌های 80 و 443 و SSH باید در دسترس باشند.

```bash
cd /opt/jobradar
cp .env.example .env
chmod 600 .env
openssl rand -hex 32  # برای ENCRYPTION_KEY
openssl rand -hex 32  # جداگانه برای SETUP_TOKEN
# مقادیر DOMAIN، ACME_EMAIL و دو مقدار تصادفی را در .env جایگزین کنید.
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 app
```

Caddy گواهی TLS را خودکار می‌گیرد. سرویس برنامه مستقیماً روی اینترنت منتشر نمی‌شود. `SETUP_TOKEN` در اولین راه‌اندازی وارد می‌شود تا شخص دیگری نتواند نصب تازه را تصاحب کند. پس از ساخت حساب، رمز حساب برای ورود کافی است. `ENCRYPTION_KEY` باید دقیقاً ۶۴ کاراکتر hex باشد؛ آن را همراه بکاپ، جدا و امن نگه دارید. تغییرش کلید API ذخیره‌شده را غیرقابل‌خواندن می‌کند. در اجرای محلی بدون این متغیر، کلید رمزنگاری داخل همان دیتابیس نگه داشته می‌شود و در برابر سرقت کل فایل دیتابیس جداسازی ایجاد نمی‌کند.

Compose شامل کاربر غیر root، فایل‌سیستم فقط‌خواندنی، volume پایدار، محدودیت حافظه، healthcheck، چرخش لاگ و restart است. **فقط یک نمونهٔ app** اجرا کنید؛ زمان‌بندی برای استقرار تک‌پردازشی طراحی شده است. SQLite برای این پنل شخصی کم‌هزینه و کافی است. بازکردن پنل در مرورگر شرط اجرای جاب نیست.

اگر دامنه ندارید، موقتاً از تونل SSH استفاده کنید و برنامه را با `NODE_ENV=development HOST=127.0.0.1` پشت پورت محلی سرور اجرا کنید. اجرای مستقیم HTTP عمومی با کوکی‌های production سازگار نیست؛ HTTPS را برای استفادهٔ نهایی تنظیم کنید.

جایگزین Docker: فایل `deploy/jobradar.service` همراه reverse proxy دارای HTTPS. برنامه در `/opt/jobradar` و تنظیمات محیطی در `/etc/jobradar.env` با دسترسی 600 قرار می‌گیرند. APP_ORIGIN، ENCRYPTION_KEY، SETUP_TOKEN و در صورت reverse proxy، TRUST_PROXY=1 را تنظیم کنید.

### بکاپ و بازیابی

```bash
./deploy/backup.sh
```

این اسکریپت از SQLite Online Backup API استفاده می‌کند؛ کپی سادهٔ فایل باز ممکن است WAL را از دست بدهد. فایل بکاپ و `.env` را به مقصد امن دیگری منتقل کنید. برای بازیابی:

```bash
docker compose stop app
# بکاپ سالم را در volume app_data جایگزین jobradar.sqlite کنید.
# فقط در حالت متوقف، فایل‌های قدیمی jobradar.sqlite-wal و -shm را حذف کنید.
# مالک فایل باید UID/GID کاربر node یعنی 1000:1000 باشد.
docker compose up -d app
```

متغیر ENCRYPTION_KEY باید همان مقدار قبلی بماند. `docker compose down -v` داده‌ها را حذف می‌کند؛ برای به‌روزرسانی از `docker compose up -d --build` استفاده کنید.

## تست و بررسی

```bash
npm run ci                    # syntax، بررسی فرانت، تست‌های backend/API، build و audit
npx playwright install chromium
npm run test:e2e              # جریان کامل مرورگر، موبایل و دسکتاپ با دادهٔ آزمایشی جدا
npm run smoke:live            # اختیاری؛ دریافت واقعی از پنج منبع، بدون AI و بدون ذخیره در دیتابیس اصلی
docker build -t jobradar:local .
./deploy/smoke-docker.sh       # اجرای image سخت‌گیری‌شده و بررسی ماندگاری بعد از restart
```

تست مرورگر از دیتابیس `test-results/e2e.sqlite` و fixture مشخص استفاده می‌کند. اسکرین‌شات‌ها در `artifacts/` هستند؛ محیط اصلی از این داده‌ها استفاده نمی‌کند. تست زنده به اینترنت و سلامت منابع وابسته است. `.ci/test.sh` چک اصلی پروژه است. پیکربندی زمان‌بندی از سرور نگه داشته می‌شود؛ بعد از قطعی، یک اجرای عقب‌افتاده در اولین بررسی انجام می‌شود، نه اجرای انباشتهٔ تمام بازه‌های ازدست‌رفته.

## ساختار

- `server/app.js`: API احراز هویت، تنظیمات، آگهی، منابع و گزارش.
- `server/lib/sources.js`: آداپتور منابع عمومی و صفحات شرکت.
- `server/lib/network.js`: HTTPS عمومی، جلوگیری از SSRF و DNS rebinding، سقف پاسخ و timeout.
- `server/lib/matching.js`: نرمال‌سازی، فیلتر، امتیاز اولیه و تشخیص تکراری.
- `server/lib/ai.js`: رتبه‌بندی، کش و رزرو بودجه.
- `server/lib/runner.js`: زمان‌بندی پایدار، اجرای ترتیبی منابع و گزارش.
- `web/src`: پنل واکنش‌گرا با فونت محلی؛ بدون نیاز به CDN فونت.
- `deploy`: Caddy، systemd، بکاپ و بررسی Docker.

مرجع قرارداد منابع: [DeepSeek](https://api-docs.deepseek.com/api/create-chat-completion/)، [Greenhouse](https://docs.greenhouse.io/job-board.html)، [Lever](https://github.com/lever/postings-api)، [Ashby](https://developers.ashbyhq.com/docs/public-job-posting-api).

## استقرار خصوصی بدون دامنه، از طریق تونل SSH

این حالت فقط پورت loopback سرور را منتشر می‌کند و ارتباط راه دور با SSH رمزنگاری می‌شود. در `/opt/jobradar/.env` مقدار ENCRYPTION_KEY لازم است:

```bash
# روی VPS:
docker compose -f compose.tunnel.yaml up -d --build
# روی سیستم خودتان:
ssh -N -L 3100:127.0.0.1:3100 root@YOUR_SERVER_IP
# سپس در مرورگر: http://127.0.0.1:3100
```

مرورگر باید با همین آدرس باز شود تا بررسی Origin درست باشد. در این حالت COOKIE_SECURE=false تنها برای آدرس محلیِ پشت تونل تنظیم شده؛ پورت را به 0.0.0.0 تغییر ندهید. حساب را در اولین ورود خودتان بسازید. پس از اضافه‌کردن دامنه، با فایل `compose.yaml` و تنظیمات HTTPS راه‌اندازی کنید؛ کوکی امن خودکار فعال می‌شود. برای بکاپ این حالت از `COMPOSE_FILE=compose.tunnel.yaml ./deploy/backup.sh` استفاده کنید.

برای بکاپ روزانه، `deploy/jobradar-backup.service` و `deploy/jobradar-backup.timer` را در `/etc/systemd/system/` کپی کنید و `systemctl enable --now jobradar-backup.timer` را اجرا کنید. فایل سرویس برای حالت تونل آماده است؛ برای حالت دامنه مقدار COMPOSE_FILE را به compose.yaml تغییر دهید. اجرا حدود ساعت 03:00 UTC و نگهداری محلی ۱۴ روز است؛ بکاپ روی همان VPS جایگزین نسخهٔ خارج از سرور نیست.

## دسترسی عمومی مستقیم با IP

برای دسترسی HTTP بدون دامنه، PUBLIC_ORIGIN=http://YOUR_SERVER_IP و SETUP_TOKEN را در .env تنظیم و `docker compose -f compose.public.yaml up -d --wait` اجرا کنید. پورت عمومی ۸۰ است و بررسی Origin با همین IP انجام می‌شود. توکن راه‌اندازی از تصاحب حساب اولیه جلوگیری می‌کند. ارتباط HTTP رمزنگاری‌شده نیست؛ برای HTTPS با دامنه از compose.yaml استفاده کنید. تایمر بکاپ در تنظیم فعلی از compose.public.yaml استفاده می‌کند.

## English / Persian interface and Madrid preferences

English is the default interface language. The selector on the sign-in screen and top bar switches between English (LTR) and Persian (RTL), saves your choice in this browser, and formats dates and numbers for the selected locale. Existing job descriptions and personal notes retain their original language. This feature makes no translation API calls and consumes no AI tokens.

New installations use the four location targets described below, with no restriction on employment type. Work modes and employment types can be selected in any combination in Settings; list filters are also available. Canonical types include full-time, part-time, contract, internship, freelance, temporary and volunteer work. Common English, Spanish and German employment labels are normalized without AI. When source metadata does not identify a work mode, it remains unknown rather than being assumed on-site. Selecting specific modes/types excludes unknown values unless explicitly included.

Earlier deployment versions added Fever, Celonis and Datadog as supplemental Madrid sources. The live discovery engine no longer seeds a fixed employer list; previously saved sources and manual application states are preserved. `npm run configure:madrid` applies the owner's requested Madrid preferences once to an existing installation, preserving other settings, credentials and statuses.

Temporary 502/503/504 responses and network timeouts are retried at most twice for API GET requests only. POST/PUT/PATCH/DELETE actions and paid AI calls are not automatically retried. Polling requests do not overlap while waiting. Non-JSON gateway error pages produce a readable error instead of a JSON parser failure. If the browser reports a loopback proxy address such as 127.0.0.1:12334, check that proxy or VPN's route to the VPS; the app cannot repair an external proxy.


## Live web discovery — primary search engine

The primary phase now searches the live web through DeepSeek’s Search API using your saved DeepSeek key. It is not limited to saved feeds or a seeded company list. Editable role keywords, countries/cities, contract preferences and English/Spanish query variants create a rotating pool of searches; custom queries can override it. The default roles, technologies and four location targets are listed below.

Each result retains its title, original URL, search summary, query and verification state under **Web discoveries**. Public Greenhouse/Lever/Ashby boards are recognized from newly found URLs and added automatically within the per-run limit. Other pages are checked for publisher JSON-LD or schema.org microdata. Only validated structured jobs enter the main opportunities list. A blocked page or missing structured data stays as an explicitly unverified lead, with a link for manual review. Applied/deleted states persist for both leads and verified jobs; changing the search profile hides leads from a different profile by default.

Default limits: 4 search requests per run, 36 requests per UTC day, 50 results per query, 120 pages checked per run, 4 new company boards per run, a 4-hour query cache and 20 saved sources checked per run. These controls are editable in **Settings → Live web discovery**. Search requests are billed separately by the provider from model tokens; all attempts conservatively consume the request cap, including uncertain timeouts. Neither paid search requests nor paid ranking calls are retried automatically. Cached searches do not consume the request cap. The model-token budget continues to protect optional ranking independently.

Saved feeds are supplemental coverage. There is no fixed employer list in the discovery engine. Search index coverage, publisher access rules and posting freshness still limit what can be found; no system can promise an exhaustive crawl of every website. Standard pages are validated; JavaScript-only, login-protected or bot-protected pages can remain unverified. No AI-generated URLs or invented job facts are inserted as verified jobs.

For an existing deployment, `npm run configure:profile` applies the four-hour profile once and enables the periodic schedule. **A valid saved DeepSeek key is required** for web discovery. The **Web discoveries** page and run logs show blocked/limited/failed phases explicitly, along with actual queries, request usage, new company sources and verification reasons.

API contract and billing references: [DeepSeek Search API](https://api-docs.deepseek.com/api/search/) and [Search & Fetch guide](https://api-docs.deepseek.com/guides/search/).


### Default four-hour search profile

The default search runs every four hours for Backend Developer, Backend Engineer, Software Developer, Software Engineer, Full Stack Developer and Fullstack Engineer. Listings must mention **Node.js or Python** in the title or description. The four location targets are alternatives: on-site in Madrid, hybrid in Madrid, remote in Europe, or explicitly worldwide remote. Remote restrictions are shown when the source provides them; a European listing may still restrict eligible countries. Unknown workplace modes and unknown remote coverage are not assumed to qualify.

Each sweep covers all four targets. Queries rotate through broad searches, supported ATS domains and individual role/technology combinations in English and Spanish. The 36-request daily cap covers six scheduled sweeps plus manual-search headroom. Optional AI ranking retains its separate token budget. Remotive, a supplemental source, is checked at most every six hours under its published API guidance.

Settings → Search preferences allows editing titles, technologies, ANY/ALL technology matching and location targets. Deselect every location target to use the custom country/city filters. All employment types are included by default.

For an existing deployment, stop the app and run `npm run configure:profile` once to apply this profile while retaining listings. **Only when an intentional deletion is requested**, use `npm run configure:profile -- --reset-results` while the app is stopped. This deletes jobs, listing states/history, web leads and the search cache; it preserves accounts, the saved API key, sources and financial usage ledgers. The migration is marked once and will not delete results again on subsequent invocations. Back up the database before resetting.


Page validation shares its budget across search queries rather than checking all Madrid results before remote results. A bounded share resumes older pending pages. Pending verification continues if the paid search request cap is exhausted. Explicit work arrangements in the publisher's job description (for example “Hybrid-flexible” or “Hybrid work model”) supplement structured workplace metadata; unrelated references to hybrid cloud systems are not treated as workplace evidence. Filtered leads retain their concrete rejection reasons.


### Discovery throughput and verification backlog

The default rotating pool has 68 distinct queries for this profile, including supported ATS domains and specific role/technology combinations. There is no employer whitelist. Each sweep still uses at most four Search requests and respects the existing 36-request daily cap. Apply links on publisher pages can discover additional Greenhouse, Lever and Ashby boards, even when the page lacks structured JobPosting data.

A search sweep can verify up to 120 pages. While scheduling is enabled, a separate verification run resumes up to 30 pending pages every 15 minutes, without calling paid Search or moving the four-hour search deadline. Only newly discovered, never-fetched company boards are fetched during those background runs. Normal optional ranking still respects its separate saved token budget. Pages from up to three origins are checked concurrently, with each origin serialized to preserve crawl delays. Filtered/unstructured pages have a 24-hour verification cooldown and unavailable pages a six-hour cooldown, keyed by the search profile and actual check time, rather than the time a search result resurfaced. Verification runs appear separately in Monitoring.

Existing deployments: back up and stop the service, then run `node server/configure-coverage.js` in the app image before restarting. This one-time upgrade raises page verification capacity, rotates the query cursor and preserves jobs, application states, notes, accounts, API keys and paid budgets. It does not reset results.
