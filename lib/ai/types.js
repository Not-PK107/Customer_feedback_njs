/**
 * Common AI integration contract & deterministic metric calculation helpers.
 * All numerical metrics are calculated strictly from actual analysis results.
 */

export const MODEL_IDS = {
  ZIA: "zia",
};

export const MODEL_METADATA = {
  [MODEL_IDS.ZIA]: {
    id: MODEL_IDS.ZIA,
    name: "Zia Text Analytics",
    provider: "Zoho Catalyst Zia Services",
    description:
      "Pre-trained NLP sentiment analysis and keyword extraction with sentence-level confidence scores.",
  },
};

/**
 * Normalize sentiment labels to "Positive" | "Negative" | "Neutral".
 */
export function normalizeSentimentLabel(label) {
  const value = String(label || "").trim().toLowerCase();
  if (value.includes("pos")) return "Positive";
  if (value.includes("neg")) return "Negative";
  return "Neutral";
}

/**
 * Calculate sentiment counts, percentages, and average confidence from analyzed records.
 */
export function computeSentimentMetrics(analyzedRecords) {
  const total = analyzedRecords.length;
  let positive = 0;
  let negative = 0;
  let neutral = 0;
  let confidenceSum = 0;
  let confidenceCount = 0;

  for (const item of analyzedRecords) {
    const sentiment = normalizeSentimentLabel(item.sentiment);
    if (sentiment === "Positive") positive += 1;
    else if (sentiment === "Negative") negative += 1;
    else neutral += 1;

    if (typeof item.confidence === "number" && !Number.isNaN(item.confidence)) {
      confidenceSum += item.confidence;
      confidenceCount += 1;
    }
  }

  const pct = (count) => (total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0);

  let overallSentiment = "Neutral";
  if (total > 0) {
    if (positive > negative && positive >= neutral) overallSentiment = "Positive";
    else if (negative > positive && negative >= neutral) overallSentiment = "Negative";
    else if (positive === negative && positive > 0) overallSentiment = "Mixed";
  }

  return {
    totalAnalyzed: total,
    positiveCount: positive,
    negativeCount: negative,
    neutralCount: neutral,
    positivePercentage: pct(positive),
    negativePercentage: pct(negative),
    neutralPercentage: pct(neutral),
    averageConfidence:
      confidenceCount > 0
        ? Number((confidenceSum / confidenceCount).toFixed(3))
        : null,
    overallSentiment,
  };
}

/**
 * Build the standardized response payload returned by every AI service.
 */
export function buildNormalizedAnalysisResult({
  modelId,
  records,
  metrics: precomputedMetrics = null,
  commonThemes = [],
  recurringComplaints = [],
  positiveAspects = [],
  customerSuggestions = [],
  summary = "",
  batchInfo = { totalBatches: 1, batchSizeInfo: "" },
  warnings = [],
}) {
  const metrics = precomputedMetrics || computeSentimentMetrics(records);
  const meta = MODEL_METADATA[modelId] || {
    id: modelId,
    name: modelId,
    provider: "Zoho Catalyst",
  };

  return {
    model: {
      id: meta.id,
      name: meta.name,
      provider: meta.provider,
    },
    analyzedAt: new Date().toISOString(),
    metrics,
    insights: {
      summary,
      commonThemes,
      recurringComplaints,
      positiveAspects,
      customerSuggestions,
    },
    records,
    batchInfo,
    warnings,
  };
}

function formatEnglishList(items) {
  const clean = items.filter(Boolean);
  if (clean.length === 0) return "";
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} and ${clean[1]}`;
  return `${clean.slice(0, -1).join(", ")}, and ${clean[clean.length - 1]}`;
}

function collectTopKeywords(records, limit = 8) {
  const counts = new Map();
  for (const rec of records) {
    for (const kw of rec.themes || []) {
      const normalized = String(kw || "").trim().toLowerCase();
      if (!normalized) continue;
      counts.set(normalized, {
        label: String(kw).trim(),
        count: (counts.get(normalized)?.count || 0) + 1,
      });
    }
  }
  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

const SUGGESTION_CUE_REGEX =
  /\b(would love|would be great|wish|please|should|could you|better if|suggest|recommend|add|need|hope)\b/i;

function extractSuggestionsFromRecords(records, limit = 5) {
  const suggestions = [];
  const seen = new Set();

  for (const rec of records) {
    const sentences = String(rec.text || "")
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const sentence of sentences) {
      if (SUGGESTION_CUE_REGEX.test(sentence)) {
        const key = sentence.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          suggestions.push(sentence);
          if (suggestions.length >= limit) return suggestions;
        }
      }
    }
  }

  return suggestions;
}

/**
 * Build a readable, human-friendly narrative summary and structured insights
 * strictly from actual Zia Text Analytics record classifications & keywords.
 */
export function buildZiaInsightsSummary(records) {
  const metrics = computeSentimentMetrics(records);
  const topKeywordsAll = collectTopKeywords(records, 8);
  const commonThemes = topKeywordsAll.map((t) =>
    t.count > 1 ? `${t.label} (${t.count})` : t.label
  );

  const positives = [];
  const negatives = [];
  for (const r of records) {
    if (r.sentiment === "Positive") positives.push(r);
    else if (r.sentiment === "Negative") negatives.push(r);
  }

  const positiveAspects = positives.slice(0, 5).map((r) => r.text);
  const recurringComplaints = negatives.slice(0, 5).map((r) => r.text);
  const customerSuggestions = extractSuggestionsFromRecords(records, 5);

  if (metrics.totalAnalyzed === 0) {
    return {
      metrics,
      commonThemes: [],
      positiveAspects: [],
      recurringComplaints: [],
      customerSuggestions: [],
      summary: "No feedback records were available to summarize.",
    };
  }

  // Single-record human-readable summary
  if (metrics.totalAnalyzed === 1) {
    const rec = records[0];
    const toneWord =
      rec.sentiment === "Positive"
        ? "clearly positive"
        : rec.sentiment === "Negative"
          ? "negative"
          : "neutral or balanced";
    const confClause =
      typeof rec.confidence === "number"
        ? ` (${Math.round(rec.confidence * 100)}% confidence)`
        : "";
    const topicNames = topKeywordsAll.slice(0, 4).map((t) => t.label);
    const topicClause =
      topicNames.length > 0
        ? ` The main topics mentioned are ${formatEnglishList(topicNames)}.`
        : "";
    const suggestionClause =
      customerSuggestions.length > 0
        ? ` It also includes a customer request: "${customerSuggestions[0]}"`
        : "";

    return {
      metrics,
      commonThemes,
      positiveAspects,
      recurringComplaints,
      customerSuggestions,
      summary: `This feedback conveys a ${toneWord} tone${confClause}.${topicClause}${suggestionClause}`,
    };
  }

  // Multi-record human-readable summary
  const {
    totalAnalyzed,
    positivePercentage,
    negativePercentage,
    neutralPercentage,
    averageConfidence,
  } = metrics;

  let toneSummary = "mixed";
  if (positivePercentage >= 60) toneSummary = "predominantly positive";
  else if (positivePercentage > negativePercentage && positivePercentage >= 45)
    toneSummary = "mostly positive";
  else if (negativePercentage >= 60) toneSummary = "predominantly negative";
  else if (negativePercentage > positivePercentage && negativePercentage >= 45)
    toneSummary = "mostly negative";
  else if (neutralPercentage >= 50) toneSummary = "largely neutral";

  const sentences = [];
  const confText =
    averageConfidence !== null
      ? ` with an average confidence of ${(averageConfidence * 100).toFixed(1)}%`
      : "";

  sentences.push(
    `Across ${totalAnalyzed.toLocaleString()} customer feedback entries, overall sentiment is ${toneSummary} (${positivePercentage}% positive, ${negativePercentage}% negative, and ${neutralPercentage}% neutral${confText}).`
  );

  const overallTopics = topKeywordsAll.slice(0, 4).map((t) => t.label);
  if (overallTopics.length > 0) {
    sentences.push(
      `The most frequently discussed topics are ${formatEnglishList(overallTopics)}.`
    );
  }

  const posTopics = collectTopKeywords(positives, 3).map((t) => t.label);
  const negTopics = collectTopKeywords(negatives, 3).map((t) => t.label);

  if (posTopics.length > 0 && negTopics.length > 0) {
    sentences.push(
      `Positive reviews frequently highlight ${formatEnglishList(posTopics)}, while negative feedback centers on ${formatEnglishList(negTopics)}.`
    );
  } else if (posTopics.length > 0) {
    sentences.push(
      `Positive reviews frequently highlight ${formatEnglishList(posTopics)}.`
    );
  } else if (negTopics.length > 0) {
    sentences.push(
      `Negative feedback primarily centers on ${formatEnglishList(negTopics)}.`
    );
  }

  if (customerSuggestions.length > 0) {
    sentences.push(
      `Customers also shared ${customerSuggestions.length} actionable suggestion${
        customerSuggestions.length === 1 ? "" : "s"
      } (such as "${customerSuggestions[0]}").`
    );
  }

  return {
    metrics,
    commonThemes,
    positiveAspects,
    recurringComplaints,
    customerSuggestions,
    summary: sentences.join(" "),
  };
}
