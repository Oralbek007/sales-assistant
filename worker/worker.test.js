import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildSync } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { authenticate } from "./src/auth.js";
import worker from "./src/index.js";
import { parseResult } from "./src/validation.js";
const bindings = {
  BOT_TOKEN: "synthetic",
  ALLOWED_USER_IDS: "7, 9",
  GEMINI_API_KEY: "dummy",
  GEMINI_MODEL: "gemini-3.1-flash-lite",
};
function signed(id = 7, age = 0) {
  const user = JSON.stringify({ id, first_name: "Private" });
  const auth_date = Math.floor(Date.now() / 1000) - age;
  const secret = createHmac("sha256", "WebAppData")
    .update(bindings.BOT_TOKEN)
    .digest();
  const hash = createHmac("sha256", secret)
    .update("auth_date=" + auth_date + "\nuser=" + user)
    .digest("hex");
  return new URLSearchParams({ user, hash, auth_date }).toString();
}
const url = "https://worker.invalid/api/generate";
const body = {
  type: "obj",
  language: "ru",
  tone: "friendly",
  audience: "student",
  message: "Динара, дорого +77771234567",
  context: "private@example.com",
};
const post = (
  auth = signed(),
  origin = "https://oralbek007.github.io",
  data = body,
) => ({
  method: "POST",
  headers: {
    origin,
    "content-type": "application/json",
    "x-telegram-init-data": auth,
  },
  body: JSON.stringify(data),
});
const result = {
  objection: "Стоимость",
  motivation: "Возможно, ограничен бюджет",
  strategy: "Уточнить ожидания",
  responses: ["Что важно?", "Какой бюджет?", "Сравним?"],
  nextStep: "Выслушать",
};
const payload = (data) => ({
  candidates: [
    {
      finishReason: "STOP",
      content: { parts: [{ text: JSON.stringify(data) }] },
    },
  ],
});
test("Telegram signature, age, duplicates, allowlist", async () => {
  assert.equal(await authenticate(signed(), bindings), "7");
  for (const data of [
    signed(8),
    signed(7, 3700),
    signed(7, -60),
    signed() + "&user=x",
    signed().replace("Private", "Other"),
    "",
  ])
    assert.equal(await authenticate(data, bindings), null);
  assert.equal(
    await authenticate(signed(), { ...bindings, ALLOWED_USER_IDS: "" }),
    null,
  );
});
test("routes, origin, authentication and validation", async () => {
  const run = async (options) =>
    (await worker.fetch(new Request(url, options), bindings)).status;
  assert.equal(
    (await worker.fetch(new Request("https://worker.invalid/health"), bindings))
      .status,
    200,
  );
  assert.equal(await run(post("", "https://other.invalid")), 403);
  assert.equal(await run(post("")), 401);
  assert.equal(await run({ ...post(), method: "OPTIONS", body: null }), 204);
  assert.equal(
    await run(post(undefined, undefined, { ...body, name: "secret" })),
    400,
  );
  assert.equal(
    await run(
      post(undefined, undefined, { ...body, message: "x".repeat(1501) }),
    ),
    400,
  );
});
test("strict response shape and unsupported claims", () => {
  assert.deepEqual(parseResult(payload(result)), result);
  for (const data of [
    {},
    { ...result, responses: ["a", "a", "b"] },
    { ...result, nextStep: "Цена 5000 ₸" },
  ])
    assert.throws(() => parseResult(payload(data)));
});
test("Gemini failures are sanitized", async (t) => {
  const env = {
    ...bindings,
    LIMITS: {
      idFromName: (x) => x,
      get: () => ({ fetch: async () => new Response() }),
    },
  };
  const fake = t.mock.method(globalThis, "fetch", () => {
    throw Error("private");
  });
  for (const [status, error] of [
    [0, "network"],
    [403, "configuration"],
    [429, "quota"],
    [200, "invalid_response"],
    [500, "upstream"],
  ]) {
    if (status)
      fake.mock.mockImplementation(
        async () => new Response("private", { status }),
      );
    assert.deepEqual(
      await (await worker.fetch(new Request(url, post()), env)).json(),
      { error },
    );
  }
});
test("workerd + SQLite: concurrent requests, privacy, isolation and restart", async () => {
  const dir = await mkdtemp(join(tmpdir(), "hog-limit-"));
  const script = buildSync({
    entryPoints: ["src/index.js"],
    format: "esm",
    bundle: true,
    write: false,
  }).outputFiles[0].text;
  const calls = [];
  const create = () =>
    new Miniflare(
      convertV4MiniflareOptions({
        modules: true,
        script,
        compatibilityDate: "2026-01-01",
        bindings,
        durableObjects: { LIMITS: { className: "UserLimit", useSQLite: true } },
        resourcePersistencePath: dir,
        outboundService: async (req) => {
          calls.push(await req.text());
          return Response.json(payload(result));
        },
      }),
    );
  let app = create();
  try {
    const send = async (id) => {
      const r = await app.dispatchFetch(url, post(signed(id)));
      const t = await r.text();
      if (r.status === 503) throw Error(t + " calls=" + calls.length);
      return r.status;
    };
    const statuses = await Promise.all(
      Array.from({ length: 6 }, () => send(7)),
    );
    assert.deepEqual(statuses.sort(), [200, 200, 200, 200, 200, 429]);
    assert.equal(calls.length, 5);
    assert.match(calls[0], /стоимость/);
    assert.doesNotMatch(
      calls[0],
      /Динара|77771234567|example.com|Private|synthetic/,
    );
    await app.dispose();
    app = create();
    assert.equal(await send(7), 429);
    assert.equal(await send(9), 200);
  } finally {
    await app.dispose();
    await rm(dir, { recursive: true, force: true });
  }
});

import { prompt, validState, goodbye, finish } from "./src/prompts.js";
import { classify } from "../webapp/js/dialogue.js";
import catalog from "../webapp/data/objections.json" with { type: "json" };
const analyze = (message, other = {}) =>
  prompt({ ...body, message, context: "", ...other });
for (const [phrase, n] of [
  ["Дороговато", 1],
  ["дорго", 1],
  ["цена кусается", 1],
  ["не потянем", 2],
  ["Нет денег", 2],
  ["Я подумаю", 6],
  ["позже напишу", 6],
  ["пока не знаю", 6],
  ["Начну позже", 11],
  ["Нет времени", 17],
  ["Не хочу готовиться", 41],
  ["қымбат", 1],
  ["ақшамыз жетпейді", 2],
  ["ойланып көрейін", 6],
  ["Не звоните", 57],
  ["Хочу офлайн", 48],
  ["у других дешевле", 3],
  ["нет желания", 41],
])
  test("classification: " + phrase, () =>
    assert.equal(analyze(phrase).state.category, "obj_" + n),
  );
test("mixed signals, denial and audience", () => {
  assert.deepEqual(classify("Дорого и нет времени", catalog).sort(), [
    "obj_1",
    "obj_17",
  ]);
  assert(!classify("Цена устраивает", catalog).includes("obj_1"));
  const a = analyze("Дорого"),
    b = analyze("Дорого", { audience: "parent" });
  assert.notEqual(a.focus, b.focus);
  assert.notDeepEqual(a.examples, b.examples);
  assert.equal(a.confirmedCause, null);
  assert.notEqual(analyze("Нет денег").confirmedCause, null);
});
test("dialogue advances without sending history and rotates angles", () => {
  const a = analyze("Дорого");
  const b = analyze("Не понимаю, почему такая цена", {
    dialogue: a.state,
    action: "continue",
  });
  assert.equal(b.state.cause, "value");
  assert.equal(b.question, null);
  const c = analyze("У других дешевле", {
    dialogue: b.state,
    action: "continue",
  });
  assert.equal(c.state.cause, "compare");
  const d = analyze("Мне нужно подумать", {
    dialogue: c.state,
    action: "continue",
  });
  assert.equal(d.state.category, "obj_6");
  assert.equal(d.state.cause, null);
  const e = analyze("Дорого", { dialogue: a.state, action: "regenerate" });
  assert(!e.techniques.some((x) => a.techniques.includes(x)));
  assert.equal(validState({ ...e.state, raw: "test" }), false);
  assert.equal(validState({ ...e.state, used: ["private"] }), false);
  assert.doesNotMatch(
    JSON.stringify(
      analyze("Айжан +77001234567 дорого", {
        context: "Родители t.me/Private Тайна",
      }),
    ),
    /Айжан|77001234567|Private|Тайна/,
  );
  assert.equal(finish(result, a).responses.length, 3);
});
test("final refusal takes priority over objections and follow-ups", () => {
  for (const msg of [
    "Дорого, больше не пишите",
    "Маған жазбаңыз",
    "Мне неинтересно",
    "Не хочу продолжать разговор",
  ]) {
    const p = analyze(msg, { type: "follow" });
    assert(p.stop);
    assert.equal(p.state.stage, 7);
    assert(goodbye(p).responses.every((v) => !v.includes("?")));
  }
});
test("unverified claims and repeated alternatives rejected", () => {
  for (const bad of [
    "Предоставим скидку",
    "Вы точно поступите на грант",
    "У нас 91% поступивших",
    "Гарантируем грант",
    "Сравним!",
    "Согласен, сравним?",
  ])
    assert.throws(() =>
      parseResult(
        payload({ ...result, responses: [bad, "Какой бюджет?", "Сравним?"] }),
      ),
    );
});
