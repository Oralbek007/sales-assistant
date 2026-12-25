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
      (k) => !Object.hasOwn(options, k) && !["message", "context"].includes(k),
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
  return input;
}

export function parseResult(payload) {
  const candidate = payload?.candidates?.[0];
  if (candidate?.finishReason !== "STOP") throw Error();
  const text = candidate.content.parts
    .filter((p) => !p.thought)
    .map((p) => p.text)
    .join("");
  const { objection, motivation, strategy, responses, nextStep } =
    JSON.parse(text);
  if (!Array.isArray(responses) || responses.length !== 3) throw Error();
  const values = [objection, motivation, strategy, nextStep, ...responses];
  if (
    values.some(
      (v) =>
        typeof v !== "string" ||
        !v.trim() ||
        v.length > 900 ||
        /https?:|@|\{\{|\d|₸|%|гарантиру|гарантия|кепілдік берем|мы предлагаем|у нас есть|бізде бар|наши ученики|мы (?:даём|даем|предоставляем|обеспечиваем)|курс (?:включает|стоит|длится)|скидка действует|бесплатн(?:ый|ая) (?:урок|консультация)|біз ұсынамыз|курс бағасы —|жеңілдік бар/iu.test(
          v,
        ),
    )
  )
    throw Error();
  if (new Set(responses.map((x) => x.trim().toLowerCase())).size !== 3)
    throw Error();
  return { objection, motivation, strategy, responses, nextStep };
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
