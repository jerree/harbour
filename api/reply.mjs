import { handleReply, TOTAL_BUDGET_MS } from "../server/index.mjs";

function sendError(res, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(payload),
    ...extraHeaders,
  });
  res.end(payload);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    sendError(res, 405, { error: "Method not allowed." }, { Allow: "POST" });
    return;
  }

  let rawBody;
  if (req.body !== undefined) {
    rawBody =
      typeof req.body === "string" || Buffer.isBuffer(req.body)
        ? req.body.toString()
        : req.body;
  }

  try {
    await handleReply(req, res, {
      env: process.env,
      fetchFn: globalThis.fetch,
      log: (line) => console.log(line),
      totalBudgetMs: TOTAL_BUDGET_MS,
      rawBody,
    });
  } catch {
    if (!res.headersSent) sendError(res, 500, { error: "Internal error." });
    else res.end();
  }
}
