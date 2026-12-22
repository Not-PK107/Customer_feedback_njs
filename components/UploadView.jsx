"use client";

import { useRef, useState } from "react";
import {
  UploadCloud,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  Play,
  Loader2,
  Sparkles,
  RefreshCw,
  Square,
} from "lucide-react";
import {
  validateCsvFile,
  parseCsvText,
  extractFeedbackRecords,
} from "@/lib/csv/parser";

const SAMPLE_CSV = `feedback_id,product,rating,submitted_at,customer_feedback
101,Cloud Sync,5,2026-12-01,"Setup was super smooth and syncing across devices is instantaneous. Love the clean dashboard!"
102,Mobile App,2,2026-12-02,"The mobile app crashes whenever I try to export a PDF report. Please fix this bug soon."
103,Billing Portal,3,2026-12-03,"Invoice downloads work fine, though it takes a few clicks to find past receipts."
104,Cloud Sync,1,2026-12-04,"Support response took 4 days and my sync queue is still stuck on pending."
105,Analytics Pro,5,2026-12-05,"The new sentiment breakdown saves our CX team hours every week. Would love Slack alerts next!"
106,Mobile App,4,2026-12-06,"Great dark mode UI and fast search, but offline caching would make it even better."`;

function formatEta(seconds) {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) {
    return null;
  }
  if (seconds < 60) return `~${seconds}s remaining`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `~${mins}m ${secs}s remaining`;
}

export default function UploadView({
  parsedCsv,
  fileName,
  mapping,
  isAnalyzing,
  analysisProgress,
  errorMessage,
  onCsvLoaded,
  onMappingChange,
  onRunAnalysis,
  onStopAnalysis,
}) {
  const fileInputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [localError, setLocalError] = useState("");

  const processCsvContent = (text, name) => {
    setLocalError("");
    const parsed = parseCsvText(text);
    if (!parsed.ok) {
      setLocalError(parsed.error);
      return;
    }
    onCsvLoaded({
      fileName: name,
      parsed,
    });
  };

  const handleFile = async (file) => {
    setLocalError("");
    const check = validateCsvFile(file);
    if (!check.valid) {
      setLocalError(check.error);
      return;
    }
    try {
      const text = await file.text();
      processCsvContent(text, file.name);
    } catch {
      setLocalError("Unable to read the selected CSV file.");
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  };

  const extractionPreview = parsedCsv
    ? extractFeedbackRecords(parsedCsv.rows, mapping)
    : null;

  const displayError = localError || errorMessage;
  const step1Done = Boolean(parsedCsv);
  const step2Done = Boolean(extractionPreview?.ok);

  return (
    <div className="space-y-6">
      {/* Guided 3-Step Pipeline Indicator */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          {
            num: "01",
            title: "Upload & Validate CSV",
            done: step1Done,
            active: !step1Done,
          },
          {
            num: "02",
            title: "Map Feedback Columns",
            done: step2Done,
            active: step1Done && !step2Done,
          },
          {
            num: "03",
            title: "Run Zia Text Analytics",
            done: false,
            active: step2Done,
          },
        ].map((step) => (
          <div
            key={step.num}
            className={`rounded-xl border px-4 py-3 flex items-center gap-3 transition-colors ${
              step.active
                ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-700 dark:text-indigo-300"
                : step.done
                  ? "bg-emerald-500/5 border-emerald-500/25 text-emerald-700 dark:text-emerald-400"
                  : "bg-white dark:bg-zinc-900/50 border-zinc-200 dark:border-zinc-800/80 text-zinc-500 dark:text-zinc-400"
            }`}
          >
            <span className="font-mono text-xs font-bold">{step.num}</span>
            <span className="text-xs font-medium">{step.title}</span>
          </div>
        ))}
      </div>

      {/* Step 1: Upload Dropzone */}
      <div className="bg-white dark:bg-zinc-900/70 rounded-xl border border-zinc-200 dark:border-zinc-800/80 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
              1. Upload Customer Feedback CSV
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Shared CSV pipeline: parses, validates, and extracts records
              before sending to your selected AI engine.
            </p>
          </div>
          <button
            type="button"
            onClick={() => processCsvContent(SAMPLE_CSV, "sample_feedback.csv")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Load Sample CSV</span>
          </button>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
            dragActive
              ? "border-indigo-500 bg-indigo-500/10"
              : "border-zinc-300 dark:border-zinc-700/80 hover:border-indigo-500/60 hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
              e.target.value = "";
            }}
          />
          <div className="h-11 w-11 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-3">
            <UploadCloud className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Drop your CSV file here, or{" "}
            <span className="text-indigo-600 dark:text-indigo-400 underline underline-offset-2">
              browse
            </span>
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Supports UTF-8 CSV files up to 10 MB. Empty rows are automatically
            skipped.
          </p>
        </div>

        {displayError && (
          <div className="mt-4 flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{displayError}</span>
          </div>
        )}

        {parsedCsv && (
          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-4 py-2.5">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              Loaded {fileName}
            </span>
            <span className="text-zinc-400">·</span>
            <span className="tabular-nums">{parsedCsv.rows.length} rows</span>
            <span className="text-zinc-400">·</span>
            <span className="tabular-nums">
              {parsedCsv.headers.length} columns
            </span>
            {parsedCsv.emptyRowsSkipped > 0 && (
              <>
                <span className="text-zinc-400">·</span>
                <span className="text-amber-700 dark:text-amber-400">
                  {parsedCsv.emptyRowsSkipped} empty row(s) skipped
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Step 2 & 3: Column Mapping & AI Engine */}
      {parsedCsv && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white dark:bg-zinc-900/70 rounded-xl border border-zinc-200 dark:border-zinc-800/80 p-6 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                2. Map CSV Columns
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Select the required feedback text column and optional metadata
                columns.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  label: "Feedback Text Column",
                  required: true,
                  key: "feedbackColumn",
                  emptyLabel: "-- Select column --",
                },
                {
                  label: "Product / Category (Optional)",
                  required: false,
                  key: "productColumn",
                  emptyLabel: "None",
                },
                {
                  label: "Rating / Score (Optional)",
                  required: false,
                  key: "ratingColumn",
                  emptyLabel: "None",
                },
                {
                  label: "Date / Timestamp (Optional)",
                  required: false,
                  key: "dateColumn",
                  emptyLabel: "None",
                },
              ].map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    {field.label}{" "}
                    {field.required && <span className="text-rose-500">*</span>}
                  </label>
                  <select
                    value={mapping[field.key]}
                    onChange={(e) =>
                      onMappingChange({
                        ...mapping,
                        [field.key]: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800/90 px-3 py-2 text-sm text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">{field.emptyLabel}</option>
                    {parsedCsv.headers.map((header) => (
                      <option key={header} value={header}>
                        {header}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            {extractionPreview && !extractionPreview.ok && (
              <div className="text-xs text-rose-600 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                {extractionPreview.error}
              </div>
            )}
            {extractionPreview?.ok && (
              <div className="text-xs text-zinc-600 dark:text-zinc-300">
                Ready to analyze{" "}
                <strong className="tabular-nums">
                  {extractionPreview.records.length}
                </strong>{" "}
                extracted feedback record(s)
                {extractionPreview.skippedEmptyFeedback > 0 &&
                  ` (${extractionPreview.skippedEmptyFeedback} row(s) with blank feedback skipped)`}
                .
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-zinc-900/70 rounded-xl border border-zinc-200 dark:border-zinc-800/80 p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-500" />
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  3. Zia Text Analytics
                </h2>
              </div>

              <div className="rounded-lg border border-indigo-500/25 bg-indigo-500/10 px-3 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                Zoho Catalyst Zia Text Analytics
              </div>

              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Pre-trained NLP sentiment classification, confidence scoring,
                and keyword extraction (exact-text deduplication, 1,500-char
                chunking, 40 rows/chunk, 4x parallel).
              </p>
            </div>

            {isAnalyzing && analysisProgress ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-300">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
                      {analysisProgress.phase === "synthesizing"
                        ? "Synthesizing executive insights..."
                        : `Chunks ${analysisProgress.completedChunks} / ${analysisProgress.totalChunks}`}
                    </span>
                    <span className="font-mono tabular-nums">
                      {analysisProgress.totalRecords > 0
                        ? `${Math.round(
                            (analysisProgress.processedRecords /
                              analysisProgress.totalRecords) *
                              100
                          )}%`
                        : "0%"}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      style={{
                        width: `${
                          analysisProgress.phase === "synthesizing"
                            ? 100
                            : analysisProgress.totalRecords > 0
                              ? Math.max(
                                  3,
                                  Math.round(
                                    (analysisProgress.processedRecords /
                                      analysisProgress.totalRecords) *
                                      100
                                  )
                                )
                              : 5
                        }%`,
                      }}
                      className="h-full bg-indigo-500 rounded-full transition-all duration-300"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                    <span>
                      {analysisProgress.processedRecords.toLocaleString()} /{" "}
                      {analysisProgress.totalRecords.toLocaleString()} unique
                    </span>
                    {formatEta(analysisProgress.etaSeconds) && (
                      <span>{formatEta(analysisProgress.etaSeconds)}</span>
                    )}
                  </div>
                  {analysisProgress.duplicatesSaved > 0 && (
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                      Skipped {analysisProgress.duplicatesSaved.toLocaleString()}{" "}
                      duplicate row(s) via deduplication
                    </div>
                  )}
                </div>

                {analysisProgress.totalChunks > 1 &&
                  analysisProgress.phase !== "synthesizing" && (
                    <button
                      type="button"
                      onClick={onStopAnalysis}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-medium transition-colors cursor-pointer"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                      <span>
                        {analysisProgress.processedRecords > 0
                          ? "Stop & View Partial Results"
                          : "Cancel Analysis"}
                      </span>
                    </button>
                  )}
              </div>
            ) : (
              <button
                type="button"
                disabled={isAnalyzing || !extractionPreview?.ok}
                onClick={() =>
                  extractionPreview?.ok &&
                  onRunAnalysis(extractionPreview.records)
                }
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-300 dark:disabled:bg-zinc-800 disabled:text-zinc-500 disabled:cursor-not-allowed text-white text-sm font-medium shadow-sm shadow-indigo-500/20 transition-colors cursor-pointer"
              >
                <Play className="h-4 w-4" />
                <span>Run Analysis</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Data Preview Table */}
      {parsedCsv && (
        <div className="bg-white dark:bg-zinc-900/70 rounded-xl border border-zinc-200 dark:border-zinc-800/80 overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                Data Preview (First {Math.min(8, parsedCsv.rows.length)} of{" "}
                {parsedCsv.rows.length} rows)
              </h3>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="px-4 py-2.5 font-medium">#</th>
                  {parsedCsv.headers.map((header) => (
                    <th
                      key={header}
                      className="px-4 py-2.5 font-medium whitespace-nowrap"
                    >
                      <span>{header}</span>
                      {mapping.feedbackColumn === header && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px]">
                          Feedback
                        </span>
                      )}
                      {mapping.productColumn === header && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-[10px]">
                          Product
                        </span>
                      )}
                      {mapping.ratingColumn === header && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px]">
                          Rating
                        </span>
                      )}
                      {mapping.dateColumn === header && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px]">
                          Date
                        </span>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {parsedCsv.rows.slice(0, 8).map((row, idx) => (
                  <tr
                    key={idx}
                    className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                  >
                    <td className="px-4 py-2.5 text-zinc-400 dark:text-zinc-500 font-mono">
                      {idx + 1}
                    </td>
                    {parsedCsv.headers.map((header) => (
                      <td
                        key={header}
                        className="px-4 py-2.5 text-zinc-700 dark:text-zinc-300 max-w-xs truncate"
                        title={String(row[header] ?? "")}
                      >
                        {String(row[header] ?? "") || (
                          <span className="text-zinc-300 dark:text-zinc-600">
                            —
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
