const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({
      viewport: { width: 320, height: 700 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    p.setDefaultTimeout(4000);
    // Emulate GitHub Pages without contacting a live domain or starting a server.
    const base = "https://username.github.io/REPOSITORY/";
    const unexpected = [],
      loaded = new Set();
    await p.route("**/*", async (route) => {
      const url = route.request().url();
      if (url === "https://telegram.org/js/telegram-web-app.js")
        return route.abort();
      if (!url.startsWith(base) || route.request().method() !== "GET") {
        unexpected.push(url);
        return route.abort();
      }
      const file = url.slice(base.length) || "index.html";
      loaded.add(file);
      return route.fulfill({ path: "webapp/" + file });
    });
    let errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const click = (s) => p.locator(s).first().click();
    await p.goto(base);
    await click(".popular button");
    for (const file of [
      "assets/logo.svg",
      "css/style.css",
      "data/objections.json",
      "data/followups.json",
      "data/company.json",
    ])
      assert(loaded.has(file), file);
    await p.fill("textarea", "Проверка");
    await click("dialog .primary");
    assert.equal(
      await p.evaluate(() => navigator.clipboard.readText()),
      "Проверка",
    );
    await click("dialog .star");
    await p.reload();
    await click("nav button:nth-child(4)");
    assert.equal(await p.locator("article").count(), 1);
    await click("nav button:nth-child(2)");
    await p.fill("input", "ЦЕНА");
    await p.selectOption('[aria-label="Язык"]', "kk");
    await p.selectOption('[aria-label="Стиль"]', "short");
    assert.equal(await p.locator("article").count(), 1);
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      320,
    );
    await click("nav button:last-child");
    await p.selectOption("select:first-of-type", "dark");
    assert.equal(await p.getAttribute("html", "data-dark"), "true");
    await click(".primary");
    await p.fill("dialog input", "Название");
    await p.fill("textarea", "Текст");
    await click("dialog .primary");
    await click(".name");
    await click("text=Изменить шаблон");
    await p.fill("textarea", "Правка");
    await click("dialog .primary");
    assert.equal(await p.textContent(".preview"), "Правка");
    await click("#build");
    await click("dialog .primary");
    assert.ok(!(await p.inputValue("textarea")).includes("{{"));
    await p.reload();
    await click("nav button:last-child");
    assert.equal(await p.textContent(".preview"), "Правка");
    assert.equal(await p.getAttribute("html", "data-dark"), "true");
    await p.locator("select").nth(1).selectOption("kk");
    await p.reload();
    await click("nav button:nth-child(2)");
    assert.equal(await p.inputValue('[aria-label="Язык"]'), "kk");
    await click("nav button:last-child");
    await p.locator("select").nth(1).selectOption("");
    await p.addInitScript(() => {
      window.Telegram = {
        WebApp: {
          platform: "ios",
          colorScheme: "dark",
          themeParams: {},
          isVersionAtLeast: () => true,
          ready() {
            window.readyCalled = true;
          },
          expand() {
            window.expanded = true;
          },
          BackButton: {
            onClick(fn) {
              window.goBack = fn;
            },
            show() {},
            hide() {},
          },
        },
      };
    });
    await p.reload();
    await click("nav button:nth-child(3)");
    await p.selectOption('[aria-label="Этап"]', "4");
    assert.equal(await p.locator("article").count(), 8);
    assert(await p.evaluate(() => window.readyCalled && window.expanded));
    await p.evaluate(() => window.goBack());
    await click(".popular button");
    await click("text=Другой ответ");
    let original = await p.inputValue("textarea");
    await p.fill("textarea", "test");
    await click("text=Сбросить");
    assert.equal(await p.inputValue("textarea"), original);
    await p.evaluate(() => {
      window.Telegram.WebApp.BackButton.show = () => {
        throw Error("Unsupported");
      };
    });
    await click("text=Закрыть");
    await click("nav button:nth-child(2)");
    await p.waitForSelector("article");
    await p.route("**/company.json", (r) => r.abort());
    await p.reload();
    await p.waitForSelector("text=Повторить");
    assert.deepEqual(errors, []);
    assert.deepEqual(unexpected, []);
    console.log("Browser checks passed");
  } finally {
    await browser.close();
  }
})();
