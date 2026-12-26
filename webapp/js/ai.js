const endpoint =
  "https://hogwarts-sales-ai.oralbekzainullin-07.workers.dev/api/generate";
const errors = {
  unauthorized:
    "Откройте приложение заново через меню Telegram. Если доступ закрыт, обратитесь к администратору.",
  quota: "Квота Gemini исчерпана. Попробуйте позже.",
  rate_limit: "Достигнут лимит запросов. Попробуйте позже.",
  configuration: "Проверьте настройки Gemini у администратора.",
  invalid_input: "Проверьте сообщение и длину полей.",
  invalid_response: "Не удалось проверить ответ Gemini.",
  network: "Нет связи с AI-помощником. Попробуйте позже.",
};

function redact(value, name) {
  let text = value
    .trim()
    .replace(/https?:\/\/\S+|\S*@\S+|\+?\d[\d ().-]{4,}\d/gi, " ");
  for (const part of name.split(/\s+/).filter(Boolean)) {
    text = text.replaceAll(
      new RegExp(part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu"),
      " ",
    );
  }
  return text.trim();
}

export function aiAssistant({
  el,
  input,
  select,
  btn,
  show,
  modal,
  opts,
  language,
  copy,
  builder,
  bookmark,
  staticReply,
}) {
  const params = {
    audience: "student",
    type: "obj",
    language: language || "ru",
    tone: "friendly",
  };
  const field = (label, limit, tag = "textarea") => {
    const e = input(label, "", tag);
    e.autocomplete = "off";
    e.spellcheck = false;
    e.maxLength = limit;
    return e;
  };
  const name = field("Имя клиента", 60, "input"),
    message = field("Сообщение клиента", 1500),
    context = field("Дополнительный контекст", 800);
  context.className = "context";
  const grid = el("div", "", "grid");
  for (const key of Object.keys(params)) {
    const choices =
      key === "audience"
        ? { student: "Ученик", parent: "Родитель" }
        : opts[key];
    grid.append(
      select(key, params[key], (v) => (params[key] = v), choices, false),
    );
  }
  const status = el("small");
  status.setAttribute("role", "status");
  const submit = btn("Сгенерировать", generate, "primary");
  let dialogue = null,
    action,
    continuing = false;
  const shown = new Set();
  const fallback = () =>
    btn("Подходящий шаблон", () =>
      staticReply(params, message.value + " " + context.value, dialogue),
    );
  const revisions = el("div", "", "grid");
  function revise(kind, tone, language) {
    action = kind;
    if (tone) params.tone = tone;
    if (language) params.language = language;
    Object.keys(params).forEach(
      (key, i) => (grid.children[i].value = params[key]),
    );
    form();
    generate();
  }
  function form() {
    status.textContent = "";
    show(
      "AI-помощник",
      name,
      grid,
      message,
      context,
      el(
        "small",
        "Не вводите контакты и личные сведения. Worker выделит темы для Gemini. Имя добавится на устройстве.",
      ),
      status,
      submit,
      fallback(),
      btn("Открыть конструктор", builder),
    );
  }
  async function generate() {
    const auth = window.Telegram?.WebApp?.initData;
    if (!auth) {
      status.textContent = errors.unauthorized;
      return;
    }
    const client = name.value.trim();
    const data = {
      ...params,
      ...(dialogue ? { dialogue, action } : {}),
      message: redact(message.value, client),
      context: redact(context.value, client),
    };
    if (!data.message) {
      status.textContent = "Введите сообщение клиента без личных данных.";
      return;
    }
    const controller = new AbortController();
    const cancel = () => controller.abort();
    const timer = setTimeout(cancel, 28000);
    modal.addEventListener("close", cancel, { once: true });
    const controls = [name, message, context, ...grid.children, submit];
    controls.forEach((c) => (c.disabled = true));
    status.textContent = "Готовим три ответа…";
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          "X-Telegram-Init-Data": auth,
        },
        body: JSON.stringify(data),
        signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok) {
        status.textContent = errors[result.error] || errors.network;
        return;
      }
      if (
        !Array.isArray(result.responses) ||
        result.responses.length !== 3 ||
        ![
          result.objection,
          result.motivation,
          result.strategy,
          result.nextStep,
          ...result.responses,
        ].every((v) => typeof v === "string" && v.trim())
      ) {
        status.textContent = errors.invalid_response;
        return;
      }
      if (!controller.signal.aborted && modal.open && submit.isConnected)
        display(result, client);
    } catch {
      status.textContent = errors.network;
    } finally {
      clearTimeout(timer);
      modal.removeEventListener("close", cancel);
      controls.forEach((c) => (c.disabled = false));
    }
  }
  function display(result, client) {
    const keys = result.responses.map((r) =>
      r.toLowerCase().replace(/[^\p{L}]/gu, ""),
    );
    if (action === "regenerate" && keys.some((k) => shown.has(k))) {
      dialogue = result.dialogue || dialogue;
      status.textContent =
        "Часть ответов уже была показана. Попробуйте другие варианты или выберите шаблон.";
      return;
    }
    keys.forEach((k) => shown.add(k));
    dialogue = result.dialogue || null;
    const closed = dialogue?.stage === 7;
    const summary = el("div", "", "ai-summary");
    for (const [label, value] of [
      ["Возражение", result.objection],
      ["Этап обработки", result.stage],
      ["Подтверждённая причина", result.confirmedCause],
      ["Техника", result.recommendedTechnique],
      ["Стратегия", result.strategy],
      ["Следующий шаг", result.nextStep],
    ]) {
      if (value) summary.append(el("small", label), el("div", value));
    }
    const analysis = el("details");
    analysis.append(el("summary", "Разбор и подсказки менеджеру"));
    for (const [label, value] of [
      ["Мотивация", result.motivation],
      ["Возможные скрытые причины", result.possibleCauses],
      ["Уточняющие вопросы", result.clarifyingQuestions],
      ["Совет менеджеру", result.managerTip],
      ["Чего не следует говорить", result.avoid],
    ]) {
      if (!value?.length) continue;
      analysis.append(
        el("small", label),
        ...(Array.isArray(value) ? value : [value]).map((v) => el("div", v)),
      );
    }
    const greeting = {
      kk: { parent: "Сәлеметсіз бе", student: "Сәлем" },
      ru: { parent: "Здравствуйте", student: "Привет" },
    }[params.language][params.audience];
    const cards = result.responses.map((raw, i) => {
      const card = el("article");
      const area = field("Ответ " + (i + 1), 1800);
      area.readOnly = true;
      area.value =
        continuing || closed
          ? raw
          : greeting + (client ? ", " + client : "") + "! " + raw;
      const actions = el("div", "", "grid");
      actions.append(
        btn("Копировать", () => copy(area), "primary"),
        btn("Редактировать", () => {
          area.readOnly = false;
          area.focus();
        }),
        bookmark({ ...params }, raw),
        btn("Другой вариант", () => focus((i + 1) % 3)),
      );
      card.append(el("h3", "Вариант " + (i + 1)), area, actions);
      return card;
    });
    function focus(i) {
      cards[i].scrollIntoView({ block: "start" });
      cards[i].querySelector("textarea").focus({ preventScroll: true });
    }
    revisions.replaceChildren(
      btn("Другие варианты", () => revise("regenerate")),
      btn("Сделать короче", () => revise("revise", "short")),
      btn("Больше аргументов", () => revise("revise", "reasoned")),
      btn(params.language === "ru" ? "Қазақша" : "Русский", () =>
        revise("revise", null, params.language === "ru" ? "kk" : "ru"),
      ),
      select("tone", params.tone, (v) => revise("revise", v), opts.tone, false),
      btn("Продолжить диалог", () => {
        continuing = true;
        action = "continue";
        message.value = "";
        context.value = "";
        form();
        message.focus();
      }),
    );
    show(
      "AI-помощник",
      summary,
      analysis,
      ...(closed
        ? [el("p", "При запрете на контакт ничего не отправляйте.")]
        : [revisions]),
      el(
        "small",
        "Проверьте текст перед отправкой. В избранное попадёт исходный ответ без имени и правок.",
      ),
      ...cards,
      btn("Изменить запрос", () => {
        dialogue = null;
        shown.clear();
        continuing = false;
        action = undefined;
        form();
      }),
      fallback(),
      btn("Открыть конструктор", builder),
    );
  }
  form();
}
