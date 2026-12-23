"use client";

import { useMemo, useRef, useState } from "react";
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
  X,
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
  onClearCsv,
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

  const extractionPreview = useMemo(
    () =>
      parsedCsv
        ? extractFeedbackRecords(parsedCsv.rows, {
            feedbackColumn: mapping.feedbackColumn,
          })
        : null,
    [parsedCsv, mapping.feedbackColumn]
  );

  const displayError = localError || errorMessage;

  return (
    <div className="space-y-6">
      {/* Dropzone — shown ONLY before a CSV is loaded */}
      {!parsedCsv && (
        <div className="bg-white dark:bg-zinc-900/70 rounded-xl border border-zinc-200 dark:border-zinc-800/80 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                Import Customer Feedback CSV
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Upload a CSV file to preview your data and run Zia Text
                Analytics.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                processCsvContent(SAMPLE_CSV, "sample_feedback.csv")
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Load Sample CSV</span>
            </button>
          </div>

          <div
            role="button"
            tabIndex={0}
            aria-label="Upload customer feedback CSV file"
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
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
            <div className="h-12 w-12 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-3">
              <UploadCloud className="h-6 w-6" />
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
        </div>
      )}

      {/* Loaded CSV Controls & Preview — shown ONLY after a CSV is loaded */}
      {parsedCsv && (
        <>
          {/* Imported File Summary Bar */}
          <div className="bg-white dark:bg-zinc-900/70 rounded-xl border border-zinc-200 dark:border-zinc-800/80 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-600 dark:text-zinc-300">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                {fileName}
              </span>
              <span className="text-zinc-400">·</span>
              <span className="tabular-nums">
                {parsedCsv.rows.length.toLocaleString()} rows
              </span>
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

            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => {
                setLocalError("");
                onClearCsv();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700/80 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>Change CSV</span>
            </button>
          </div>

          {displayError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{displayError}</span>
            </div>
          )}

          {/* Feedback Column Selection + Run Analysis Card */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white dark:bg-zinc-900/70 rounded-xl border border-zinc-200 dark:border-zinc-800/80 p-6 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Select Feedback Column
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Choose the column containing the customer feedback text to
                  analyze.
                </p>
              </div>

              <div>
                <label
                  htmlFor="feedback-column-select"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Feedback Text Column <span className="text-rose-500">*</span>
                </label>
                <select
                  id="feedback-column-select"
                  disabled={isAnalyzing}
                  value={mapping.feedbackColumn}
                  onChange={(e) =>
                    onMappingChange({
                      feedbackColumn: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800/90 px-3 py-2.5 text-sm text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                >
                  <option value="">-- Select column --</option>
                  {parsedCsv.headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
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
                    {extractionPreview.records.length.toLocaleString()}
                  </strong>{" "}
                  extracted feedback record(s)
                  {extractionPreview.skippedEmptyFeedback > 0 &&
                    ` (${extractionPreview.skippedEmptyFeedback} row(s) with blank feedback skipped)`}
                  .
                </div>
              )}
            </div>

            {/* Zia Run Card with Analysis Animation */}
            <div className="bg-white dark:bg-zinc-900/70 rounded-xl border border-zinc-200 dark:border-zinc-800/80 p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-indigo-500" />
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    Zia Text Analytics
                  </h2>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Classifies sentiment, confidence scores, and key themes, then
                  redirects to your full report.
                </p>
              </div>

              {isAnalyzing ? (
                <div className="space-y-3 rounded-xl bg-indigo-500/5 border border-indigo-500/20 p-4">
                  <div className="flex items-center gap-3">
                    <div className="relative flex h-9 w-9 shrink-0 items-center justify-center">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400/40" />
                      <span className="relative inline-flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-white">
                        <Loader2 className="h-4 w-4 animate-spin" />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white">
                        Generating Report...
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {analysisProgress && analysisProgress.totalChunks > 1
                          ? `Chunks ${analysisProgress.completedChunks} / ${analysisProgress.totalChunks}`
                          : "Running Zia Text Analytics..."}
                      </div>
                    </div>
                    {analysisProgress && (
                      <span className="text-xs font-mono font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                        {analysisProgress.totalRecords > 0
                          ? `${Math.round(
                              (analysisProgress.processedRecords /
                                analysisProgress.totalRecords) *
                                100
                            )}%`
                          : "…"}
                      </span>
                    )}
                  </div>

                  <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      style={{
                        width: `${
                          analysisProgress && analysisProgress.totalRecords > 0
                            ? Math.max(
                                8,
                                Math.round(
                                  (analysisProgress.processedRecords /
                                    analysisProgress.totalRecords) *
                                    100
                                )
                              )
                            : 35
                        }%`,
                      }}
                      className={`h-full bg-gradient-to-r from-indigo-500 to-violet-500 rounded-full transition-all duration-300 ${
                        !analysisProgress || analysisProgress.totalChunks === 1
                          ? "animate-pulse"
                          : ""
                      }`}
                    />
                  </div>

                  {analysisProgress && (
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                      <span>
                        {analysisProgress.processedRecords.toLocaleString()} /{" "}
                        {analysisProgress.totalRecords.toLocaleString()} unique
                      </span>
                      {formatEta(analysisProgress.etaSeconds) && (
                        <span>{formatEta(analysisProgress.etaSeconds)}</span>
                      )}
                    </div>
                  )}

                  {analysisProgress && analysisProgress.totalChunks > 1 && (
                    <button
                      type="button"
                      onClick={onStopAnalysis}
                      className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-medium transition-colors cursor-pointer"
                    >
                      <Square className="h-3 w-3 fill-current" />
                      <span>
                        {analysisProgress.processedRecords > 0
                          ? "Stop & View Partial Report"
                          : "Cancel"}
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
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-300 dark:disabled:bg-zinc-800 disabled:text-zinc-500 disabled:cursor-not-allowed text-white text-sm font-medium shadow-sm shadow-indigo-500/20 transition-all cursor-pointer"
                >
                  <Play className="h-4 w-4" />
                  <span>Run Analysis</span>
                </button>
              )}
            </div>
          </div>

          {/* Data Preview Table */}
          <div className="bg-white dark:bg-zinc-900/70 rounded-xl border border-zinc-200 dark:border-zinc-800/80 overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Imported CSV Preview (First{" "}
                  {Math.min(8, parsedCsv.rows.length)} of{" "}
                  {parsedCsv.rows.length.toLocaleString()} rows)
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
        </>
      )}
    </div>
  );
}
