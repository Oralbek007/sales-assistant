import { validState } from "./prompts.js";
import company from "../../webapp/data/company.json" with { type: "json" };
const options = {
  audience: ["student", "parent"],
  type: ["obj", "follow"],
  language: ["ru", "kk"],
  tone: ["friendly", "expert", "business", "short", "reasoned"],
};
export async function readInput(request) {
  if (
    request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    Number(request.headers.get("content-length")) > 12000 ||
    !request.body
  )
    return null;
  const reader = request.body.getReader(),
    decoder = new TextDecoder();
  let size = 0,
    text = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 12000) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  const input = JSON.parse(text + decoder.decode());
  if (
    !input ||
    Object.keys(input).some(
      (k) =>
        !Object.hasOwn(options, k) &&
        !["message", "context", "dialogue", "action"].includes(k),
    )
  )
    return null;
  for (const [key, allowed] of Object.entries(options))
    if (!allowed.includes(input[key])) return null;
  if (
    typeof input.message !== "string" ||
    !input.message.trim() ||
    input.message.length > 1500 ||
    (input.context !== undefined &&
      (typeof input.context !== "string" || input.context.length > 800))
  )
    return null;
  if (input.dialogue !== undefined && !validState(input.dialogue)) return null;
  if (
    input.action !== undefined &&
    !["continue", "regenerate", "revise"].includes(input.action)
  )
    return null;
  return input;
}

export function parseResult(payload) {
  const candidate = payload?.candidates?.[0];
  if (candidate?.finishReason !== "STOP") throw Error();
  const text = candidate.content.parts
    .filter((p) => !p.thought)
    .map((p) => p.text)
    .join("");
  const data = JSON.parse(text);
  const { objection, motivation, strategy, responses, nextStep } = data;
  const extra = {};
  for (const key of ["possibleCauses", "clarifyingQuestions", "avoid"]) {
    if (data[key] === undefined) continue;
    if (
      !Array.isArray(data[key]) ||
      data[key].length > 5 ||
      !data[key].every((v) => typeof v === "string")
    )
      throw Error();
    extra[key] = data[key];
  }
  if (data.managerTip !== undefined) {
    if (typeof data.managerTip !== "string") throw Error();
    extra.managerTip = data.managerTip;
  }
  if (!Array.isArray(responses) || responses.length !== 3) throw Error();
  const values = [
    objection,
    motivation,
    strategy,
    nextStep,
    ...responses,
    ...Object.values(extra).flat(),
  ];
  if (
    values.some(
      (v) =>
        typeof v !== "string" ||
        !v.trim() ||
        v.length > 900 ||
        /https?:|@|скидк[ауи].{0,16}(?:дадим|есть|доступна|будет)|(?:дадим|сделаем|оформим|предоставим|получите|дарим).{0,22}(?:скид|рассроч)|акция действует|точно поступ|обязательно поступ|все поступают|лучший курс|мест осталось|кредит|кепілдік|жеңілдік берем|грантқа міндетті|\{\{|\d|₸|%|гарантиру|гарантия|кепілдік берем|мы предлагаем|у нас есть|бізде бар|наши ученики|мы (?:даём|даем|предоставляем|обеспечиваем)|курс (?:включает|стоит|длится)|скидка действует|бесплатн(?:ый|ая) (?:урок|консультация)|біз ұсынамыз|курс бағасы —|жеңілдік бар/iu.test(
          verifiedText(v),
        ),
    )
  )
    throw Error();
  if (responses.some((r) => r.length > 460 || /согласны\s*\?/i.test(r)))
    throw Error();
  if (
    responses.some((r, i) =>
      responses.slice(0, i).some((other) => similarResponse(r, other)),
    )
  )
    throw Error();
  return { objection, motivation, strategy, responses, nextStep, ...extra };
}

export const responseSchema = {
  type: "object",
  required: ["objection", "motivation", "strategy", "responses", "nextStep"],
  properties: {
    objection: { type: "string" },
    motivation: { type: "string" },
    strategy: { type: "string" },
    nextStep: { type: "string" },
    responses: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: { type: "string" },
    },
  },
};

function similarResponse(a, b) {
  const tokens = (x) =>
    new Set(
      x
        .toLowerCase()
        .replace(/^(понимаю вас|конечно|да|хорошо|согласен)[,!. ]+/i, "")
        .match(/\p{L}+/gu) || [],
    );
  const left = tokens(a),
    right = tokens(b);
  return (
    [...left].filter((t) => right.has(t)).length >=
    0.8 * Math.max(left.size, right.size)
  );
}
// Only permit exact approved duration phrases; never whitelist arbitrary numbers.
function verifiedText(value) {
  for (const duration of [company.duration, company.lessonDuration]) {
    if (
      typeof duration === "string" &&
      /^\d{1,3} (минут|минуты|месяца|месяцев|апта|ай)$/u.test(duration)
    )
      value = value.replaceAll(duration, "срок");
  }
  return value;
}
for (const key of [
  "possibleCauses",
  "clarifyingQuestions",
  "avoid",
  "managerTip",
]) {
  responseSchema.required.push(key);
  responseSchema.properties[key] =
    key === "managerTip"
      ? { type: "string" }
      : { type: "array", items: { type: "string" }, maxItems: 4 };
}
