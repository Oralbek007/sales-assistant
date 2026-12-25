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
