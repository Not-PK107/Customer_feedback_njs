/**
 * Exact-text deduplication utility (zero data loss).
 * Groups identical normalized feedback strings before AI inference,
 * then fans the resulting classifications back out to every original row.
 */

export function normalizeFeedbackKey(text) {
  return String(text || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/**
 * Deduplicate extracted feedback records by normalized text.
 * Returns unique representative records and a mapping table for expansion.
 */
export function deduplicateFeedbackRecords(records) {
  const uniqueRecords = [];
  const groupsByKey = new Map();

  for (const rec of records) {
    const key = normalizeFeedbackKey(rec.text);
    let group = groupsByKey.get(key);
    if (!group) {
      group = {
        representativeId: rec.id,
        members: [],
      };
      groupsByKey.set(key, group);
      uniqueRecords.push(rec);
    }
    group.members.push(rec);
  }

  return {
    uniqueRecords,
    totalOriginal: records.length,
    totalUnique: uniqueRecords.length,
    duplicatesSaved: records.length - uniqueRecords.length,
    expand(analyzedUniqueRecords) {
      const byId = new Map();
      for (const item of analyzedUniqueRecords) {
        byId.set(item.id, item);
      }

      const expanded = [];
      for (const group of groupsByKey.values()) {
        const analyzed = byId.get(group.representativeId);
        for (const original of group.members) {
          expanded.push({
            ...original,
            sentiment: analyzed ? analyzed.sentiment : "Neutral",
            confidence: analyzed ? analyzed.confidence : null,
            themes: analyzed ? analyzed.themes || [] : [],
            ...(analyzed?.chunksProcessed
              ? { chunksProcessed: analyzed.chunksProcessed }
              : {}),
          });
        }
      }

      // Restore original CSV row order
      expanded.sort((a, b) => a.rowNumber - b.rowNumber);
      return expanded;
    },
  };
}
