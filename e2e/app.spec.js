import { test, expect } from "@playwright/test";
test("setup, discovery, suppression, settings, monitoring and responsive panel", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() =>
    localStorage.setItem("jobradar.language", "fa"),
  );
  await page.goto("/");
  await page
    .getByLabel("رمز عبور", { exact: true })
    .fill("browser-test-password-2026");
  await page.getByRole("button", { name: "ساخت پنل شخصی" }).click();
  await expect(
    page.getByRole("heading", { name: "یک قدم نزدیک‌تر به شغل بعدی." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "جست‌وجوی جدید" }).first().click();
  await expect
    .poll(async () =>
      page.request
        .get("/api/jobs")
        .then((r) => r.json())
        .then((d) => d.total),
    )
    .toBe(2);
  await page.getByRole("link", { name: "فرصت‌های شغلی" }).click();
  await expect(
    page.getByRole("button", { name: "Senior Backend Developer", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Senior Backend Developer", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("link", { name: "مشاهدهٔ آگهی اصلی" }),
  ).toHaveAttribute("href", "https://example.com/careers/backend");
  await dialog.getByLabel("وضعیت آگهی").selectOption("applied");
  await expect(dialog.getByLabel("وضعیت آگهی")).toHaveValue("applied");
  await dialog.getByLabel("یادداشت شخصی").fill("پیگیری هفتهٔ آینده");
  await dialog.getByRole("button", { name: "ذخیرهٔ یادداشت" }).click();
  await expect(page.getByRole("status")).toContainText("یادداشت ذخیره شد");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Senior Backend Developer", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "جست‌وجوی جدید" }).first().click();
  await expect
    .poll(async () =>
      page.request
        .get("/api/runs")
        .then((r) => r.json())
        .then((r) => r[0].status),
    )
    .toBe("success");
  await expect(
    page.getByRole("button", { name: "Senior Backend Developer", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "اپلای‌شده", exact: true }).click();
  await page
    .getByRole("button", { name: "Senior Backend Developer", exact: true })
    .click();
  await expect(page.getByLabel("یادداشت شخصی")).toHaveValue(
    "پیگیری هفتهٔ آینده",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "منابع جست‌وجو", exact: true }).click();
  await page.getByRole("button", { name: "افزودن منبع", exact: true }).click();
  await page.getByLabel("نام شرکت یا منبع").fill("Test Company");
  await page.getByLabel("شناسهٔ برد یا آدرس صفحهٔ استخدام").fill("test-company");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "افزودن منبع", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Test Company" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "تنظیمات رادار", exact: true }).click();
  await page
    .getByRole("button", { name: "زمان‌بندی اجرا", exact: true })
    .click();
  await page.getByLabel("فاصلهٔ بین اجراها · ساعت", { exact: true }).fill("4");
  await page
    .getByRole("switch", { name: "جست‌وجوی خودکار", exact: true })
    .click();
  await page.getByRole("button", { name: "ذخیرهٔ تنظیمات" }).click();
  await expect(page.getByRole("status")).toContainText("تنظیمات ذخیره شد");
  await page.getByRole("button", { name: "DeepSeek و بودجه" }).click();
  await page
    .getByLabel("کلید API", { exact: true })
    .fill("sk-browser-test-not-real");
  await page.getByRole("button", { name: "ذخیرهٔ امن کلید" }).click();
  await expect(page.getByText("کلید ذخیره شده", { exact: true })).toBeVisible();
  await expect(page.getByLabel("جایگزینی کلید")).toHaveValue("");
  await page.getByRole("link", { name: "مانیتورینگ", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "گزارش اجرای جست‌وجو" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "جزئیات اجرای 2" }).click();
  await expect(
    page.getByText("آخرین ضربان اجرا:", { exact: false }),
  ).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.getByRole("link", { name: "نمای کلی", exact: true }).click();
  await page.screenshot({
    path: "artifacts/dashboard-desktop.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("heading", { name: "یک قدم نزدیک‌تر به شغل بعدی." }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "artifacts/dashboard-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.getByRole("button", { name: "باز کردن منو" }).click();
  await page.getByRole("link", { name: "فرصت‌های شغلی" }).click();
  await expect(
    page.getByRole("heading", { name: "فرصت‌های شغلی", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "artifacts/jobs-mobile.png", fullPage: true });
  expect(errors).toEqual([]);
});

test("all panel pages fit narrow phones, tablets and desktop screens", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("jobradar.language", "fa"),
  );
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const login = await page.request.post("/api/auth/login", {
    data: { password: "browser-test-password-2026" },
  });
  expect(login.ok()).toBe(true);
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of [
      "dashboard",
      "discovery",
      "jobs",
      "pipeline",
      "sources",
      "monitor",
      "settings",
    ]) {
      await page.goto(`/#${route}`);
      await expect(page.locator(".page-heading h1")).toBeVisible();
      await page.emulateMedia({ reducedMotion: "reduce" });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        `${route} overflows at ${width}px`,
      ).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});

test("English default, persistent language switching, Madrid preferences and multiple job types", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Language", exact: true })
    .selectOption("fa");
  await expect(page.getByRole("heading", { name: "خوش برگشتی" })).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page
    .getByRole("combobox", { name: "زبان", exact: true })
    .selectOption("en");
  await page
    .getByRole("textbox", { name: "Password", exact: true })
    .fill("browser-test-password-2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "One step closer to your next job." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Radar settings", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Remove Spain", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Remove Madrid", exact: true }),
  ).toBeVisible();
  const modes = page.getByRole("group", { name: "Work modes", exact: true });
  const types = page.getByRole("group", {
    name: "Employment types",
    exact: true,
  });
  await modes.getByRole("checkbox", { name: "On-site", exact: true }).check();
  await modes.getByRole("checkbox", { name: "Hybrid", exact: true }).check();
  for (const name of ["Part-time", "Contract", "Internship"])
    await types.getByRole("checkbox", { name, exact: true }).check();
  await page
    .getByRole("button", { name: "Save settings", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Settings saved");
  const settings = await (await page.request.get("/api/settings")).json();
  expect(settings.workModes).toEqual(["onsite", "hybrid"]);
  expect(settings.employmentTypes).toEqual([
    "part_time",
    "contract",
    "internship",
  ]);
  await page.reload();
  await expect(
    modes.getByRole("checkbox", { name: "Hybrid", exact: true }),
  ).toBeChecked();
  await page
    .getByRole("combobox", { name: "Language", exact: true })
    .selectOption("fa");
  await expect(
    page
      .getByRole("group", { name: "شیوه‌های کار" })
      .getByRole("checkbox", { name: "هیبریدی", exact: true }),
  ).toBeChecked();
  await page
    .getByRole("combobox", { name: "زبان", exact: true })
    .selectOption("en");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const route of [
      "dashboard",
      "discovery",
      "jobs",
      "pipeline",
      "sources",
      "monitor",
      "settings",
    ]) {
      await page.goto(`/#${route}`);
      await expect(page.locator(".page-heading h1")).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        `${route} English overflow at ${width}px`,
      ).toBe(true);
      const untranslated = await page
        .locator(".content")
        .evaluate((el) =>
          /[\u0600-\u06ff]/.test(
            el.innerText.replace(/پیگیری هفتهٔ آینده/g, ""),
          ),
        );
      expect(
        untranslated,
        `${route} contains untranslated interface text`,
      ).toBe(false);
    }
  }
  await page.goto("/#dashboard");
  await page.screenshot({
    path: "artifacts/dashboard-en-desktop.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "artifacts/dashboard-en-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
  expect(errors).toEqual([]);
});

test("temporary non-JSON gateway errors retry reads but never retry actions", async ({
  page,
}) => {
  const login = await page.request.post("/api/auth/login", {
    data: { password: "browser-test-password-2026" },
  });
  expect(login.ok()).toBe(true);
  let dashboardRequests = 0;
  await page.route("**/api/dashboard", async (route) => {
    dashboardRequests++;
    if (dashboardRequests <= 2)
      await route.fulfill({
        status: 502,
        contentType: "text/html",
        body: "Bad Gateway",
      });
    else await route.continue();
  });
  await page.goto("/#dashboard");
  await expect(
    page.getByRole("heading", { name: "Opportunity discovery", exact: true }),
  ).toBeVisible();
  expect(dashboardRequests).toBe(3);
  let actions = 0;
  await page.route("**/api/runs", async (route) => {
    if (route.request().method() === "POST") {
      actions++;
      await route.fulfill({
        status: 502,
        contentType: "text/html",
        body: "Bad Gateway",
      });
    } else await route.continue();
  });
  await page
    .getByRole("button", { name: "New search", exact: true })
    .first()
    .click();
  await expect(page.getByRole("status")).toContainText(
    "The gateway is temporarily unavailable",
  );
  expect(actions).toBe(1);
});

test("live discovery audit, review status and independent search budget controls", async ({
  page,
}) => {
  const login = await page.request.post("/api/auth/login", {
    data: { password: "browser-test-password-2026" },
  });
  expect(login.ok()).toBe(true);
  let applied = false;
  await page.route("**/api/discovery**", async (route) => {
    if (route.request().method() === "PATCH") {
      applied = true;
      await route.fulfill({ json: { ok: true } });
      return;
    }
    await route.fulfill({
      json: {
        items: applied
          ? []
          : [
              {
                id: 1,
                url: "https://new-company.example/jobs/backend",
                title: "Backend Engineer — Madrid",
                snippet: "A live indexed job found outside saved sources.",
                status: "unverified",
                review_status: "new",
                last_seen: new Date().toISOString(),
                search_query: "Madrid backend empleo",
              },
            ],
        total: applied ? 0 : 1,
        page: 1,
        pages: 1,
        enabled: true,
        hasApiKey: true,
        requestsToday: 2,
        dailyRequestBudget: 8,
        counts: { unverified: 1 },
        queries: [
          {
            id: 1,
            query: "Madrid backend empleo",
            status: "completed",
            created_at: new Date().toISOString(),
            result_count: 12,
          },
        ],
        latestRun: {
          discovery_status: "success",
          discovery_note:
            "1 web queries completed; 12 search results; 1 new company boards discovered; 3 pages checked.",
        },
      },
    });
  });
  await page.goto("/#discovery");
  await expect(
    page.getByRole("heading", { name: "Search beyond saved sources." }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Backend Engineer — Madrid" }),
  ).toBeVisible();
  await page.getByText("Search details", { exact: true }).click();
  await expect(page.getByText("Found by query", { exact: true })).toBeVisible();
  await page
    .locator(".lead-actions")
    .getByRole("combobox", { name: "Change review status" })
    .selectOption("applied");
  await expect(
    page.getByRole("heading", { name: "Backend Engineer — Madrid" }),
  ).toHaveCount(0);
  await page.goto("/#settings");
  await page
    .getByRole("button", { name: "Live web discovery", exact: true })
    .click();
  await page
    .getByLabel("Daily search request limit", { exact: true })
    .fill("6");
  await page
    .getByLabel("Custom search queries", { exact: true })
    .fill("Madrid backend empleo\nMadrid fullstack jobs\n");
  await page
    .getByRole("button", { name: "Save settings", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Settings saved");
  const settings = await (await page.request.get("/api/settings")).json();
  expect(settings.webDailyRequestBudget).toBe(6);
  expect(settings.webCustomQueries).toEqual([
    "Madrid backend empleo",
    "Madrid fullstack jobs",
  ]);
  await page
    .getByRole("combobox", { name: "Language", exact: true })
    .selectOption("fa");
  await expect(
    page.getByRole("heading", { name: "کشف زندهٔ آگهی از وب", exact: true }),
  ).toBeVisible();
});

test("four location targets and Node.js or Python remain editable and persist", async ({
  page,
}) => {
  const login = await page.request.post("/api/auth/login", {
    data: { password: "browser-test-password-2026" },
  });
  expect(login.ok()).toBe(true);
  await page.goto("/#settings");
  const group = page.getByRole("group", {
    name: "Location targets",
    exact: true,
  });
  for (const name of [
    "On-site in Madrid",
    "Hybrid in Madrid",
    "Remote in Europe",
    "Remote worldwide",
  ])
    await expect(
      group.getByRole("checkbox", { name, exact: true }),
    ).toBeChecked();
  await expect(
    page.getByLabel("Technology matching", { exact: true }),
  ).toHaveValue("any");
  await expect(
    page.getByRole("button", { name: "Remove Node.js", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Remove Python", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Countries", exact: true }),
  ).toBeDisabled();
  await group
    .getByRole("checkbox", { name: "Use custom location filters", exact: true })
    .check();
  await expect(
    page.getByRole("combobox", { name: "Countries", exact: true }),
  ).toBeEnabled();
  for (const name of [
    "On-site in Madrid",
    "Hybrid in Madrid",
    "Remote in Europe",
    "Remote worldwide",
  ])
    await group.getByRole("checkbox", { name, exact: true }).check();
  await page
    .getByLabel("Technology matching", { exact: true })
    .selectOption("all");
  await page
    .getByLabel("Technology matching", { exact: true })
    .selectOption("any");
  await page
    .getByRole("button", { name: "Save settings", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Settings saved");
  const settings = await (await page.request.get("/api/settings")).json();
  expect(settings.searchTargets).toEqual([
    "madrid_onsite",
    "madrid_hybrid",
    "europe_remote",
    "worldwide_remote",
  ]);
  expect(settings.skills).toEqual(["Node.js", "Python"]);
  expect(settings.skillMatch).toBe("any");
  expect(settings.intervalHours).toBe(4);
  await page.reload();
  await expect(
    group.getByRole("checkbox", { name: "Remote worldwide", exact: true }),
  ).toBeChecked();
});
