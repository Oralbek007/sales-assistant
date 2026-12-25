let tg;

// Older or partially initialized WebViews may expose methods that throw.
function withSdk(action) {
  try {
    action();
  } catch {
    tg = undefined;
  }
}
export function theme(choice) {
  let dark =
    choice === "auto"
      ? tg?.colorScheme === "dark" ||
        (!tg && matchMedia("(prefers-color-scheme: dark)").matches)
      : choice === "dark";
  let root = document.documentElement;
  root.dataset.dark = dark;
  for (let [key, param] of Object.entries({
    bg: "secondary_bg_color",
    surface: "bg_color",
    ink: "text_color",
  }))
    root.style.setProperty(
      "--" + key,
      choice === "auto" ? tg?.themeParams?.[param] || "" : "",
    );
}
export function back(visible) {
  withSdk(() => {
    if (tg?.isVersionAtLeast?.("6.1"))
      tg.BackButton?.[visible ? "show" : "hide"]?.();
  });
}
export function haptic() {
  withSdk(() => {
    if (tg?.isVersionAtLeast?.("6.1"))
      tg.HapticFeedback?.notificationOccurred?.("success");
  });
}
export function init(refresh, exit) {
  function start() {
    let api = window.Telegram?.WebApp;
    if (!api || (api.platform === "unknown" && !api.initData)) return;
    withSdk(() => {
      tg = api;
      tg.ready?.();
      tg.expand?.();
      tg.onEvent?.("themeChanged", refresh);
      if (tg.isVersionAtLeast?.("6.1")) tg.BackButton?.onClick?.(exit);
    });
    refresh();
  }
  if (window.Telegram) start();
  else window.addEventListener("load", start);
}
