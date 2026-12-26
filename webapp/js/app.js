import { classify, followCategory } from "./dialogue.js";
import { aiAssistant } from "./ai.js";
import { library, fill, candidates, personalize } from "./scripts.js";
import { match } from "./search.js";
import { read, save } from "./storage.js";
import * as telegram from "./telegram.js";
const notice = document.querySelector("output");
const $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = $("dialog");
const state = {
  fav: [],
  generated: [],
  recent: [],
  custom: [],
  theme: "auto",
  lang: "",
  ...read(),
};
const pages = ["Главная", "Возражения", "Касания", "Избранное", "Настройки"];
const titles = {
  type: "Тип сообщения",
  language: "Язык",
  audience: "Клиент",
  tone: "Стиль",
  stage: "Этап",
  category: "Ситуация",
};
const opts = {
  type: { obj: "Возражение", follow: "Касание" },
  language: { ru: "Русский", kk: "Қазақша" },
  audience: { all: "Универсальный", student: "Ученик", parent: "Родитель" },
  tone: {
    friendly: "Дружелюбный",
    expert: "Экспертный",
    business: "Деловой",
    short: "Короткий",
    reasoned: "Аргументированный",
  },
  stage: {
    1: "Первое касание",
    2: "Второе касание",
    3: "Третье касание",
    4: "Финальное касание",
  },
};
let page = 0,
  items = [],
  company,
  q = "",
  filters = {},
  timer;
const all = () => [...state.custom, ...state.generated, ...items];
const byId = (id) => all().find((s) => s.id === id);
function el(tag, text = "", cls = "") {
  let e = document.createElement(tag);
  e.textContent = text;
  e.className = cls;
  return e;
}
function box(...children) {
  let e = el("div", "", "row");
  e.append(...children);
  return e;
}
function btn(label, fn, cls = "") {
  let b = el("button", label, cls);
  b.onclick = fn;
  return b;
}
function input(label, value = "", tag = "input") {
  let e = el(tag);
  e.placeholder = label;
  e.setAttribute("aria-label", label);
  e.value = value;
  return e;
}
function select(key, value, fn, choices = opts[key], optional = true) {
  let s = el("select");
  s.setAttribute("aria-label", titles[key] || key);
  if (optional) s.add(new Option(titles[key] || key, ""));
  for (let [v, name] of Object.entries(choices)) s.add(new Option(name, v));
  s.value = value ?? "";
  if (s.selectedIndex < 0) s.selectedIndex = 0;
  s.onchange = () => fn(s.value);
  return s;
}
function toast(t) {
  let e = notice;
  (modal.open ? modal : document.body).append(e);
  e.textContent = t;
  clearTimeout(timer);
  timer = setTimeout(() => (e.textContent = ""), 2200);
}
function close() {
  document.body.append(notice);
  modal.close();
  modal.replaceChildren();
  telegram.back(page !== 0);
}
function show(title, ...children) {
  modal.replaceChildren(
    box(el("h2", title), btn("Закрыть", close)),
    ...children,
  );
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  telegram.back(true);
}
modal.oncancel = (e) => {
  e.preventDefault();
  close();
};
function favorite(s, labelled = false) {
  let b = btn(
    "",
    () => {
      state.fav = state.fav.includes(s.id)
        ? state.fav.filter((x) => x !== s.id)
        : [s.id, ...state.fav];
      if (
        s.id.startsWith("ai_") &&
        state.fav.includes(s.id) &&
        !state.generated.some((x) => x.id === s.id)
      )
        state.generated.unshift(s);
      state.generated = state.generated.filter((x) => state.fav.includes(x.id));
      save(state);
      update();
      render();
    },
    labelled ? "" : "star",
  );
  function update() {
    if (labelled) {
      b.textContent = state.fav.includes(s.id)
        ? "Убрать из избранного"
        : "В избранное";
      return;
    }
    b.textContent = state.fav.includes(s.id) ? "★" : "☆";
    b.setAttribute(
      "aria-label",
      state.fav.includes(s.id) ? "Убрать из избранного" : "В избранное",
    );
  }
  update();
  return b;
}
const title = (s) => s.title[s.language];
const meta = (s) =>
  [s.type, s.audience, s.tone, s.language, s.stage]
    .map(
      (v, i) => opts[["type", "audience", "tone", "language", "stage"][i]][v],
    )
    .filter(Boolean)
    .join(" · ");
function card(s, list) {
  let a = el("article"),
    open = () => detail(s, list);
  a.append(
    box(btn(title(s), open, "name"), favorite(s)),
    el("small", meta(s)),
    btn(fill(s.message, { ...company, name: "" }), open, "preview"),
    btn("Открыть ответ →", open, "link"),
  );
  return a;
}
async function copy(area) {
  area.value = fill(area.value, {});
  if (!area.value) return toast("Введите сообщение");
  try {
    await navigator.clipboard.writeText(area.value);
  } catch {
    area.focus();
    area.select();
    try {
      if (!document.execCommand("copy")) throw Error();
    } catch {
      return toast("Скопируйте выделенный текст вручную");
    }
  }
  toast("Сообщение скопировано");
  telegram.haptic();
}
function remember(s) {
  state.recent = [s.id, ...state.recent.filter((id) => id !== s.id)].slice(
    0,
    8,
  );
  save(state);
}
function detail(s, list) {
  remember(s);
  let variant = list.filter((x) => x.category === s.category);
  if (variant.length < 2 && !s.closed && !s.requiresConsent)
    variant = list.filter(
      (x) => x.type === s.type && x.language === s.language,
    );
  let original = fill(s.message, { ...company, name: "" }),
    area = input("Текст ответа", original, "textarea");
  let actions = box(btn("Сбросить", () => (area.value = original)));
  if (variant.length > 1)
    actions.append(
      btn("Другой ответ", () =>
        detail(variant[(variant.indexOf(s) + 1) % variant.length], list),
      ),
    );
  show(
    title(s),
    box(el("small", meta(s)), favorite(s)),
    area,
    btn("Копировать", () => copy(area), "primary"),
    actions,
  );
  if (s.requiresConsent)
    modal.prepend(
      el("small", "Только после нового обращения или явного согласия клиента."),
    );
  if (s.closed)
    modal.prepend(
      el(
        "small",
        "Не возобновляйте контакт. Если клиент просил не писать, ничего не отправляйте.",
      ),
    );
  if (s.reasons) {
    let d = el("details");
    d.append(
      el("summary", "Подсказка менеджеру"),
      el("p", "Возможные причины — " + s.reasons),
      el("p", s.technique || s.strategy),
      el("p", s.strategy),
      ...(s.questions || []).map((q) => el("p", q)),
      el("p", "Избегайте — " + s.avoid.join(", ")),
      el("p", "Заранее — " + s.preventive),
      el("p", "Следующий шаг — " + s.next),
    );
    modal.append(d);
  }
  if (state.custom.includes(s))
    modal.append(btn("Изменить шаблон", () => custom(s)));
  render();
}
function controls(f, update, keys = Object.keys(opts)) {
  let wrap = el("div", "", "grid");
  for (let k of keys)
    wrap.append(
      select(k, f[k], (v) => {
        f[k] = v;
        update(k);
      }),
    );
  return wrap;
}
function bookmark(params, message) {
  const existing = state.generated.find(
    (x) => x.message === message && x.language === params.language,
  );
  const id = existing?.id || "ai_" + crypto.randomUUID();
  const entry = existing || {
    ...params,
    id,
    message,
    keywords: [],
    category: id,
    title: { ru: "Ответ AI", kk: "AI жауабы" },
  };
  return favorite(entry, true);
}
function preventive() {
  const topics = {
    1: "Стоимость курса",
    11: "Срок начала подготовки",
    20: "Сравнение школ",
    14: "Самостоятельная подготовка",
    15: "Онлайн или офлайн",
    7: "Обсуждение с родителями",
    40: "Учебная нагрузка",
    51: "Доверие к компании",
    9: "Выбор предметов",
  };
  const list = el("div", "", "preventive");
  for (const [id, label] of Object.entries(topics)) {
    const g = items.find((s) => s.category === "obj_" + id);
    list.append(
      btn(label, () => {
        const area = input("Текст ответа", g.preventive, "textarea");
        show(
          label,
          area,
          btn("Копировать", () => copy(area), "primary"),
          btn("Все темы", preventive),
        );
      }),
    );
  }
  show(
    "Превентивная обработка",
    el("small", "Выберите одну тему, которая уже важна клиенту."),
    list,
  );
}
function staticReply(params, text, prior) {
  const groups = [
    ...new Map(
      items.filter((s) => s.type === "obj").map((s) => [s.category, s]),
    ).values(),
  ];
  const ids = classify(text, groups);
  const closed = groups.find((s) => s.closed && ids.includes(s.category));
  const category =
    closed?.category ||
    (params.type === "follow"
      ? followCategory(text, ids)
      : ids[0] || prior?.category);
  if (!category) return builder();
  const list = items
    .filter(
      (s) =>
        s.category === category &&
        [params.audience, "all"].includes(s.audience),
    )
    .sort(
      (a, b) => Number(b.tone === params.tone) - Number(a.tone === params.tone),
    );
  const selected = list.filter((s) => s.language === params.language);
  if (selected.length) return detail(selected[0], selected);
  if (list.length) return detail(list[0], list);
  builder();
}
function builder() {
  const f = {
    type: "obj",
    language: state.lang || "ru",
    audience: "student",
    tone: "",
    stage: "",
    category: "",
  };
  function temporary(label, tag = "input") {
    const e = input(label, "", tag);
    e.autocomplete = "off";
    e.spellcheck = false;
    return e;
  }
  const name = temporary("Имя клиента"),
    subject = temporary("Профильные предметы"),
    specialty = temporary("Специальность"),
    context = temporary("Дополнительный контекст", "textarea");
  context.className = "context";
  const status = el("small"),
    grid = el("div", "", "grid"),
    slot = el("div");
  status.setAttribute("aria-live", "polite");
  const find = () =>
    candidates(items.concat(state.custom, state.generated), f, context.value);
  const submit = btn("Подобрать сообщение", () => result(find(), 0), "primary");
  function update() {
    const list = find();
    submit.disabled = !list.length;
    status.textContent = list.length
      ? list[0].title.ru +
        " · " +
        list.length +
        " " +
        (list[0].audience === "all"
          ? "(универсальный шаблон)"
          : "(для клиента)")
      : "Нет совпадений. Выберите ситуацию вручную или измените стиль и этап.";
  }
  function categories() {
    const choices = Object.fromEntries(
      all()
        .filter(
          (s) => s.type === f.type && (!f.stage || String(s.stage) === f.stage),
        )
        .map((s) => [s.category, s.title.ru]),
    );
    if (!choices[f.category]) f.category = "";
    const category = select(
      "category",
      f.category,
      (v) => {
        f.category = v;
        update();
      },
      choices,
    );
    category.options[0].text = "Автоподбор по контексту";
    slot.replaceChildren(labelled("category", category));
  }
  function labelled(key, control) {
    const label = el("label");
    label.append(el("small", titles[key]), control);
    return label;
  }
  for (const key of ["audience", "language", "type", "tone", "stage"]) {
    const choices =
      key === "audience"
        ? { student: "Ученик", parent: "Родитель" }
        : opts[key];
    const control = select(
      key,
      f[key],
      (v) => {
        f[key] = v;
        if (key === "type") {
          f.stage = "";
          f.category = "";
          grid.querySelector('[aria-label="Этап"]').value = "";
        }
        if (key === "stage" || key === "type") {
          categories();
          stageVisibility();
        }
        update();
      },
      choices,
      ["tone", "stage"].includes(key),
    );
    if (key === "tone") control.options[0].text = "Любой стиль";
    if (key === "stage") control.options[0].text = "Любой этап";
    grid.append(labelled(key, control));
  }
  function stageVisibility() {
    grid.lastElementChild.hidden = f.type !== "follow";
  }
  function form() {
    stageVisibility();
    categories();
    update();
    show(
      "Конструктор",
      name,
      grid,
      slot,
      subject,
      specialty,
      context,
      el(
        "small",
        "Имя, предметы, специальность и контекст можно пропустить. Контекст учитывается по ключевым словам, например «цена» или «игнор». Приоритет у выбранной ситуации.",
      ),
      status,
      submit,
    );
  }
  function result(list, i) {
    const s = list[i];
    if (!s) return;
    const original = personalize(
      s,
      {
        ...f,
        name: name.value,
        subject: subject.value,
        specialty: specialty.value,
      },
      company,
      i,
    );
    const area = temporary("Текст ответа", "textarea");
    area.value = original;
    area.readOnly = true;
    const edit = btn("Редактировать", () => {
      area.readOnly = false;
      area.focus();
      area.setSelectionRange(area.value.length, area.value.length);
    });
    const actions = el("div", "", "grid");
    const next = btn("Другой вариант", () =>
      result(list, (i + 1) % list.length),
    );
    next.disabled = list.length < 2;
    actions.append(
      next,
      edit,
      favorite(s, true),
      btn("Сбросить", () => {
        area.value = original;
        area.readOnly = true;
      }),
    );
    remember(s);
    show(
      title(s),
      el("small", meta(s) + " · " + (i + 1) + " из " + list.length),
      ...(s.requiresConsent || s.closed
        ? [el("small", "Без согласия клиента не отправляйте сообщение.")]
        : []),
      area,
      btn("Копировать", () => copy(area), "primary"),
      actions,
      el("small", "В избранном и истории остаётся только исходный шаблон."),
      btn("Изменить параметры", form),
    );
    render();
  }
  context.oninput = update;
  form();
}
function custom(s) {
  let name = input("Название", s?.title.ru),
    msg = input("Текст без персональных данных", s?.message, "textarea");
  let f = {
    type: "obj",
    language: state.lang || "ru",
    audience: "all",
    tone: "friendly",
    stage: "1",
    ...s,
  };
  let grid = el("div", "", "grid");
  for (let k in opts)
    grid.append(select(k, f[k], (v) => (f[k] = v), opts[k], false));
  function remove() {
    for (let k of ["fav", "recent"])
      state[k] = state[k].filter((id) => id !== s.id);
    state.custom = state.custom.filter((x) => x !== s);
    finish();
  }
  function finish() {
    save(state);
    close();
    go(4);
  }
  show(
    "Свой скрипт",
    name,
    msg,
    grid,
    el(
      "small",
      "Этап применяется только к касаниям. Не сохраняйте данные клиентов.",
    ),
    btn(
      "Сохранить",
      () => {
        let t = name.value.trim();
        if (!t || !msg.value.trim()) return toast("Заполните название и текст");
        let id = s?.id || "local_" + Date.now();
        let entry = {
          ...f,
          id,
          title: { ru: t, kk: t },
          category: id,
          keywords: [],
          message: msg.value.trim(),
          stage: f.type === "follow" ? f.stage : undefined,
        };
        if (s) Object.assign(s, entry);
        else state.custom.unshift(entry);
        finish();
      },
      "primary",
    ),
  );
  if (s)
    modal.append(
      btn("Удалить", () => {
        if (confirm("Удалить скрипт?")) remove();
      }),
    );
}
const icons = [
  "M3 10L12 3L21 10V21H15V14H9V21H3Z",
  "M3 4H21V17H10L4 21V17H3ZM8 9H16M8 13H13",
  "M3 11L21 3L15 21L11 14ZM11 14L21 3",
  "M12 3L15 9L22 10L17 15L18 22L12 19L6 22L7 15L2 10L9 9Z",
  "M3 7H7M11 7H21M3 17H13M17 17H21M7 5H11V9H7ZM13 15H17V19H13Z",
];
function icon(i) {
  let ns = "http://www.w3.org/2000/svg",
    svg = document.createElementNS(ns, "svg"),
    path = document.createElementNS(ns, "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  path.setAttribute("d", icons[i]);
  svg.append(path);
  return svg;
}
function go(i, extra = {}) {
  page = i;
  q = "";
  filters = {
    language: state.lang,
    type: ["", "obj", "follow"][i] || "",
    ...extra,
  };
  $("nav").replaceChildren(
    ...pages.map((p, j) => {
      let b = btn(p, () => go(j), i === j ? "active" : "");
      b.prepend(icon(j));
      return b;
    }),
  );
  main.replaceChildren();
  if (i !== 4) {
    let search = input("Поиск по ситуации или тексту");
    search.type = "search";
    search.oninput = () => {
      q = search.value;
      render();
    };
    main.append(search);
  }
  main.append(el("section"));
  render();
  window.scrollTo(0, 0);
  telegram.back(i !== 0);
}
function render() {
  let root = $("section");
  root.replaceChildren();
  if (page === 4) {
    root.append(
      el("h2", "Настройки"),
      el("p", "Тема"),
      select(
        "Тема",
        state.theme,
        (v) => {
          state.theme = v;
          save(state);
          telegram.theme(v);
        },
        { auto: "Как в системе", light: "Светлая", dark: "Тёмная" },
        false,
      ),
      el("p", "Язык скриптов по умолчанию"),
      select(
        "Язык скриптов",
        state.lang,
        (v) => {
          state.lang = v;
          save(state);
        },
        { "": "Оба языка", ...opts.language },
        false,
      ),
      el(
        "p",
        "Избранное, свои шаблоны и история хранятся только в этом браузере или Telegram WebView и не синхронизируются между устройствами.",
      ),
      btn("Очистить историю", () => {
        state.recent = [];
        save(state);
        toast("История очищена");
      }),
      el("h2", "Мои скрипты"),
      btn("＋ Создать скрипт", () => custom(), "primary"),
      ...state.custom.map((s) => card(s, state.custom)),
    );
    return;
  }
  if (
    !page &&
    !q &&
    !filters.tone &&
    !filters.audience &&
    !filters.stage &&
    !filters.type
  ) {
    let hero = el("div", "", "hero");
    hero.append(
      el("small", "✦   ПОДГОТОВКА К ЕНТ"),
      el("h1", "Что ответить клиенту?"),
    );
    let quick = box();
    for (let i of [1, 2, 3]) {
      let b = btn(pages[i], () => go(i));
      b.prepend(icon(i));
      quick.append(b);
    }
    let popular = el("article", "", "popular");
    for (let category of ["obj_1", "obj_9", "obj_6", "obj_7", "follow_1"]) {
      let a = items.filter(
        (s) =>
          s.category === category && (!state.lang || s.language === state.lang),
      );
      if (a.length) popular.append(btn(title(a[0]), () => detail(a[0], a)));
    }
    const ai = btn(
      "✦ AI-помощник",
      () =>
        aiAssistant({
          el,
          input,
          select,
          btn,
          show,
          modal,
          opts,
          language: state.lang,
          copy,
          builder,
          bookmark,
          staticReply,
        }),
      "primary ai-open",
    );
    root.append(
      hero,
      quick,
      ai,
      btn("Превентивная обработка", preventive, "history"),
      el("h2", "Частые возражения"),
      popular,
    );
    let pool = items.filter(
      (s) =>
        s.type === "follow" &&
        !s.requiresConsent &&
        s.stage !== 4 &&
        (!state.lang || s.language === state.lang),
    );
    if (pool.length)
      root.append(
        el("h2", "Идея для касания"),
        card(pool[Math.floor(Math.random() * pool.length)], pool),
      );
    root.append(el("h2", "Недавно открытые"));
    for (let id of state.recent) {
      let s = byId(id);
      if (s)
        root.append(
          btn(
            title(s),
            () =>
              detail(
                s,
                all().filter((x) => x.category === s.category),
              ),
            "history",
          ),
        );
    }
    if (!state.recent.length)
      root.append(el("p", "Здесь появятся просмотренные ответы."));
    return;
  }
  let list = all().filter(
    (s) => (page !== 3 || state.fav.includes(s.id)) && match(s, q, filters),
  );
  root.append(
    box(
      el(
        "h2",
        (pages[page] && page ? pages[page] : "Поиск") + " · " + list.length,
      ),
      btn("Сбросить", () => {
        filters = { type: ["", "obj", "follow"][page] || "" };
        q = "";
        $("input").value = "";
        render();
      }),
    ),
    controls(
      filters,
      (k) => {
        render();
      },
      page === 1
        ? ["language", "tone", "audience"]
        : page === 2
          ? ["language", "tone", "audience", "stage"]
          : undefined,
    ),
  );
  if (filters.category)
    root.append(
      btn("Все ситуации", () => {
        delete filters.category;
        render();
      }),
    );
  if (!list.length)
    root.append(
      el(
        "p",
        page === 3 && !state.fav.length
          ? "Нажмите ☆ на карточке, чтобы сохранить ответ."
          : "Совпадений нет. Попробуйте изменить запрос или фильтры.",
      ),
    );
  for (let s of list) root.append(card(s, list));
}
$("#build").disabled = true;
try {
  let data = await library();
  items = data.items;
  company = data.company;
  telegram.init(
    () => telegram.theme(state.theme),
    () => (modal.open ? close() : go(0)),
  );
  telegram.theme(state.theme);
  go(0);
  $("#build").disabled = false;
  $("#build").onclick = builder;
} catch (error) {
  console.error(error);
  main.replaceChildren(
    el("p", "Не удалось загрузить библиотеку. Проверьте подключение."),
    btn("Повторить", () => location.reload()),
  );
}
