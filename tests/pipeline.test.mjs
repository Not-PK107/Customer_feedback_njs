import test from "node:test";
import assert from "node:assert/strict";

import {
  validateCsvFile,
  parseCsvText,
  extractFeedbackRecords,
} from "../lib/csv/parser.js";
import {
  splitTextIntoChunks,
  createContextAwareBatches,
} from "../lib/csv/batcher.js";
import { deduplicateFeedbackRecords } from "../lib/csv/dedupe.js";
import { analyzeFeedbackWithModel } from "../lib/ai/index.js";
import { getServerAuthConfigStatus } from "../lib/ai/zohoAuth.js";

test("CSV validation rejects invalid extensions and empty files", () => {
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
    validateCsvFile({ name: "feedback.csv", type: "text/csv", size: 512 }).valid,
    true
  );
});

test("CSV parser handles empty rows, malformed quotes, and column suggestions", () => {
  const validCsv = [
    "id,product,rating,created_at,customer_feedback",
    '1,App,5,2026-12-01,"Great experience"',
    ",,,,",
    '2,Billing,1,2026-12-02,"Slow support"',
  ].join("\n");

  const parsed = parseCsvText(validCsv);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.emptyRowsSkipped, 1);
  assert.equal(parsed.suggestedMapping.feedbackColumn, "customer_feedback");
  assert.equal(parsed.suggestedMapping.productColumn, "product");
  assert.equal(parsed.suggestedMapping.ratingColumn, "rating");
  assert.equal(parsed.suggestedMapping.dateColumn, "created_at");

  const extracted = extractFeedbackRecords(parsed.rows, parsed.suggestedMapping);
  assert.equal(extracted.ok, true);
  assert.equal(extracted.records.length, 2);
  assert.equal(extracted.records[0].text, "Great experience");
  assert.equal(extracted.records[0].product, "App");

  const malformed = parseCsvText('col1,col2\n"unclosed quote,val2');
  assert.equal(malformed.ok, false);
  assert.match(malformed.error, /Malformed CSV/i);
});

test("Batcher splits long text and creates context-aware batches without truncation", () => {
  const longText = "Sentence one is helpful. ".repeat(100); // ~2500 chars
  const chunks = splitTextIntoChunks(longText, 1500);
  assert.ok(chunks.length >= 2);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 1500);
  }

  const records = Array.from({ length: 5 }, (_, i) => ({
    id: `fb-${i + 1}`,
    rowNumber: i + 1,
    text: "A".repeat(600),
    product: "Core",
    rating: "4",
    date: "2026-12-01",
  }));

  const batches = createContextAwareBatches(records, 1500);
  assert.ok(batches.length >= 2);
  const totalInBatches = batches.reduce((sum, b) => sum + b.length, 0);
  assert.equal(totalInBatches, 5);
});

test("Zia Text Analytics analyzes extracted records and keeps credentials server-only", async () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  process.env.ZOHO_ACCESS_TOKEN = "mock-token-never-exposed";
  process.env.CATALYST_PROJECT_ID = "123456789";

  const sampleRecords = [
    {
      id: "fb-1",
      rowNumber: 1,
      text: "Love the fast onboarding!",
      product: "Sync",
      rating: "5",
      date: "2026-12-01",
    },
    {
      id: "fb-2",
      rowNumber: 2,
      text: "Export crashes every time.",
      product: "Mobile",
      rating: "1",
      date: "2026-12-02",
    },
  ];

  try {
    let callCount = 0;
    global.fetch = async () => {
      callCount += 1;
      const isPositive = callCount === 1;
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
    assert.equal(ziaResult.model.id, "zia");
    assert.equal(ziaResult.metrics.totalAnalyzed, 2);
    assert.equal(ziaResult.metrics.positivePercentage, 50);
    assert.equal(ziaResult.metrics.negativePercentage, 50);
    assert.equal(ziaResult.metrics.averageConfidence, 0.91);

    await assert.rejects(
      () => analyzeFeedbackWithModel("unknown_model", sampleRecords),
      /Unsupported AI model/
    );

    const healthStatus = getServerAuthConfigStatus();
    const serializedHealth = JSON.stringify(healthStatus);
    assert.equal(serializedHealth.includes("mock-token-never-exposed"), false);
    assert.equal(healthStatus.ziaConfigured, true);
  } finally {
    global.fetch = originalFetch;
    process.env = originalEnv;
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
    { id: "fb-1", rowNumber: 1, text: "Great service!", sentiment: "Positive", confidence: 0.95, themes: ["service"] },
    { id: "fb-3", rowNumber: 3, text: "App crashes often", sentiment: "Negative", confidence: 0.9, themes: ["crashes"] },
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
});
