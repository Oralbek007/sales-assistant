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
