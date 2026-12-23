import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  validateCsvFile,
  parseCsvText,
  extractFeedbackRecords,
} from "../lib/csv/parser.js";
import {
  splitTextIntoChunks,
  createFixedBatches,
  runWithConcurrency,
} from "../lib/csv/batcher.js";
import { deduplicateFeedbackRecords } from "../lib/csv/dedupe.js";
import { analyzeFeedbackWithModel } from "../lib/ai/index.js";
import { clearZiaCache } from "../lib/ai/ziaService.js";
import {
  buildZiaInsightsSummary,
  computeSentimentMetrics,
} from "../lib/ai/types.js";
import {
  getCatalystApiDomain,
  getZohoAccountsBaseUrl,
  getZohoAccessToken,
  getServerAuthConfigStatus,
  invalidateZohoAccessToken,
} from "../lib/ai/zohoAuth.js";

test("CSV validation rejects invalid extensions, oversized files, and empty files", () => {
  assert.equal(validateCsvFile(null).valid, false);
  assert.equal(
    validateCsvFile({ name: "data.json", type: "application/json", size: 100 })
      .valid,
    false
  );
  assert.equal(
    validateCsvFile({ name: "empty.csv", type: "text/csv", size: 0 }).valid,
    false
  );
  assert.equal(
    validateCsvFile({
      name: "huge.csv",
      type: "text/csv",
      size: 11 * 1024 * 1024,
    }).valid,
    false
  );
  assert.equal(
    validateCsvFile({ name: "feedback.csv", type: "text/csv", size: 512 }).valid,
    true
  );
  assert.equal(
    validateCsvFile({ name: "export.csv", type: "", size: 256 }).valid,
    true
  );
  assert.equal(
    validateCsvFile({
      name: "legacy.csv",
      type: "application/vnd.ms-excel",
      size: 256,
    }).valid,
    true
  );
});

test("CSV parser handles quoted multiline fields, all-blank feedback, and header fallback", () => {
  const multilineCsv = [
    "id,notes_col",
    '1,"Line one, with comma\nLine two, still same row"',
    '2,""',
  ].join("\n");

  const parsed = parseCsvText(multilineCsv);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.suggestedMapping.feedbackColumn, "notes_col");

  const unknownHeaders = parseCsvText("col_a,col_b\nhello,world");
  assert.equal(unknownHeaders.ok, true);
  assert.equal(unknownHeaders.suggestedMapping.feedbackColumn, "col_a");

  const allBlank = parseCsvText('id,customer_feedback\n1,"   "\n2,""');
  assert.equal(allBlank.ok, true);
  const extractedBlank = extractFeedbackRecords(allBlank.rows, {
    feedbackColumn: "customer_feedback",
  });
  assert.equal(extractedBlank.ok, false);
  assert.match(extractedBlank.error, /No non-empty feedback entries/);
});

test("CSV parser handles empty rows, malformed quotes, blank feedback, and customer_feedback priority", () => {
  const validCsv = [
    "feedback_id,product,rating,created_at,customer_feedback",
    '1,App,5,2026-12-01,"Great experience"',
    ",,,,",
    '2,Billing,1,2026-12-02,"Slow support"',
    '3,Billing,2,2026-12-03,""',
  ].join("\n");

  const parsed = parseCsvText(validCsv);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.rows.length, 3);
  assert.equal(parsed.emptyRowsSkipped, 1);
  assert.equal(parsed.suggestedMapping.feedbackColumn, "customer_feedback");

  const extracted = extractFeedbackRecords(parsed.rows, {
    feedbackColumn: parsed.suggestedMapping.feedbackColumn,
  });
  assert.equal(extracted.ok, true);
  assert.equal(extracted.records.length, 2);
  assert.equal(extracted.skippedEmptyFeedback, 1);
  assert.equal(extracted.records[0].text, "Great experience");

  const noCol = extractFeedbackRecords(parsed.rows, {});
  assert.equal(noCol.ok, false);

  const malformed = parseCsvText('col1,col2\n"unclosed quote,val2');
  assert.equal(malformed.ok, false);
  assert.match(malformed.error, /Malformed CSV/i);

  const headerOnly = parseCsvText("col1,col2\n");
  assert.equal(headerOnly.ok, false);
});

test("Batcher splits long text, preserves order under concurrency, and never silently truncates", async () => {
  const longText = "Sentence one is helpful. ".repeat(100); // ~2500 chars
  const chunks = splitTextIntoChunks(longText, 1500);
  assert.ok(chunks.length >= 2);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 1500);
  }
  assert.equal(chunks.join(" ").length >= longText.trim().length - 5, true);

  const fixed = createFixedBatches([1, 2, 3, 4, 5], 2);
  assert.deepEqual(fixed, [[1, 2], [3, 4], [5]]);

  const ordered = await runWithConcurrency([10, 20, 30, 40], 2, async (n) => {
    await new Promise((r) => setTimeout(r, n === 10 ? 15 : 1));
    return n * 2;
  });
  assert.deepEqual(ordered, [20, 40, 60, 80]);
});

test("Zia Text Analytics handles chunking, retries, 401 recovery, ORG_ID header, and human-readable summaries", async () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  delete process.env.ZOHO_ACCESS_TOKEN;
  process.env.ZOHO_CLIENT_ID = "mock-client-id";
  process.env.ZOHO_CLIENT_SECRET = "mock-client-secret";
  process.env.ZOHO_REFRESH_TOKEN = "mock-refresh-token";
  process.env.PROJECT_ID = "123456789";
  process.env.ORG_ID = "987654321";
  process.env.API_DOMAIN = "api.catalyst.zoho.in";
  delete process.env.ZOHO_DC;
  invalidateZohoAccessToken();
  clearZiaCache();

  // Verify API_DOMAIN protocol normalization & DC inference
  assert.equal(getCatalystApiDomain(), "https://api.catalyst.zoho.in");
  assert.equal(getZohoAccountsBaseUrl(), "https://accounts.zoho.in");

  const sampleRecords = [
    {
      id: "fb-1",
      rowNumber: 1,
      text: "Love the fast onboarding! Would love Slack alerts next.",
      product: "Sync",
      rating: "5",
      date: "2026-12-01",
    },
    {
      id: "fb-2",
      rowNumber: 2,
      text: "Export crashes every time. ".repeat(70), // > 1500 chars -> 2 chunks
      product: "Mobile",
      rating: "1",
      date: "2026-12-02",
    },
  ];

  try {
    let oauthCalls = 0;
    let ziaCalls = 0;
    global.fetch = async (url, options) => {
      if (String(url).includes("/oauth/v2/token")) {
        oauthCalls += 1;
        return new Response(
          JSON.stringify({
            access_token: `mock-access-token-${oauthCalls}`,
            expires_in: 3600,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      assert.equal(options?.headers?.["CATALYST-ORG"], "987654321");
      ziaCalls += 1;

      // Simulate one transient 401 on the very first Zia call to verify token invalidation & retry
      if (ziaCalls === 1) {
        return new Response(JSON.stringify({ message: "Expired token" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }

      const body = JSON.parse(options.body);
      const doc = body.document[0];
      const isPositive = doc.includes("onboarding");

      return new Response(
        JSON.stringify({
          status: "success",
          data: [
            {
              sentiment_prediction: [
                {
                  document_sentiment: isPositive ? "Positive" : "Negative",
                  overall_score: isPositive ? 0.94 : 0.88,
                  sentence_analytics: [],
                },
              ],
              keyword_extractor: {
                keywords: [isPositive ? "onboarding" : "crashes"],
                keyphrases: [],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const ziaResult = await analyzeFeedbackWithModel("zia", sampleRecords);
    assert.equal(oauthCalls, 2); // initial + refresh after 401
    assert.equal(ziaResult.model.id, "zia");
    assert.equal(ziaResult.metrics.totalAnalyzed, 2);
    assert.equal(ziaResult.metrics.positivePercentage, 50);
    assert.equal(ziaResult.metrics.negativePercentage, 50);
    assert.equal(ziaResult.metrics.averageConfidence, 0.91);
    assert.ok(ziaResult.warnings.some((w) => w.includes("1,500-char")));
    assert.ok(
      ziaResult.insights.customerSuggestions.some((s) =>
        s.includes("Slack alerts")
      )
    );
    assert.match(ziaResult.insights.summary, /Across 2 customer feedback/);

    // Single-text Quick Analysis human-readable summary
    const singleInsights = buildZiaInsightsSummary([ziaResult.records[0]]);
    assert.match(singleInsights.summary, /clearly positive tone/i);
    assert.match(singleInsights.summary, /onboarding/);

    // Repeat identical call should hit Zia chunk cache (0 new Zia HTTP calls)
    const ziaCallsBeforeCache = ziaCalls;
    const cachedResult = await analyzeFeedbackWithModel("zia", sampleRecords);
    assert.equal(ziaCalls, ziaCallsBeforeCache);
    assert.equal(cachedResult.metrics.totalAnalyzed, 2);

    // Concurrent getZohoAccessToken calls share one OAuth refresh (single-flight lock)
    invalidateZohoAccessToken();
    const oauthBefore = oauthCalls;
    const tokens = await Promise.all([
      getZohoAccessToken(),
      getZohoAccessToken(),
      getZohoAccessToken(),
      getZohoAccessToken(),
    ]);
    assert.equal(oauthCalls, oauthBefore + 1);
    assert.equal(new Set(tokens).size, 1);

    // 429 retry + sentence_analytics confidence_scores & keyphrases fallback
    clearZiaCache();
    let retryAttempt = 0;
    global.fetch = async () => {
      retryAttempt += 1;
      if (retryAttempt === 1) {
        return new Response(JSON.stringify({ message: "Rate limit" }), {
          status: 429,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          sentiment_prediction: [
            {
              sentence_analytics: [
                {
                  sentence: "Great search speed.",
                  sentiment: "Positive",
                  confidence_scores: { positive: 0.92, neutral: 0.06, negative: 0.02 },
                },
              ],
            },
          ],
          keyword_extractor: {
            keywords: [],
            keyphrases: ["search speed"],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };
    process.env.ZOHO_ACCESS_TOKEN = "mock-token-for-retry";
    const retryRes = await analyzeFeedbackWithModel("zia", [
      { id: "fb-r1", rowNumber: 1, text: "Great search speed." },
    ]);
    assert.equal(retryAttempt, 2);
    assert.equal(retryRes.records[0].sentiment, "Positive");
    assert.equal(retryRes.records[0].confidence, 0.92);
    assert.deepEqual(retryRes.records[0].themes, ["search speed"]);

    // Persistent 401 PERMISSION_NEEDED surfaces actionable hint
    clearZiaCache();
    global.fetch = async () =>
      new Response(
        JSON.stringify({
          status: "failure",
          data: {
            message: "You do not have access to this operation.",
            error_code: "PERMISSION_NEEDED",
          },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    await assert.rejects(
      () =>
        analyzeFeedbackWithModel("zia", [
          { id: "fb-perm", rowNumber: 1, text: "Permission check" },
        ]),
      /Check PROJECT_ID, set ORG_ID/
    );

    await assert.rejects(
      () => analyzeFeedbackWithModel("unknown_model", sampleRecords),
      /Unsupported AI model/
    );

    const healthStatus = getServerAuthConfigStatus();
    const serializedHealth = JSON.stringify(healthStatus);
    assert.equal(serializedHealth.includes("mock-client-secret"), false);
    assert.equal(serializedHealth.includes("mock-refresh-token"), false);
    assert.equal(healthStatus.ziaConfigured, true);

    // Missing PROJECT_ID throws config error
    delete process.env.PROJECT_ID;
    await assert.rejects(
      () =>
        analyzeFeedbackWithModel("zia", [
          { id: "fb-nopid", rowNumber: 1, text: "No project id" },
        ]),
      /PROJECT_ID is not configured/
    );
  } finally {
    global.fetch = originalFetch;
    process.env = originalEnv;
    invalidateZohoAccessToken();
    clearZiaCache();
  }
});

test("Exact-text deduplication collapses duplicates and expands all rows in original order", () => {
  const input = [
    { id: "fb-1", rowNumber: 1, text: "Great service!" },
    { id: "fb-2", rowNumber: 2, text: "  great   service! " },
    { id: "fb-3", rowNumber: 3, text: "App crashes often" },
    { id: "fb-4", rowNumber: 4, text: "GREAT SERVICE!" },
  ];

  const dedupe = deduplicateFeedbackRecords(input);
  assert.equal(dedupe.totalUnique, 2);
  assert.equal(dedupe.duplicatesSaved, 2);

  const expanded = dedupe.expand([
    {
      id: "fb-1",
      rowNumber: 1,
      text: "Great service!",
      sentiment: "Positive",
      confidence: 0.95,
      themes: ["service"],
    },
    {
      id: "fb-3",
      rowNumber: 3,
      text: "App crashes often",
      sentiment: "Negative",
      confidence: 0.9,
      themes: ["crashes"],
    },
  ]);

  assert.equal(expanded.length, 4);
  assert.deepEqual(
    expanded.map((r) => [r.rowNumber, r.sentiment]),
    [
      [1, "Positive"],
      [2, "Positive"],
      [3, "Negative"],
      [4, "Positive"],
    ]
  );

  const metrics = computeSentimentMetrics(expanded);
  assert.equal(metrics.positivePercentage, 75);
  assert.equal(metrics.negativePercentage, 25);
});

test("Security check: frontend files never reference server-only Zoho credentials or NEXT_PUBLIC_ secrets", () => {
  const clientDirs = [
    path.resolve("app/page.js"),
    path.resolve("app/report/page.js"),
    path.resolve("components"),
  ];

  const files = [];
  for (const target of clientDirs) {
    if (fs.statSync(target).isDirectory()) {
      for (const entry of fs.readdirSync(target)) {
        files.push(path.join(target, entry));
      }
    } else {
      files.push(target);
    }
  }

  for (const filePath of files) {
    const content = fs.readFileSync(filePath, "utf8");
    assert.equal(
      /ZOHO_CLIENT_SECRET|ZOHO_REFRESH_TOKEN|ZOHO_ACCESS_TOKEN|NEXT_PUBLIC_ZOHO/i.test(
        content
      ),
      false,
      `Secret env var reference found in client file: ${filePath}`
    );
  }
});
