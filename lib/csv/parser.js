import Papa from "papaparse";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB in-memory safety limit

const FEEDBACK_COLUMN_HINTS = [
  "customer_feedback",
  "feedback",
  "comment",
  "comments",
  "review",
  "reviews",
  "message",
  "text",
  "response",
  "description",
  "opinion",
  "remarks",
  "note",
  "notes",
];

/**
 * Validate a File-like object or raw CSV metadata before parsing.
 */
export function validateCsvFile(file) {
  if (!file) {
    return { valid: false, error: "No file was selected." };
  }

  const name = (file.name || "").toLowerCase();
  const type = (file.type || "").toLowerCase();
  const validMimeTypes = [
    "",
    "text/csv",
    "application/csv",
    "application/vnd.ms-excel",
    "text/plain",
  ];

  if (!name.endsWith(".csv") && !validMimeTypes.includes(type)) {
    return {
      valid: false,
      error: "Invalid file format. Please upload a valid .csv file.",
    };
  }

  if (typeof file.size === "number") {
    if (file.size === 0) {
      return { valid: false, error: "The uploaded CSV file is empty." };
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return {
        valid: false,
        error: "File exceeds the 10 MB in-memory processing limit.",
      };
    }
  }

  return { valid: true };
}

/**
 * Suggest default feedback column mapping based on normalized header names.
 */
export function suggestColumnMapping(headers) {
  const normalized = headers.map((h) => ({
    original: h,
    lower: h.trim().toLowerCase(),
  }));

  let feedbackColumn = "";
  for (const hint of FEEDBACK_COLUMN_HINTS) {
    const exact = normalized.find((h) => h.lower === hint);
    if (exact) {
      feedbackColumn = exact.original;
      break;
    }
  }
  if (!feedbackColumn) {
    for (const hint of FEEDBACK_COLUMN_HINTS) {
      const partial = normalized.find((h) => h.lower.includes(hint));
      if (partial) {
        feedbackColumn = partial.original;
        break;
      }
    }
  }

  return {
    feedbackColumn: feedbackColumn || headers[0] || "",
  };
}

/**
 * Parse raw CSV text into structured headers, rows, and diagnostics.
 * Handles empty rows and detects malformed CSV structures.
 */
export function parseCsvText(csvText) {
  if (typeof csvText !== "string" || !csvText.trim()) {
    return {
      ok: false,
      error: "CSV content is empty or unreadable.",
      headers: [],
      rows: [],
      emptyRowsSkipped: 0,
      warnings: [],
    };
  }

  const parsed = Papa.parse(csvText, {
    header: true,
    skipEmptyLines: false,
    transformHeader: (header) => header.trim(),
  });

  const fatalErrors = (parsed.errors || []).filter(
    (err) => err.type === "Quotes" || err.code === "MissingQuotes"
  );

  if (fatalErrors.length > 0) {
    return {
      ok: false,
      error: `Malformed CSV: ${fatalErrors[0].message} (row ${
        (fatalErrors[0].row ?? 0) + 1
      }).`,
      headers: [],
      rows: [],
      emptyRowsSkipped: 0,
      warnings: [],
    };
  }

  const rawHeaders = (parsed.meta?.fields || []).filter((h) => h.length > 0);
  if (rawHeaders.length === 0) {
    return {
      ok: false,
      error: "No column headers found in the CSV file.",
      headers: [],
      rows: [],
      emptyRowsSkipped: 0,
      warnings: [],
    };
  }

  const nonEmptyRows = [];
  let emptyRowsSkipped = 0;

  for (const row of parsed.data || []) {
    const hasValue = rawHeaders.some((header) => {
      const val = row[header];
      return val !== undefined && val !== null && String(val).trim() !== "";
    });
    if (hasValue) {
      nonEmptyRows.push(row);
    } else {
      emptyRowsSkipped += 1;
    }
  }

  if (nonEmptyRows.length === 0) {
    return {
      ok: false,
      error: "The CSV file contains headers but no data rows.",
      headers: rawHeaders,
      rows: [],
      emptyRowsSkipped,
      warnings: [],
    };
  }

  const warnings = (parsed.errors || []).map(
    (err) => `Row ${(err.row ?? 0) + 1}: ${err.message}`
  );

  return {
    ok: true,
    headers: rawHeaders,
    rows: nonEmptyRows,
    emptyRowsSkipped,
    warnings,
    suggestedMapping: suggestColumnMapping(rawHeaders),
  };
}

/**
 * Extract normalized feedback records from parsed CSV rows using selected column mappings.
 */
export function extractFeedbackRecords(rows, mapping) {
  const { feedbackColumn, productColumn, ratingColumn, dateColumn } = mapping || {};

  if (!feedbackColumn) {
    return {
      ok: false,
      error: "Please select the column that contains customer feedback text.",
      records: [],
      skippedEmptyFeedback: 0,
    };
  }

  const records = [];
  let skippedEmptyFeedback = 0;

  rows.forEach((row, index) => {
    const rawText = row[feedbackColumn];
    const text =
      rawText === undefined || rawText === null ? "" : String(rawText).trim();

    if (!text) {
      skippedEmptyFeedback += 1;
      return;
    }

    records.push({
      id: `fb-${index + 1}`,
      rowNumber: index + 1,
      text,
      product:
        productColumn && row[productColumn] != null
          ? String(row[productColumn]).trim() || null
          : null,
      rating:
        ratingColumn && row[ratingColumn] != null
          ? String(row[ratingColumn]).trim() || null
          : null,
      date:
        dateColumn && row[dateColumn] != null
          ? String(row[dateColumn]).trim() || null
          : null,
    });
  });

  if (records.length === 0) {
    return {
      ok: false,
      error: `No non-empty feedback entries were found in column "${feedbackColumn}".`,
      records: [],
      skippedEmptyFeedback,
    };
  }

  return {
    ok: true,
    records,
    skippedEmptyFeedback,
  };
}
