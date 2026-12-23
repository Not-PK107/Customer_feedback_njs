import { splitTextIntoChunks, runWithConcurrency } from "../csv/batcher.js";
import {
  MODEL_IDS,
  buildNormalizedAnalysisResult,
  buildZiaInsightsSummary,
  normalizeSentimentLabel,
} from "./types.js";
import {
  getCatalystApiDomain,
  getZohoAccessToken,
  invalidateZohoAccessToken,
} from "./zohoAuth.js";

const ZIA_MAX_CHARS = 1500;
const DEFAULT_ZIA_CONCURRENCY = 5;
const MAX_ZIA_CACHE_ENTRIES = 500;

const ziaCacheStore = globalThis;
if (!ziaCacheStore.__ziaChunkCache) {
  ziaCacheStore.__ziaChunkCache = new Map();
}

export function clearZiaCache() {
  ziaCacheStore.__ziaChunkCache.clear();
}

async function fetchWithRetry(url, options, maxRetries = 2) {
  let attempt = 0;
  while (true) {
    const response = await fetch(url, options);
    if (
      (response.status === 429 || response.status >= 500) &&
      attempt < maxRetries
    ) {
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      attempt += 1;
      continue;
    }
    return response;
  }
}

/**
 * Call Zia Text Analytics REST API for a single <= 1,500-char text chunk.
 */
async function callZiaTextAnalytics({
  apiDomain,
  projectId,
  text,
}) {
  const endpointPath =
    process.env.ZIA_TEXT_ANALYTICS_PATH?.trim() || "ml/text-analytics";
  const environment =
    process.env.CATALYST_ENVIRONMENT?.trim() || "Development";
  const url = `${apiDomain}/baas/v1/project/${projectId}/${endpointPath.replace(
    /^\/+/,
    ""
  )}`;

  const executeCall = async () => {
    const accessToken = await getZohoAccessToken();
    const headers = {
      Authorization: `Zoho-oauthtoken ${accessToken}`,
      "Content-Type": "application/json",
      Environment: environment,
    };
    const orgId = process.env.ORG_ID?.trim();
    if (orgId) {
      headers["CATALYST-ORG"] = orgId;
    }

    return fetchWithRetry(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        document: [text],
      }),
      cache: "no-store",
    });
  };

  let response = await executeCall();
  if (response.status === 401) {
    invalidateZohoAccessToken();
    response = await executeCall();
  }

  const rawText = await response.text();
  let data = null;
  try {
    data = rawText ? JSON.parse(rawText) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const detail =
      data?.message ||
      data?.error ||
      data?.data?.message ||
      rawText?.slice(0, 200) ||
      `HTTP ${response.status}`;
    const errorCode = data?.data?.error_code || data?.error_code;
    const hint =
      errorCode === "PERMISSION_NEEDED"
        ? " Check PROJECT_ID, set ORG_ID if you belong to multiple Catalyst orgs, and confirm the Zoho account for ZOHO_REFRESH_TOKEN owns or has access to this project."
        : "";
    throw new Error(
      `Zia Text Analytics API error (${response.status}): ${detail}${hint}`
    );
  }

  return data?.data || data;
}

/**
 * Unwrap Catalyst BaaS response envelopes (e.g., { data: [...] }, { data: { ... } }, { response: { ... } }).
 */
function unwrapZiaPayload(raw) {
  let current = raw?.data ?? raw;
  if (Array.isArray(current)) {
    current = current[0];
  }
  if (current && typeof current === "object" && !current.sentiment_prediction) {
    if (current.response) current = current.response;
    else if (current.result) current = Array.isArray(current.result) ? current.result[0] : current.result;
  }
  return current || {};
}

/**
 * Parse Zia Text Analytics response for sentiment, confidence, and keywords.
 */
function parseZiaPrediction(rawPayload) {
  const payload = unwrapZiaPayload(rawPayload);
  const predictions = payload?.sentiment_prediction;
  const firstPrediction = Array.isArray(predictions) ? predictions[0] : predictions;

  const sentenceList = Array.isArray(firstPrediction?.sentence_analytics)
    ? firstPrediction.sentence_analytics
    : [];

  let confidence =
    typeof firstPrediction?.overall_score === "number"
      ? firstPrediction.overall_score
      : typeof firstPrediction?.overall_confidence_score === "number"
        ? firstPrediction.overall_confidence_score
        : null;

  let rawSentiment = firstPrediction?.document_sentiment;
  if (!rawSentiment && sentenceList.length > 0) {
    const counts = { Positive: 0, Negative: 0, Neutral: 0 };
    for (const s of sentenceList) {
      const lbl = normalizeSentimentLabel(s?.sentiment);
      counts[lbl] += 1;
    }
    if (counts.Positive > counts.Negative && counts.Positive >= counts.Neutral) {
      rawSentiment = "Positive";
    } else if (counts.Negative > counts.Positive && counts.Negative >= counts.Neutral) {
      rawSentiment = "Negative";
    } else {
      rawSentiment = sentenceList[0]?.sentiment || "Neutral";
    }
  }

  const sentiment = normalizeSentimentLabel(rawSentiment || "Neutral");

  if (confidence === null && sentenceList.length > 0) {
    const scores = sentenceList
      .map((s) => {
        if (typeof s?.confidence_score === "number") return s.confidence_score;
        if (typeof s?.confidence === "number") return s.confidence;
        if (s?.confidence_scores && typeof s.confidence_scores === "object") {
          const key = normalizeSentimentLabel(s.sentiment).toLowerCase();
          return s.confidence_scores[key];
        }
        return null;
      })
      .filter((n) => typeof n === "number" && !Number.isNaN(n));
    if (scores.length > 0) {
      confidence = scores.reduce((a, b) => a + b, 0) / scores.length;
    }
  }

  // Extract keywords & keyphrases if returned by /ml/text-analytics
  const keywordBlock = payload?.keyword_extractor;
  const keywords = [];
  if (Array.isArray(keywordBlock)) {
    for (const entry of keywordBlock) {
      if (typeof entry === "string") keywords.push(entry);
      else if (Array.isArray(entry?.keywords)) {
        keywords.push(...entry.keywords);
      } else if (typeof entry?.keyword === "string") {
        keywords.push(entry.keyword);
      }
      if (Array.isArray(entry?.keyphrases)) {
        keywords.push(...entry.keyphrases);
      }
    }
  } else if (keywordBlock && typeof keywordBlock === "object") {
    if (Array.isArray(keywordBlock.keywords)) {
      keywords.push(...keywordBlock.keywords);
    }
    if (Array.isArray(keywordBlock.keyphrases)) {
      keywords.push(...keywordBlock.keyphrases);
    }
  }

  return {
    sentiment,
    confidence:
      confidence !== null ? Number(Math.max(0, Math.min(1, confidence)).toFixed(3)) : null,
    keywords: Array.from(
      new Set(
        keywords
          .map((k) => String(k || "").trim())
          .filter((k) => k.length > 1)
      )
    ),
    sentenceCount: sentenceList.length,
  };
}

/**
 * Aggregate multiple <=1500-char chunk predictions for a long feedback entry.
 */
function aggregateChunkPredictions(chunkResults) {
  if (chunkResults.length === 1) {
    return chunkResults[0];
  }

  const counts = { Positive: 0, Negative: 0, Neutral: 0 };
  const confidences = [];
  const keywordSet = new Set();

  for (const res of chunkResults) {
    counts[res.sentiment] = (counts[res.sentiment] || 0) + 1;
    if (typeof res.confidence === "number") {
      confidences.push(res.confidence);
    }
    res.keywords.forEach((kw) => keywordSet.add(kw));
  }

  let sentiment = "Neutral";
  if (counts.Positive > counts.Negative && counts.Positive >= counts.Neutral) {
    sentiment = "Positive";
  } else if (counts.Negative > counts.Positive && counts.Negative >= counts.Neutral) {
    sentiment = "Negative";
  }

  const avgConf =
    confidences.length > 0
      ? Number(
          (confidences.reduce((a, b) => a + b, 0) / confidences.length).toFixed(3)
        )
      : null;

  return {
    sentiment,
    confidence: avgConf,
    keywords: Array.from(keywordSet),
    sentenceCount: chunkResults.reduce((sum, c) => sum + c.sentenceCount, 0),
  };
}

/**
 * Analyze extracted customer feedback records using Zoho Catalyst Zia Text Analytics.
 */
export async function analyzeWithZia(records) {
  const projectId = process.env.PROJECT_ID?.trim();
  if (!projectId) {
    throw new Error(
      "PROJECT_ID is not configured in server environment variables."
    );
  }

  // Warm / validate OAuth credentials before fan-out
  await getZohoAccessToken();
  const apiDomain = getCatalystApiDomain();
  const concurrency = Number(process.env.ZIA_BATCH_CONCURRENCY) || DEFAULT_ZIA_CONCURRENCY;

  let totalChunksProcessed = 0;
  const warnings = [];

  const analyzedRecords = await runWithConcurrency(
    records,
    concurrency,
    async (record) => {
      const chunks = splitTextIntoChunks(record.text, ZIA_MAX_CHARS);
      totalChunksProcessed += chunks.length;

      if (chunks.length > 1) {
        warnings.push(
          `Row ${record.rowNumber} (${record.text.length} chars) exceeded Zia's 1,500-char single-request limit and was split into ${chunks.length} chunks without truncation.`
        );
      }

      const chunkResults = [];
      for (const chunk of chunks) {
        const cacheKey = `${projectId}::${chunk}`;
        if (ziaCacheStore.__ziaChunkCache.has(cacheKey)) {
          chunkResults.push(ziaCacheStore.__ziaChunkCache.get(cacheKey));
          continue;
        }
        const rawPrediction = await callZiaTextAnalytics({
          apiDomain,
          projectId,
          text: chunk,
        });
        const parsed = parseZiaPrediction(rawPrediction);
        if (ziaCacheStore.__ziaChunkCache.size >= MAX_ZIA_CACHE_ENTRIES) {
          const oldestKey = ziaCacheStore.__ziaChunkCache.keys().next().value;
          ziaCacheStore.__ziaChunkCache.delete(oldestKey);
        }
        ziaCacheStore.__ziaChunkCache.set(cacheKey, parsed);
        chunkResults.push(parsed);
      }

      const aggregated = aggregateChunkPredictions(chunkResults);
      return {
        ...record,
        sentiment: aggregated.sentiment,
        confidence: aggregated.confidence,
        themes: aggregated.keywords.slice(0, 5),
        chunksProcessed: chunks.length,
      };
    }
  );

  const insights = buildZiaInsightsSummary(analyzedRecords);

  return buildNormalizedAnalysisResult({
    modelId: MODEL_IDS.ZIA,
    records: analyzedRecords,
    metrics: insights.metrics,
    commonThemes: insights.commonThemes,
    recurringComplaints: insights.recurringComplaints,
    positiveAspects: insights.positiveAspects,
    customerSuggestions: insights.customerSuggestions,
    summary: insights.summary,
    batchInfo: {
      totalBatches: Math.ceil(totalChunksProcessed / concurrency) || 1,
      batchSizeInfo: `${totalChunksProcessed} Zia Text Analytics request(s) (1,500-char max per request, concurrency ${concurrency})`,
    },
    warnings: warnings.slice(0, 10),
  });
}
