export function match(s, q = "", filters = {}) {
  let index = [...Object.values(s.title), s.category, ...s.keywords, s.message]
    .join(" ")
    .toLowerCase();
  return (
    q
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .every((w) => index.includes(w)) &&
    Object.entries(filters).every(([k, v]) => !v || String(s[k]) === v)
  );
}
