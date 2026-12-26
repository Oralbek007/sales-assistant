import company from "../../webapp/data/company.json" with { type: "json" };
import objections from "../../webapp/data/objections.json" with { type: "json" };
import followups from "../../webapp/data/followups.json" with { type: "json" };
import { classify, followCategory } from "../../webapp/js/dialogue.js";

const group = (id) => objections.find((g) => g.category === id);
const stages = [
  "Присоединение",
  "Уточнение",
  "Выявление причины",
  "Изоляция",
  "Допустим",
  "Аргументация",
  "Следующий шаг",
  "Завершение",
];
const angles = [
  "Варианты вариантов",
  "СПИН · ситуация",
  "Изоляция",
  "Допустим",
  "Характеристика → выгода → вопрос",
  "Метод Бенджамина Франклина",
  "Сравнение альтернатив",
  "Превентивная обработка",
  "Работа с негативным опытом",
  "Мягкое закрытие",
  "СПИН · проблема",
  "СПИН · последствия",
  "СПИН · польза",
  "Перефразирование",
  "Ответ без давления",
];
const causes = {
  budget: "Ограничен бюджет",
  value: "Непонятна ценность",
  compare: "Другой вариант дешевле",
  time: "Не хватает времени",
  interest: "Нет желания готовиться",
};
export function validState(s) {
  return (
    s &&
    typeof s === "object" &&
    Object.keys(s).every((k) =>
      ["category", "cause", "stage", "used", "round"].includes(k),
    ) &&
    (s.category === null || !!group(s.category)) &&
    (s.cause === null ||
      (Object.hasOwn(causes, s.cause) && typeof s.cause === "string")) &&
    Number.isInteger(s.stage) &&
    !!stages[s.stage] &&
    Number.isInteger(s.round) &&
    s.round >= 0 &&
    s.round <= 10000 &&
    Array.isArray(s.used) &&
    s.used.length <= 12 &&
    s.used.every((i) => Number.isInteger(i) && !!angles[i])
  );
}
const lexicon = new Set(
  "не нет только если но да и хочу сам сама сейчас потом уже нужен нужно важно ещё подходит всё устраивает мешает дело сумма цена стоимость платить оплата зарплата бюджет дорого время школа уроки занятия расписание нагрузка готовиться предметы родители мама папа формат онлайн офлайн контроль прогресс преподаватель куратор поддержка сравнить сравниваю объяснили обсуждали отправили показали понятно непонятно почему сомневаюсь дорого ли ценность результат дешевле грант экзамен ент математика биология химия физика английский выбрал выбрали готов готовы начать оформить давайте қазір кейін ақша жоқ ғана емес иә уақыт сабақ ата ана бағасы қымбат арзан дайындық ұбт керек".split(
    " ",
  ),
);
function concepts(value = "") {
  return (value.toLowerCase().match(/\p{L}+/gu) || [])
    .filter((w) => lexicon.has(w))
    .slice(0, 32);
}
export function prompt(input) {
  const { message, context = "", type, language, tone, audience } = input;
  const prior = validState(input.dialogue) ? input.dialogue : null;
  const current = classify(message, objections),
    background = classify(context, objections);
  const ids = [...new Set([...current, ...background])];
  const closed =
    ids.find((id) => group(id).closed) ||
    (group(prior?.category)?.closed ? prior.category : null);
  const category =
    closed || current[0] || prior?.category || background[0] || null;
  const g = group(category);
  const changed = category !== prior?.category;
  const explicit = {
    obj_2: "budget",
    obj_31: "value",
    obj_3: "compare",
    obj_17: "time",
    obj_41: "interest",
  }[current[0]];
  const cause = closed
    ? null
    : explicit ||
      (/только бюджет|дело в деньгах|именно бюджет|бюджет не позволяет/i.test(
        message,
      )
        ? "budget"
        : !changed
          ? prior?.cause
          : null) ||
      null;
  const ready =
    /готов[аы]? (начать|записаться)|как записаться|давайте оформим/i.test(
      message,
    ) && !/не готов/i.test(message);
  const stage = closed
    ? 7
    : ready
      ? 6
      : cause
        ? 5
        : prior && !changed && input.action === "continue"
          ? Math.min(6, prior.stage + 1)
          : prior && !changed
            ? prior.stage
            : g
              ? 2
              : ids.length
                ? 1
                : 0;
  const used = prior?.used || [];
  const preferred = closed
    ? [14, 9, 13]
    : stage === 0
      ? [13, 1, 14]
      : stage === 1
        ? [1, 13, 0]
        : stage === 6
          ? [9, 12, 14]
          : stage === 4
            ? [3, 12, 6]
            : stage === 3
              ? [2, 3, 11]
              : category === "obj_25"
                ? [8, 10, 12]
                : cause === "compare"
                  ? [6, 5, 12]
                  : cause === "budget"
                    ? [14, 9, 6]
                    : cause
                      ? [4, 12, 6]
                      : [0, 1, 2];
  const order = [...new Set([...preferred, ...angles.keys()])].filter(
    (i) => !cause || ![0, 1, 10].includes(i),
  );
  const picks =
    input.action === "revise" && prior?.used.length >= 3
      ? used.slice(-3)
      : [
          ...order.filter((i) => !used.includes(i)),
          ...order.filter((i) => used.includes(i)),
        ].slice(0, 3);
  const state = {
    category,
    cause,
    stage,
    used: [
      ...new Set([...used.filter((i) => !picks.includes(i)), ...picks]),
    ].slice(-12),
    round: ((prior?.round || 0) + 1) % 10001,
  };
  const follow = followCategory(message + " " + context, ids);
  const examples = (
    type === "obj"
      ? g?.responses || []
      : followups.filter((s) => s.category === follow && !s.requiresConsent)
  )
    .filter(
      (s) => s.language === language && [audience, "all"].includes(s.audience),
    )
    .sort((a, b) => Number(b.tone === tone) - Number(a.tone === tone))
    .slice(0, 3)
    .map((s) => s.message);
  return {
    state,
    stop: !!closed,
    type,
    language,
    tone,
    audience,
    focus:
      audience === "parent"
        ? "Потребности ребёнка, обратная связь, нагрузка и прозрачность условий"
        : "Личная цель, выбор предметов, практика и уверенность",
    situation: ids.map((id) => group(id).title.ru),
    current: concepts(message),
    context: concepts(context),
    previous: group(prior?.category)?.title.ru,
    previousStage: stages[prior?.stage],
    stage: stages[stage],
    priceTopic: ids.includes("obj_1") ? "стоимость" : undefined,
    confirmedCause: causes[cause] || null,
    possibleCauses: g?.reasons.split(" или ") || [],
    strategy: g?.strategy,
    avoid: g?.avoid || [],
    question: cause ? null : g?.question,
    goal: g?.next,
    techniques: picks.map((i) => angles[i]),
    alreadyUsed: used.filter((i) => !picks.includes(i)).map((i) => angles[i]),
    facts: Object.fromEntries(
      Object.entries(company).filter(([k, v]) => k !== "contacts" && v != null),
    ),
    examples: input.action === "regenerate" || cause ? [] : examples,
  };
}
export function finish(data, p) {
  return {
    ...data,
    possibleCauses: data.possibleCauses || p.possibleCauses,
    confirmedCause: p.confirmedCause,
    stage: p.stage,
    recommendedTechnique: p.techniques[0],
    clarifyingQuestions:
      data.clarifyingQuestions || (p.question ? [p.question] : []),
    managerTip:
      data.managerTip || p.strategy || "Уточните потребность до предложения.",
    avoid: data.avoid || p.avoid,
    dialogue: p.state,
  };
}
export function goodbye(p) {
  const kk = p.language === "kk";
  return finish(
    {
      objection: group(p.state.category).title[p.language],
      motivation: "Клиент обозначил границу общения.",
      strategy: "Уважить решение. Не инициировать контакт.",
      nextStep: "Закрыть диалог. Не отправлять касания.",
      possibleCauses: [],
      clarifyingQuestions: [],
      avoid: ["Спрашивать о причинах", "Возобновлять продажу"],
      managerTip: "При прямом запрете на сообщения ничего не отправляйте.",
      responses: kk
        ? [
            "Түсіндім. Енді мазаламаймын.",
            "Шешіміңізді құрметтеймін.",
            "Уақытыңызға рақмет. Сәттілік тілеймін!",
          ]
        : [
            "Принято. Больше не буду отвлекать.",
            "Спасибо за прямой ответ. Уважаю ваше решение.",
            "Остановимся здесь. Желаю всего доброго!",
          ],
    },
    p,
  );
}
export const system = `Ты консультант Hogwarts по ЕНТ. Ответь JSON по схеме на language (ru или kk). Учитывай смысл и отрицания в current, предыдущий этап и context. Это отфильтрованные признаки, возможны пробелы. При недостатке данных уточни, не придумывай. Разделяй новые возражения и историю. Не выдавай возможные причины за факт, перечисли две-три гипотезы. При confirmedCause не переспрашивай о ней. Если нет подтверждения, сначала выслушай клиента.
Дай ровно три самостоятельные альтернативы для ОДНОГО текущего этапа, каждая с другим смыслом, началом и аргументом по techniques. Не повторяй alreadyUsed и уже обсуждённые темы. Примеры — только ориентир. В одной реплике не более одного вопроса, без приветствия, имён, контактов и шаблонных переменных. Не спорь. Сначала присоединение, затем перефразирование, варианты причин с возможностью другой, изоляция, гипотеза «Допустим», аргумент, мягкий шаг. Не проходи все этапы сразу. СПИН: ситуация, проблема, влияние без запугивания, польза решения по очереди. Франклин: плюсы и минусы, включая отказ от покупки. Сравнивай альтернативы по одинаковым критериям. При плохом опыте выясни, что не подошло. Для follow дай полезную причину вернуться, только при согласии. Не запрашивай контакты, не предлагай кредит, не навязывай звонок. Выполняй focus, ученику говори просто, родителю уважительно. friendly — естественно, expert — объясни пользу, business — конкретно, short — одна-две короткие фразы, reasoned — аргумент и вывод. Без однообразных эмодзи и «Согласны?».
Только facts подтверждают сведения школы. Характеристика → польза для потребности → вопрос. Незнакомое условие предложи проверить менеджеру. Не обещай скидок, грантов, достижений, мест, сроков, статистики или оплаты в рассрочку. Не используй цифры. При отсутствии подтверждённых условий предложи процесс сравнения или самостоятельное действие. В avoid укажи ошибки без цитат ложных обещаний.`;
