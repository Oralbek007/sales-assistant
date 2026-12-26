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
    await click(".ai-open");
    await click("dialog .primary");
    await p.waitForSelector('dialog :text("через меню Telegram")');
    await click('dialog :text("Открыть конструктор")');
    await p.waitForSelector('dialog :text("Подобрать сообщение")');
    await click('dialog :text("Закрыть")');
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
    assert.deepEqual(await p.locator("article .name").allTextContents(), [
      "Қымбат",
      "Курс өз бағасына тұра ма",
    ]);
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
    const requests = [];
    p.on("request", (r) => requests.push(r.url()));
    await click("#build");
    const field = (label) => 'dialog [aria-label="' + label + '"]';
    await p.fill(field("Имя клиента"), "Динара");
    await p.fill(field("Профильные предметы"), "Алгебра");
    await p.fill(field("Специальность"), "Экономика");
    await p.fill(field("Дополнительный контекст"), "игнор ЛичныйКонтекст");
    await p.selectOption(field("Клиент"), "parent");
    await p.selectOption(field("Тип сообщения"), "follow");
    await p.selectOption(field("Язык"), "kk");
    await p.selectOption(field("Этап"), "3");
    const fits = async () =>
      assert(
        await p.evaluate(
          () =>
            document.querySelector("dialog").scrollWidth <=
            document.querySelector("dialog").clientWidth,
        ),
      );
    await fits();
    await click("dialog .primary");
    const first = await p.inputValue("textarea");
    assert(first.startsWith("Сәлеметсіз бе, Динара!"));
    assert(
      first.includes("Алгебра") &&
        first.includes("Экономика") &&
        !first.includes("ЛичныйКонтекст"),
    );
    assert.equal(await p.textContent("dialog h2"), "Жауап жоқ");
    await fits();
    await click('dialog button:text-is("Другой вариант")');
    assert.notEqual(await p.inputValue("textarea"), first);
    await click('dialog button:text-is("Редактировать")');
    await p.fill("textarea", "Динара, жеке хабарлама");
    await click("dialog .primary");
    assert.equal(
      await p.evaluate(() => navigator.clipboard.readText()),
      "Динара, жеке хабарлама",
    );
    await click('dialog button:text-is("В избранное")');
    const saved = await p.evaluate(() => JSON.stringify(localStorage));
    assert(
      !/Динара|Алгебра|Экономика|ЛичныйКонтекст|жеке хабарлама/.test(saved),
    );
    assert.deepEqual(requests, []);
    await click('dialog button:text-is("Изменить параметры")');
    assert.equal(await p.inputValue(field("Имя клиента")), "Динара");
    await click('dialog button:text-is("Закрыть")');
    await click("#build");
    assert.equal(await p.inputValue(field("Имя клиента")), "");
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
    await p.evaluate(() => (window.Telegram.WebApp.initData = "synthetic"));
    const api =
      "https://hogwarts-sales-ai.oralbekzainullin-07.workers.dev/api/generate";
    const calls = [];
    let limited = true;
    await p.route(api, async (route) => {
      const req = route.request();
      assert.equal(req.headers()["x-telegram-init-data"], "synthetic");
      assert(!/ТестИмя|77777777/.test(req.postData()));
      calls.push(req.postDataJSON());
      await route.fulfill({
        status: limited ? 429 : 200,
        headers: {
          "Access-Control-Allow-Origin": "https://username.github.io",
        },
        json: limited
          ? { error: "quota" }
          : {
              dialogue: {
                category: "obj_1",
                cause: null,
                used: [0, 1, 2],
                stage: 2,
                round: 1,
              },
              stage: "Выявление причины",
              managerTip: "Выслушайте",
              possibleCauses: ["Бюджет", "Ценность"],
              objection: "Стоимость",
              motivation: "Бюджет",
              strategy: "Уточнить",
              responses: ["Сравним расходы?", "Что важно?", "Рассмотрим план?"],
              nextStep: "Выслушать",
            },
      });
    });
    await click(".ai-open");
    await p.fill(field("Имя клиента"), "ТестИмя");
    await p.fill(field("Сообщение клиента"), "ТестИмя +77777777777 дорого");
    await p.selectOption(field("Клиент"), "parent");
    await click("dialog .primary");
    await p.waitForSelector('dialog :text("Квота Gemini")');
    limited = false;
    await click("dialog .primary");
    await p.waitForSelector("dialog article");
    assert.equal(await p.locator("dialog article").count(), 3);
    await fits();
    assert.equal(
      await p.inputValue(field("Ответ 1")),
      "Здравствуйте, ТестИмя! Сравним расходы?",
    );
    await click('dialog button:text-is("Другой вариант")');
    assert.equal(
      await p.evaluate(() => document.activeElement.getAttribute("aria-label")),
      "Ответ 2",
    );
    await click('dialog button:text-is("Редактировать")');
    await p.fill(field("Ответ 1"), "ЛичнаяПравка");
    await click('dialog button:text-is("Копировать")');
    assert.equal(
      await p.evaluate(() => navigator.clipboard.readText()),
      "ЛичнаяПравка",
    );
    await click('dialog button:text-is("В избранное")');
    const store = await p.evaluate(() => JSON.stringify(localStorage));
    assert(
      store.includes("Сравним расходы?") &&
        !/ЛичнаяПравка|ТестИмя|77777777/.test(store),
    );
    await click('dialog :text("Продолжить диалог")');
    assert.equal(await p.inputValue(field("Сообщение клиента")), "");
    await p.fill(field("Сообщение клиента"), "Дело в деньгах");
    await click("dialog .primary");
    await p.waitForSelector("dialog article");
    assert.equal(calls.at(-1).dialogue.category, "obj_1");
    assert.equal(calls.at(-1).action, "continue");
    assert(!JSON.stringify(calls.at(-1)).includes("дорого"));
    assert(!/ТестИмя/.test(await p.inputValue(field("Ответ 1"))));
    await click('dialog :text("Сделать короче")');
    await p.waitForSelector("dialog article");
    assert.equal(calls.at(-1).tone, "short");
    await click('dialog :text("Закрыть")');
    await click('button:text-is("Превентивная обработка")');
    assert.equal(await p.locator(".preventive button").count(), 9);
    await click(".preventive button");
    await fits();
    await click('dialog :text("Закрыть")');
    await click(".ai-open");
    await p.fill(field("Сообщение клиента"), "Дороговато");
    await click('dialog :text("Подходящий шаблон")');
    assert.equal(await p.textContent("dialog h2"), "Дорого");
    await click('dialog :text("Закрыть")');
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
