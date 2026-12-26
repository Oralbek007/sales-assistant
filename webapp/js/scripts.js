export async function library() {
  let [groups, follow, company] = await Promise.all(
    ["objections", "followups", "company"].map(async (name) => {
      let r = await fetch("data/" + name + ".json");
      if (!r.ok) throw Error(name);
      return r.json();
    }),
  );
  return {
    company,
    items: [
      ...groups.flatMap(({ responses, ...g }) =>
        responses.map((r) => ({ ...g, ...r, type: "obj" })),
      ),
      ...follow.map((r) => ({ ...r, type: "follow" })),
    ],
  };
}
export function fill(text, fields) {
  return text
    .replace(/{{(.*?)}}/g, (_, k) =>
      Object.hasOwn(fields, k) ? (fields[k] ?? "") : "",
    )
    .replace(/{{.*?}}/g, "")
    .replace(/ +([,.!?])/g, "$1")
    .trim();
}

// Only compare complete words/phrases from the catalog. Never echo free text.
const words = (value) =>
  value
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu)
    ?.join(" ") || "";
export function candidates(items, filters, context = "") {
  const { type, language, audience, tone, stage, category } = filters;
  const pool = items.filter(
    (s) =>
      s.type === type &&
      s.language === language &&
      (s.audience === audience || s.audience === "all") &&
      (!stage || String(s.stage) === stage) &&
      (!category || s.category === category),
  );
  const query = " " + words(context) + " ";
  const relevance = (s) =>
    Math.max(
      0,
      ...[...s.keywords, ...Object.values(s.title)]
        .map(words)
        .filter((key) => key && query.includes(" " + key + " "))
        .map((key) => key.length),
    );
  const ranked = pool
    .map((s) => ({ s, score: relevance(s) }))
    .sort((a, b) => b.score - a.score);
  if (!category && words(context) && !ranked[0]?.score) return [];
  const selected =
    category ||
    (ranked[0]?.score ? ranked[0].s.category : null) ||
    pool.find((s) => !tone || s.tone === tone)?.category;
  return ranked
    .filter(({ s }) => s.category === selected && (!tone || s.tone === tone))
    .sort(
      (a, b) =>
        Number(b.s.audience === audience) - Number(a.s.audience === audience) ||
        b.score - a.score,
    )
    .map(({ s }) => s);
}

export function personalize(s, fields, company = {}, index = 0) {
  if (s.closed) return s.message;
  const kk = s.language === "kk",
    student = fields.audience === "student";
  const clean = (v) =>
    (v || "")
      .trim()
      .replace(/{{.*?}}/g, "")
      .replace(/\s+/g, " ");
  const name = clean(fields.name),
    subject = clean(fields.subject),
    specialty = clean(fields.specialty);
  const greeting = kk
    ? student
      ? "Сәлем"
      : "Сәлеметсіз бе"
    : student
      ? "Привет"
      : "Здравствуйте";
  // Normalize an existing greeting before adding the audience-specific one.
  const template = s.message
    .replace(
      /^(?:привет|здравствуйте|добрый день|сәлеметсіз бе|сәлем|қайырлы күн)(?=[!, .]|$)(?:,?\s*{{name}})?[!,. ]*/i,
      "",
    )
    .replace(/^{{name}}[!,. ]*/, "")
    .replace(/(?:,?\s*{{name}}\s*,?\s*)/g, " ")
    .trim();
  const values = { ...company, name, subject, specialty };
  // Skip whole optional sentences, rather than leaving dangling prepositions.
  const complete = template
    .split(/(?<=[.!?])\s+/)
    .filter(
      (sentence) =>
        !/\{\{(subject|specialty)\}\}/.test(sentence) ||
        [...sentence.matchAll(/\{\{(subject|specialty)\}\}/g)].every(
          ([, key]) => values[key],
        ),
    )
    .join(" ");
  const intro = fill(greeting + (name ? ", {{name}}" : "") + "!", { name });
  const parts = [intro];
  if (
    index % 2 === 0 &&
    s.tone === "friendly" &&
    !/\p{Extended_Pictographic}/u.test(template)
  )
    parts.push(s.stage == 4 ? "🌿" : ["👋", "📚", "💬"][index % 3]);
  if (s.stage != 4) {
    if (subject && !complete.includes("{{subject}}"))
      parts.push(
        kk
          ? "Бейіндік пәндерді ескерейік (" + subject + ")."
          : "Учтём профильные предметы — " + subject + ".",
      );
    if (specialty && !complete.includes("{{specialty}}"))
      parts.push(
        kk
          ? "«" + specialty + "» бағытын қарастырайық."
          : "Рассмотрим направление «" + specialty + "».",
      );
  }
  parts.push(
    fill(
      complete ||
        (kk
          ? "ҰБТ-ға дайындық қалай жүріп жатыр?"
          : "Как идёт подготовка к ЕНТ?"),
      values,
    ).replace(/^\p{Ll}/u, (c) => c.toUpperCase()),
  );
  return parts
    .join(" ")
    .replace(/ +([,.!?])/g, "$1")
    .trim();
}
