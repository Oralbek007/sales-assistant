import { library, fill } from "./scripts.js";
import { match } from "./search.js";
import { read, save } from "./storage.js";
import * as telegram from "./telegram.js";
const notice = document.querySelector("output");
const $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = $("dialog");
const state = {
  fav: [],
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
const all = () => [...state.custom, ...items];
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
function favorite(s) {
  let b = btn(
    "",
    () => {
      state.fav = state.fav.includes(s.id)
        ? state.fav.filter((x) => x !== s.id)
        : [s.id, ...state.fav];
      save(state);
      update();
      render();
    },
    "star",
  );
  function update() {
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
    btn(fill(s.message, company), open, "preview"),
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
function detail(s, list, fields = {}) {
  state.recent = [s.id, ...state.recent.filter((id) => id !== s.id)].slice(
    0,
    8,
  );
  save(state);
  let variant = list.filter((x) => x.category === s.category);
  if (variant.length < 2)
    variant = list.filter(
      (x) => x.type === s.type && x.language === s.language,
    );
  let raw = fill(s.message, { ...company, ...fields });
  let prefix = [
    fields.name && !s.message.includes("{{name}}")
      ? (s.language === "ru" ? "Здравствуйте, " : "Сәлеметсіз бе, ") +
        fields.name +
        "!"
      : "",
    fields.subject && !s.message.includes("{{subject}}")
      ? (s.language === "ru" ? "По предметам" : "Пәндер") +
        " — " +
        fields.subject +
        "."
      : "",
  ].filter(Boolean);
  let original = fill([...prefix, raw].join(" "), {}),
    area = input("Текст ответа", original, "textarea");
  let actions = box(btn("Сбросить", () => (area.value = original)));
  if (variant.length > 1)
    actions.append(
      btn("Другой ответ", () =>
        detail(
          variant[(variant.indexOf(s) + 1) % variant.length],
          list,
          fields,
        ),
      ),
    );
  show(
    title(s),
    box(el("small", meta(s)), favorite(s)),
    area,
    btn("Копировать", () => copy(area), "primary"),
    actions,
  );
  if (s.reasons) {
    let d = el("details");
    d.append(
      el("summary", "Подсказка менеджеру"),
      el("p", "Возможные причины — " + s.reasons),
      el("p", s.question),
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
function builder() {
  let name = input("Имя клиента"),
    subject = input("Профильные предметы"),
    f = { language: state.lang, type: "obj" },
    status = el("p"),
    slot = el("div");
  let fields = controls(f, (k) => {
    if (k === "stage" && f.stage) f.type = "follow";
    if (k === "type" && f.type === "obj") f.stage = "";
    if (["stage", "type"].includes(k)) {
      f.category = "";
      fields.querySelector("select").value = f.type;
      fields.querySelector("select:last-child").value = f.stage || "";
      categories();
    }
    count();
  });
  let results = () => {
    let matches = all().filter((s) => match(s, "", f));
    if (!matches.length && ["student", "parent"].includes(f.audience))
      return all().filter((s) => match(s, "", { ...f, audience: "all" }));
    return matches;
  };
  function count() {
    status.textContent = results().length
      ? "Подходит вариантов — " +
        results().length +
        (f.audience && results()[0].audience !== f.audience
          ? " (универсальные)"
          : "")
      : "Нет совпадений. Снимите часть фильтров.";
  }
  function categories() {
    slot.replaceChildren(
      select(
        "category",
        f.category,
        (v) => {
          f.category = v;
          count();
        },
        Object.fromEntries(
          all()
            .filter((s) => !f.type || s.type === f.type)
            .map((s) => [s.category, s.title.ru]),
        ),
      ),
    );
  }
  categories();
  count();
  show(
    "Конструктор",
    name,
    subject,
    fields,
    slot,
    status,
    btn(
      "Составить сообщение",
      () => {
        let a = results();
        if (a.length)
          detail(a[0], a, {
            name: name.value.trim(),
            subject: subject.value.trim(),
          });
      },
      "primary",
    ),
  );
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
    root.append(hero, quick, el("h2", "Частые возражения"), popular);
    let pool = items.filter(
      (s) =>
        s.type === "follow" &&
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
