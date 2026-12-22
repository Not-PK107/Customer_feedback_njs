"use client";

import { useState } from "react";
import {
  MessageSquareText,
  Sparkles,
  Play,
  Loader2,
  AlertCircle,
  Tags,
  ThumbsUp,
  AlertTriangle,
  Lightbulb,
  RotateCcw,
} from "lucide-react";

const SAMPLE_TEXTS = [
  {
    label: "Positive Sample",
    text: "Setup was super smooth and syncing across devices is instantaneous. Love the clean dashboard!",
  },
  {
    label: "Negative Sample",
    text: "The mobile app crashes whenever I try to export a PDF report, and support took 4 days to respond.",
  },
  {
    label: "Neutral / Mixed Sample",
    text: "Invoice downloads work fine, though it takes a few clicks to find past receipts in the billing portal.",
  },
];

const SENTIMENT_BADGE = {
  Positive:
    "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  Negative:
    "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
  Neutral:
    "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
};

export default function TextAnalysisView({
  isAnalyzing,
  errorMessage,
  result,
  onAnalyzeText,
  onClearResult,
}) {
  const [text, setText] = useState("");
  const [localError, setLocalError] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) {
      setLocalError("Please enter customer feedback text to analyze.");
      return;
    }
    setLocalError("");
    onAnalyzeText({ text: trimmed });
  };

  const applySample = (sample) => {
    setText(sample.text);
    setLocalError("");
  };

  const handleReset = () => {
    setText("");
    setLocalError("");
    onClearResult();
  };

  const displayError = localError || errorMessage;
  const primaryRecord = result?.records?.[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Input Form */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-6 bg-white dark:bg-zinc-900/70 rounded-xl border border-zinc-200 dark:border-zinc-800/80 p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquareText className="h-4 w-4 text-indigo-500" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Enter Customer Feedback
            </h2>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-zinc-400 dark:text-zinc-500">
            {text.length.toLocaleString()} chars
          </span>
        </div>

        {/* Sample Chips */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Try sample:
          </span>
          {SAMPLE_TEXTS.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => applySample(sample)}
              className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50 dark:bg-zinc-800/70 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
            >
              {sample.label}
            </button>
          ))}
        </div>

        <div>
          <label
            htmlFor="quick-feedback-input"
            className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
          >
            Feedback Text <span className="text-rose-500">*</span>
          </label>
          <textarea
            id="quick-feedback-input"
            rows={6}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste or type a customer review, support ticket, or survey response..."
            className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950/60 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
          />
        </div>

        <div className="rounded-lg border border-indigo-500/25 bg-indigo-500/10 px-3 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-300">
          Engine: Zoho Catalyst Zia Text Analytics
        </div>

        {displayError && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{displayError}</span>
          </div>
        )}

        <div className="flex items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={isAnalyzing || !text.trim()}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-300 dark:disabled:bg-zinc-800 disabled:text-zinc-500 disabled:cursor-not-allowed text-white text-sm font-medium shadow-sm shadow-indigo-500/20 transition-colors cursor-pointer"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Analyzing...</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                <span>Analyze Text</span>
              </>
            )}
          </button>

          {(text || result) && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700/80 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </form>

      {/* Right: Live Result Panel */}
      <div className="lg:col-span-6 bg-white dark:bg-zinc-900/70 rounded-xl border border-zinc-200 dark:border-zinc-800/80 p-6 flex flex-col justify-between">
        {!result ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-12">
            <div className="h-12 w-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4">
              <Sparkles className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Instant Sentiment &amp; Insights
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 max-w-sm leading-relaxed">
              Type or paste feedback on the left and click{" "}
              <strong>Analyze Text</strong> to classify sentiment, confidence,
              themes, and suggestions.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Header & Sentiment */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-100 dark:border-zinc-800/80">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-xs font-semibold border border-indigo-500/25">
                <Sparkles className="h-3.5 w-3.5" />
                {result.model.name}
              </span>

              {primaryRecord && (
                <div className="flex items-center gap-3">
                  <span
                    className={`inline-flex px-3 py-1 rounded-full text-xs font-semibold border ${
                      SENTIMENT_BADGE[primaryRecord.sentiment] ||
                      SENTIMENT_BADGE.Neutral
                    }`}
                  >
                    {primaryRecord.sentiment}
                  </span>
                  {typeof primaryRecord.confidence === "number" && (
                    <span className="text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                      {(primaryRecord.confidence * 100).toFixed(1)}% confidence
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Confidence Bar */}
            {typeof primaryRecord?.confidence === "number" && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span>Confidence Score</span>
                  <span className="font-mono tabular-nums">
                    {(primaryRecord.confidence * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    style={{
                      width: `${Math.round(primaryRecord.confidence * 100)}%`,
                    }}
                    className="h-full bg-indigo-500 rounded-full transition-all duration-300"
                  />
                </div>
              </div>
            )}

            {/* Summary */}
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-1.5">
                Analysis Summary
              </h4>
              <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                {result.insights?.summary || "No summary returned."}
              </p>
            </div>

            {/* Themes / Keywords */}
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <Tags className="h-3.5 w-3.5 text-indigo-500" />
                <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">
                  Extracted Themes / Keywords
                </h4>
              </div>
              {result.insights?.commonThemes?.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {result.insights.commonThemes.map((theme, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium border border-zinc-200 dark:border-zinc-700/80"
                    >
                      {theme}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-400 dark:text-zinc-500">
                  No themes extracted.
                </p>
              )}
            </div>

            {/* Positive / Complaints / Suggestions */}
            <div className="grid grid-cols-1 gap-3 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
              {result.insights?.positiveAspects?.length > 0 && (
                <div className="rounded-lg bg-emerald-500/5 border border-emerald-500/20 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                    <ThumbsUp className="h-3.5 w-3.5" />
                    <span>Positive Aspects</span>
                  </div>
                  <ul className="text-xs text-zinc-700 dark:text-zinc-300 space-y-1 list-disc pl-4">
                    {result.insights.positiveAspects.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {result.insights?.recurringComplaints?.length > 0 && (
                <div className="rounded-lg bg-rose-500/5 border border-rose-500/20 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400 mb-1">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>Complaints / Issues</span>
                  </div>
                  <ul className="text-xs text-zinc-700 dark:text-zinc-300 space-y-1 list-disc pl-4">
                    {result.insights.recurringComplaints.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {result.insights?.customerSuggestions?.length > 0 && (
                <div className="rounded-lg bg-amber-500/5 border border-amber-500/20 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400 mb-1">
                    <Lightbulb className="h-3.5 w-3.5" />
                    <span>Customer Suggestions</span>
                  </div>
                  <ul className="text-xs text-zinc-700 dark:text-zinc-300 space-y-1 list-disc pl-4">
                    {result.insights.customerSuggestions.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
