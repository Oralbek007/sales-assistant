import assert from "node:assert/strict";
import { fill } from "../webapp/js/scripts.js";
import { match } from "../webapp/js/search.js";
assert.equal(
  fill("{{name}} {{subject}} {{price}} {{duration}} {{specialty}}", {
    name: "Алия",
    subject: "Химия",
    price: null,
  }),
  "Алия Химия",
);
assert.equal(fill("Привет {{name}}!", {}), "Привет!");
const s = {
  title: { kk: "Қымбат" },
  keywords: ["цена"],
  tone: "short",
  language: "kk",
  message: "мәтін",
};
assert(match(s, "ҚЫМБАТ цена", { language: "kk", tone: "short" }));
assert(!match(s, "мәтін", { tone: "expert" }));

import { candidates, personalize } from "../webapp/js/scripts.js";
import { readFileSync } from "node:fs";
const load = (name) =>
  JSON.parse(readFileSync("webapp/data/" + name + ".json", "utf8"));
const library = [
  ...load("objections").flatMap(({ responses, ...group }) =>
    responses.map((s) => ({ ...group, ...s, type: "obj" })),
  ),
  ...load("followups").map((s) => ({ ...s, type: "follow" })),
];
const filters = { type: "obj", language: "ru", audience: "parent" };
const options = candidates(library, filters, "Хотим рассрочку");
assert(
  options.length > 1 &&
    options.every((s) => s.category === "obj_5" && s.audience !== "student"),
);
assert.equal(
  candidates(library, { ...filters, category: "obj_7" }, "дорого")[0].category,
  "obj_7",
);
assert.deepEqual(candidates(library, filters, "незнакомое слово"), []);
for (const language of ["kk", "ru"])
  for (const audience of ["parent", "student"]) {
    const f = { type: "follow", language, audience, stage: "3" };
    const variants = candidates(library, f, "игнор");
    assert(variants.length >= 2);
    for (const s of variants) {
      assert.equal(s.language, language);
      assert.equal(s.stage, 3);
      assert.equal(s.category, "follow_1");
      const body = personalize(s, { ...f, name: "  Айжан  " });
      assert.equal(body.split("Айжан").length, 2);
      assert(
        body.startsWith(
          {
            ru: { student: "Привет", parent: "Здравствуйте" },
            kk: { student: "Сәлем", parent: "Сәлеметсіз бе" },
          }[language][audience] + ", Айжан!",
        ),
      );
    }
  }
const template = {
  language: "ru",
  message:
    "Привет, {{name}}! {{name}}, обсудим {{subject}} и направление «{{specialty}}»?",
};
assert.equal(
  personalize(template, {
    ...filters,
    name: "Ирина",
    subject: "биологию",
    specialty: "Медицина",
  }),
  "Здравствуйте, Ирина! Обсудим биологию и направление «Медицина»?",
);
assert.equal(
  personalize(
    { ...template, message: "Привет, {{name}}! Как дела?" },
    { ...filters, name: "  " },
  ),
  "Здравствуйте! Как дела?",
);

assert.equal(
  personalize(
    {
      ...template,
      message: "{{name}}! Обсудим {{subject}}? Как идёт подготовка?",
    },
    filters,
  ),
  "Здравствуйте! Как идёт подготовка?",
);
for (const g of load("objections")) {
  assert(
    g.keywords.length >= 2 &&
      g.strategy &&
      g.preventive &&
      g.avoid.length &&
      g.questions.length,
    g.category,
  );
  assert(new Set(g.responses.map((r) => r.message)).size >= 5);
  assert(
    new Set(g.responses.map((r) => r.technique).filter(Boolean)).size >= 5,
  );
  for (const kind of ["student", "parent"])
    assert(g.responses.some((r) => r.audience === kind));
}
const scenarios = Map.groupBy(load("followups"), (s) => s.category);
assert(scenarios.size >= 39);
for (const group of scenarios.values())
  assert(new Set(group.map((s) => s.message)).size >= 5);
