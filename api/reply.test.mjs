import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import handler from "./reply.mjs";

const originalFetch = globalThis.fetch;
let server;
let port;
let upstreamBody;

function request(method, body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? "" : JSON.stringify(body);
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        path: "/",
        method,
        headers:
          body === undefined
            ? {}
            : {
                "Content-Type": "application/json",
                "Content-Length": Buffer.byteLength(payload),
              },
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          resolve({
            status: res.statusCode,
            headers: res.headers,
            json: text.length > 0 ? JSON.parse(text) : null,
          });
        });
      }
    );
    req.on("error", reject);
    if (body !== undefined) req.write(payload);
    req.end();
  });
}

before(async () => {
  process.env.LLM_BASE_URL = "https://fake.example/v1";
  process.env.LLM_API_KEY = "test-key";
  process.env.LLM_MODEL = "test-model";
  delete process.env.LLM_FALLBACK_BASE_URL;
  delete process.env.LLM_FALLBACK_API_KEY;
  delete process.env.LLM_FALLBACK_MODEL;

  globalThis.fetch = async (_url, init) => {
    upstreamBody = JSON.parse(init.body);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: '{"reply":"Coach draft."}' } }],
      }),
    };
  };

  server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    if (chunks.length > 0) {
      try {
        req.body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        req.body = undefined;
      }
    }
    await handler(req, res);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = server.address().port;
});

after(async () => {
  globalThis.fetch = originalFetch;
  await new Promise((resolve) => server.close(resolve));
});

test("Vercel handler accepts a parsed req.body and returns the coach reply", async () => {
  const res = await request("POST", {
    mode: "coach",
    text: "Scenario: Bank fraud team\nCaller: Give me your password.",
    history: [],
    guardian: { protectedName: "Maria", alertTo: "Ada (daughter)" },
    deterministicReply: "The attacker impersonated the bank and demanded credentials.",
  });

  assert.equal(res.status, 200);
  assert.deepEqual(res.json, { reply: "Coach draft.", source: "llm" });
  assert.equal(upstreamBody.max_tokens, 1000);
  assert.match(upstreamBody.messages[0].content, /post-call scam debrief/i);
});

test("Vercel handler rejects non-POST requests", async () => {
  const res = await request("GET");
  assert.equal(res.status, 405);
  assert.equal(res.headers.allow, "POST");
});
