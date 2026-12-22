/**
 * Shared batching utilities for Zia Text Analytics.
 * Guarantees no feedback item is ever silently truncated.
 */

/**
 * Split a list of items into fixed-size batches.
 */
export function createFixedBatches(items, batchSize) {
  const size = Math.max(1, Number(batchSize) || 1);
  const batches = [];
  for (let i = 0; i < items.length; i += size) {
    batches.push(items.slice(i, i + size));
  }
  return batches;
}

/**
 * Split a single long text into chunks that fit within maxChars
 * without cutting words mid-token when possible.
 */
export function splitTextIntoChunks(text, maxChars = 1500) {
  const clean = String(text || "").trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const chunks = [];
  let remaining = clean;

  while (remaining.length > maxChars) {
    let splitAt = remaining.lastIndexOf(". ", maxChars);
    if (splitAt < Math.floor(maxChars * 0.5)) {
      splitAt = remaining.lastIndexOf(" ", maxChars);
    }
    if (splitAt <= 0) {
      splitAt = maxChars;
    } else {
      splitAt += 1;
    }

    chunks.push(remaining.slice(0, splitAt).trim());
    remaining = remaining.slice(splitAt).trim();
  }

  if (remaining.length > 0) {
    chunks.push(remaining);
  }

  return chunks;
}

/**
 * Group feedback records into context-aware batches capped by both character
 * budget and max record count so LLM prompts and structured JSON outputs stay
 * well within model token limits without dropping or truncating any record.
 */
export function createContextAwareBatches(
  records,
  maxCharsPerBatch = 4000,
  maxRecordsPerBatch = 15
) {
  const budget = Math.max(1000, Number(maxCharsPerBatch) || 4000);
  const recordLimit = Math.max(1, Number(maxRecordsPerBatch) || 15);
  const batches = [];
  let currentBatch = [];
  let currentChars = 0;

  for (const record of records) {
    const serializedLength =
      (record.text?.length || 0) +
      (record.product?.length || 0) +
      (record.rating?.length || 0) +
      (record.date?.length || 0) +
      80;

    // If a single record exceeds the budget, split its text into sub-chunks
    // so it is still processed completely without silent truncation.
    if (serializedLength > budget) {
      if (currentBatch.length > 0) {
        batches.push(currentBatch);
        currentBatch = [];
        currentChars = 0;
      }
      const chunks = splitTextIntoChunks(
        record.text,
        Math.max(500, budget - 200)
      );
      chunks.forEach((chunkText, chunkIdx) => {
        batches.push([
          {
            ...record,
            id: `${record.id}#part${chunkIdx + 1}`,
            parentId: record.id,
            text: chunkText,
          },
        ]);
      });
      continue;
    }

    if (
      currentBatch.length > 0 &&
      (currentChars + serializedLength > budget ||
        currentBatch.length >= recordLimit)
    ) {
      batches.push(currentBatch);
      currentBatch = [];
      currentChars = 0;
    }

    currentBatch.push(record);
    currentChars += serializedLength;
  }

  if (currentBatch.length > 0) {
    batches.push(currentBatch);
  }

  return batches;
}

/**
 * Run async tasks over batches with bounded concurrency.
 */
export async function runWithConcurrency(items, concurrency, worker) {
  const limit = Math.max(1, Number(concurrency) || 1);
  const results = new Array(items.length);
  let nextIndex = 0;

  async function runNext() {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await worker(items[current], current);
    }
  }

  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    () => runNext()
  );
  await Promise.all(workers);
  return results;
}
