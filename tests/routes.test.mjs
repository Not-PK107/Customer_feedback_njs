import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Register an inline ESM loader so @/* imports in app/api/* resolve during node --test
const rootUrl = pathToFileURL(path.resolve(".")).href + "/";
const loaderCode = `
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "next/server") {
    return nextResolve("next/server.js", context);
  }
  if (specifier.startsWith("@/")) {
    const base = new URL(specifier.slice(2), ${JSON.stringify(rootUrl)});
    const filePath = fileURLToPath(base);
    if (fs.existsSync(filePath + ".js")) {
      return nextResolve(base.href + ".js", context);
    }
    if (fs.existsSync(path.join(filePath, "index.js"))) {
      return nextResolve(base.href + "/index.js", context);
    }
    return nextResolve(base.href, context);
  }
  return nextResolve(specifier, context);
}
`;
register(`data:text/javascript,${encodeURIComponent(loaderCode)}`);

const { GET: healthGet } = await import("../app/api/health/route.js");
const { POST: parseCsvPost } = await import("../app/api/parse-csv/route.js");
const { POST: analyzePost } = await import("../app/api/analyze/route.js");

test("GET /api/health returns boolean readiness without leaking secrets", async () => {
  const originalEnv = { ...process.env };
  process.env.ZOHO_CLIENT_ID = "cid";
  process.env.ZOHO_CLIENT_SECRET = "super-secret-value";
  process.env.ZOHO_REFRESH_TOKEN = "refresh-secret-value";
  process.env.PROJECT_ID = "123456";

  try {
    const res = await healthGet();
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.config.ziaConfigured, true);
    const raw = JSON.stringify(json);
    assert.equal(raw.includes("super-secret-value"), false);
    assert.equal(raw.includes("refresh-secret-value"), false);
  } finally {
    process.env = originalEnv;
  }
});

test("POST /api/parse-csv validates CSV payloads and returns preview + suggested mapping", async () => {
  const okReq = new Request("http://localhost/api/parse-csv", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      csvText: "id,customer_feedback\n1,Great app!\n2,Needs dark mode",
    }),
  });
  const okRes = await parseCsvPost(okReq);
  assert.equal(okRes.status, 200);
  const okJson = await okRes.json();
  assert.equal(okJson.ok, true);
  assert.equal(okJson.totalRows, 2);
  assert.equal(okJson.suggestedMapping.feedbackColumn, "customer_feedback");

  const badReq = new Request("http://localhost/api/parse-csv", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ csvText: "" }),
  });
  const badRes = await parseCsvPost(badReq);
  assert.equal(badRes.status, 400);

  // Multipart form-data upload (valid CSV & invalid extension)
  const form = new FormData();
  form.append(
    "file",
    new File(["id,customer_feedback\n1,Awesome UX"], "reviews.csv", {
      type: "text/csv",
    })
  );
  const mpRes = await parseCsvPost(
    new Request("http://localhost/api/parse-csv", {
      method: "POST",
      body: form,
    })
  );
  assert.equal(mpRes.status, 200);
  const mpJson = await mpRes.json();
  assert.equal(mpJson.totalRows, 1);

  const badForm = new FormData();
  badForm.append(
    "file",
    new File(["not csv"], "notes.json", { type: "application/json" })
  );
  const mpBadRes = await parseCsvPost(
    new Request("http://localhost/api/parse-csv", {
      method: "POST",
      body: badForm,
    })
  );
  assert.equal(mpBadRes.status, 400);
});

test("POST /api/analyze handles valid Zia requests, empty input (400), and upstream errors (502)", async () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;
  process.env.ZOHO_ACCESS_TOKEN = "mock-token";
  process.env.PROJECT_ID = "123456";

  try {
    // 1. Empty records -> 400
    const emptyReq = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modelId: "zia", records: [] }),
    });
    const emptyRes = await analyzePost(emptyReq);
    assert.equal(emptyRes.status, 400);

    // 2. Valid records -> 200
    global.fetch = async () =>
      new Response(
        JSON.stringify({
          status: "success",
          data: [
            {
              sentiment_prediction: [
                {
                  document_sentiment: "Positive",
                  overall_score: 0.96,
                  sentence_analytics: [],
                },
              ],
              keyword_extractor: { keywords: ["dashboard"], keyphrases: [] },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    const okReq = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        modelId: "zia",
        records: [{ id: "1", rowNumber: 1, text: "Love the dashboard!" }],
      }),
    });
    const okRes = await analyzePost(okReq);
    assert.equal(okRes.status, 200);
    const okJson = await okRes.json();
    assert.equal(okJson.ok, true);
    assert.equal(okJson.result.metrics.positivePercentage, 100);

    // 3. Upstream Zia failure -> 502 with error detail
    global.fetch = async () =>
      new Response(
        JSON.stringify({
          status: "failure",
          data: { message: "Mock upstream failure" },
        }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );

    const failReq = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        modelId: "zia",
        records: [{ id: "1", rowNumber: 1, text: "Test failure" }],
      }),
    });
    const failRes = await analyzePost(failReq);
    assert.equal(failRes.status, 502);
    const failJson = await failRes.json();
    assert.match(failJson.error, /Mock upstream failure/);

    // 4. Raw csvText + mapping payload -> 200
    global.fetch = async () =>
      new Response(
        JSON.stringify({
          status: "success",
          data: [
            {
              sentiment_prediction: [
                { document_sentiment: "Neutral", overall_score: 0.78 },
              ],
              keyword_extractor: { keywords: ["billing"], keyphrases: [] },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    const rawCsvReq = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        modelId: "zia",
        csvText: "customer_feedback\nBilling portal is okay.",
        mapping: { feedbackColumn: "customer_feedback" },
      }),
    });
    const rawCsvRes = await analyzePost(rawCsvReq);
    assert.equal(rawCsvRes.status, 200);
    const rawCsvJson = await rawCsvRes.json();
    assert.equal(rawCsvJson.result.metrics.neutralCount, 1);

    // 5. Whitespace-only records -> 400
    const blankReq = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        modelId: "zia",
        records: [{ id: "1", rowNumber: 1, text: "   " }],
      }),
    });
    const blankRes = await analyzePost(blankReq);
    assert.equal(blankRes.status, 400);

    // 6. Unsupported modelId -> 400
    const badModelReq = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        modelId: "other",
        records: [{ id: "1", rowNumber: 1, text: "Hello" }],
      }),
    });
    const badModelRes = await analyzePost(badModelReq);
    assert.equal(badModelRes.status, 400);

    // 7. Missing PROJECT_ID -> 400
    delete process.env.PROJECT_ID;
    const noPidReq = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        modelId: "zia",
        records: [{ id: "1", rowNumber: 1, text: "Missing project" }],
      }),
    });
    const noPidRes = await analyzePost(noPidReq);
    assert.equal(noPidRes.status, 400);
  } finally {
    global.fetch = originalFetch;
    process.env = originalEnv;
  }
});
