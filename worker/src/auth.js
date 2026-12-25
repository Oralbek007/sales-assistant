const encode = (value) => new TextEncoder().encode(value);
async function key(raw, usage) {
  return crypto.subtle.importKey(
    "raw",
    raw,
    { name: "HMAC", hash: "SHA-256" },
    false,
    [usage],
  );
}

export async function authenticate(
  raw,
  env,
  now = Math.floor(Date.now() / 1000),
) {
  if (!env.BOT_TOKEN || !raw || raw.length > 8192) return null;
  const data = new URLSearchParams(raw);
  const hash = data.get("hash");
  if (!/^[a-f0-9]{64}$/.test(hash) || new Set(data.keys()).size !== data.size)
    return null;
  data.delete("hash");
  data.sort();
  const signed = [...data].map(([k, v]) => k + "=" + v).join("\n");
  const secret = await crypto.subtle.sign(
    "HMAC",
    await key(encode("WebAppData"), "sign"),
    encode(env.BOT_TOKEN),
  );
  const signature = Uint8Array.from(hash.match(/../g), (byte) =>
    parseInt(byte, 16),
  );
  if (
    !(await crypto.subtle.verify(
      "HMAC",
      await key(secret, "verify"),
      signature,
      encode(signed),
    ))
  )
    return null;
  const age = now - Number(data.get("auth_date"));
  if (!Number.isInteger(age) || age < -30 || age > 3600) return null;
  let user;
  try {
    user = JSON.parse(data.get("user"));
  } catch {
    return null;
  }
  if (!Number.isSafeInteger(user?.id) || user.id <= 0) return null;
  const id = String(user.id);
  return (env.ALLOWED_USER_IDS || "")
    .split(",")
    .map((x) => x.trim())
    .includes(id)
    ? id
    : null;
}
