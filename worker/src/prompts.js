import company from "../../webapp/data/company.json" with { type: "json" };
import objections from "../../webapp/data/objections.json" with { type: "json" };
import followups from "../../webapp/data/followups.json" with { type: "json" };

// Only catalog labels and fixed signals may cross the model boundary.
const cues = [
  [/дорог|стоимост|цен[ауые]|қымбат|баға/i, "стоимость", "obj_1", "follow_3"],
  [/нет денег|денег нет|ақша жоқ/i, "нет бюджета", "obj_2", "follow_3"],
  [/дешев|арзан/i, "нашли дешевле", "obj_3", "follow_6"],
  [/скид|жеңілдік/i, "запрос скидки", "obj_4", "follow_3"],
  [/рассроч|бөліп төл/i, "рассрочка", "obj_5", "follow_3"],
  [/подума|ойлан/i, "хочет подумать", "obj_6", "follow_0"],
  [/родител|ата-ан/i, "обсудить с семьёй", "obj_7", "follow_5"],
  [/профиль|бейін/i, "профильные предметы", "obj_9", "follow_4"],
  [/позже|потом|кейін/i, "отложенный старт", "obj_11", "follow_8"],
  [/времен|уақыт|расписан|кесте/i, "расписание", "obj_17", "follow_8"],
  [/сравн|салыст/i, "сравнение курсов", "obj_20", "follow_6"],
  [/грант/i, "переживания о гранте", "obj_24", "follow_0"],
  [/игнор|молчит|не отвеч|жауап жоқ/i, "нет ответа", null, "follow_1"],
  [/прочита|оқылды/i, "прочитано", null, "follow_2"],
  [/зарплат|жалақы/i, "ожидает зарплату", null, "follow_7"],
  [/консультац|кеңес/i, "после консультации", null, "follow_0"],
  [/математик/i, "математика"],
  [/биологи/i, "биология"],
  [/хими/i, "химия"],
  [/физик/i, "физика"],
  [
    /не пишите|не звоните|отпис|жазбаңыз|хабарласпа/i,
    "отказ от общения",
    null,
    "follow_13",
  ],
];
function signals(text = "") {
  const matches = cues.filter(([regex]) => regex.test(text));
  const lower = text.toLowerCase();
  const exact = objections.find((g) =>
    Object.values(g.title).some((t) => lower.includes(t.toLowerCase())),
  );
  if (exact) matches.unshift([null, exact.title.ru, exact.category]);
  return matches;
}
export function prompt(input) {
  const { type, audience, language, tone } = input;
  const main = signals(input.message),
    context = signals(input.context);
  const all = main.concat(context);
  const stop = all.some((c) => c[3] === "follow_13");
  const group = objections.find(
    (g) => g.category === all.find((c) => c[2])?.[2],
  );
  const category = stop
    ? "follow_13"
    : all.find((c) => c[3])?.[3] || "follow_0";
  const compatible = (s) =>
    s.language === language && [audience, "all"].includes(s.audience);
  const examples = (
    type === "obj" && !stop
      ? group?.responses || []
      : followups.filter((s) => s.category === category)
  )
    .filter(compatible)
    .sort((a, b) => Number(b.tone === tone) - Number(a.tone === tone))
    .slice(0, 3)
    .map((s) => s.message);
  const facts = Object.fromEntries(
    Object.entries(company).filter(([k, v]) => k !== "contacts" && v != null),
  );
  return {
    type,
    audience,
    language,
    tone,
    facts,
    examples,
    stop,
    situation: main.map((c) => c[1]),
    context: context.map((c) => c[1]),
    question: stop ? undefined : group?.question,
  };
}
export const system = `Ты консультант по подготовке к ЕНТ в Казахстане. Верни только JSON с полями objection, motivation, strategy, responses (три разные строки), nextStep.
Весь текст пиши на языке language (ru или kk). Определи возражение по situation и context, если данных мало, укажи неопределённость. Мотивация — гипотеза. Применяй SPIN: выясни ситуацию, трудность, влияние и ценность решения. В каждой короткой реплике максимум один вопрос. Учитывай type, tone и audience. К родителям обращайся уважительно, к ученику дружелюбно. Без приветствия, имён, контактов, чисел и шаблонных переменных. Не дави. При stop предложи только варианты вежливого завершения и рекомендуй больше не писать. Примеры иллюстрируют стиль. Только facts подтверждают сведения о компании. Не утверждай цены, скидки, условия оплаты, содержание курсов, гарантии, статистику или результаты. Неизвестное предложи уточнить. Не придумывай ситуацию по примерам, если нет сигналов.`;
