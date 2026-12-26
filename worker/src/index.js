import { authenticate } from "./auth.js";
import { readInput, parseResult, responseSchema } from "./validation.js";
import { prompt, system, finish, goodbye } from "./prompts.js";

const origin = "https://oralbek007.github.io";
const cors = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Telegram-Init-Data",
  Vary: "Origin",
  "Cache-Control": "no-store",
};
const reply = (data, status = 200) =>
  Response.json(data, { status, headers: cors });
const fail = (error, status) => reply({ error }, status);

// One SQLite-backed Durable Object per approved manager. No content in storage.
export class UserLimit {
  constructor(state) {
    this.storage = state.storage;
  }
  async fetch() {
    const now = Date.now();
    const allowed = await this.storage.transaction(async (tx) => {
      const times = ((await tx.get("requests")) || []).filter(
        (t) => now - t < 86400000,
      );
      if (
        times.length >= 40 ||
        times.filter((t) => now - t < 60000).length >= 5
      )
        return false;
      await tx.put("requests", [...times, now]);
      return true;
    });
    return new Response(null, { status: allowed ? 204 : 429 });
  }
}

async function generate(input, env) {
  const plan = prompt(input);
  if (plan.stop) return reply(goodbye(plan));
  const model = env.GEMINI_MODEL;
  if (
    !env.GEMINI_API_KEY ||
    !/^gemini-[\d.]+-flash(?:-lite)?(?:-preview)?$/.test(model)
  )
    return fail("configuration", 503);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 22000);
  try {
    const upstream = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" +
        model +
        ":generateContent",
      {
        method: "POST",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: JSON.stringify(plan) }] }],
          generationConfig: {
            responseMimeType: "application/json",
            responseJsonSchema: responseSchema,
            temperature: 0.65,
            maxOutputTokens: 3000,
          },
        }),
      },
    );
    if (upstream.status === 429) return fail("quota", 429);
    if ([400, 401, 403, 404].includes(upstream.status))
      return fail("configuration", 503);
    if (!upstream.ok) return fail("upstream", 502);
    try {
      return reply(finish(parseResult(await upstream.json()), plan));
    } catch {
      return fail("invalid_response", 502);
    }
  } catch {
    return fail("network", 503);
  } finally {
    clearTimeout(timer);
  }
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === "/health" && request.method === "GET")
      return reply({ ok: true });
    if (path !== "/api/generate") return fail("not_found", 404);
    if (request.headers.get("origin") !== origin)
      return new Response(null, { status: 403 });
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return fail("method", 405);
    try {
      const id = await authenticate(
        request.headers.get("x-telegram-init-data"),
        env,
      );
      if (!id) return fail("unauthorized", 401);
      const input = await readInput(request).catch(() => null);
      if (!input) return fail("invalid_input", 400);
      const limiter = env.LIMITS.get(env.LIMITS.idFromName(id));
      const limit = await limiter.fetch("https://internal/check");
      if (limit.status === 429) return fail("rate_limit", 429);
      if (!limit.ok) return fail("unavailable", 503);
      return await generate(input, env);
    } catch {
      return fail("unavailable", 503);
    }
  },
};
