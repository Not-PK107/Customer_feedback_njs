"use client";

import {
  MessageSquareText,
  Smile,
  Frown,
  Meh,
  Sparkles,
  UploadCloud,
  ArrowRight,
  Tags,
  Gauge,
} from "lucide-react";

function SentimentDonut({ positivePct, neutralPct, negativePct, total }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  const posLen = (positivePct / 100) * circumference;
  const neuLen = (neutralPct / 100) * circumference;
  const negLen = (negativePct / 100) * circumference;

  return (
    <div className="relative h-36 w-36 shrink-0 flex items-center justify-center">
      <svg
        viewBox="0 0 132 132"
        className="h-full w-full -rotate-90"
        aria-label="Sentiment distribution chart"
      >
        <circle
          cx="66"
          cy="66"
          r={radius}
          fill="transparent"
          stroke="currentColor"
          strokeWidth="14"
          className="text-zinc-200 dark:text-zinc-800"
        />
        {positivePct > 0 && (
          <circle
            cx="66"
            cy="66"
            r={radius}
            fill="transparent"
            stroke="#10b981"
            strokeWidth="14"
            strokeDasharray={`${posLen} ${circumference}`}
            strokeDashoffset={0}
          />
        )}
        {neutralPct > 0 && (
          <circle
            cx="66"
            cy="66"
            r={radius}
            fill="transparent"
            stroke="#f59e0b"
            strokeWidth="14"
            strokeDasharray={`${neuLen} ${circumference}`}
            strokeDashoffset={-posLen}
          />
        )}
        {negativePct > 0 && (
          <circle
            cx="66"
            cy="66"
            r={radius}
            fill="transparent"
            stroke="#f43f5e"
            strokeWidth="14"
            strokeDasharray={`${negLen} ${circumference}`}
            strokeDashoffset={-(posLen + neuLen)}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xl font-bold tabular-nums text-zinc-900 dark:text-white">
          {total}
        </span>
        <span className="text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          Records
        </span>
      </div>
    </div>
  );
}

export default function OverviewView({
  analysisResult,
  onGoToUpload,
  onGoToResults,
}) {
  if (!analysisResult) {
    return (
      <div className="relative overflow-hidden bg-white dark:bg-zinc-900/70 rounded-2xl border border-zinc-200 dark:border-zinc-800/80 p-10 text-center max-w-2xl mx-auto mt-10 shadow-sm">
        <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-violet-500/20 border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-5">
          <UploadCloud className="h-7 w-7" />
        </div>
        <h2 className="text-xl font-semibold text-zinc-900 dark:text-white tracking-tight">
          Ready to Analyze Customer Feedback
        </h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-2.5 max-w-md mx-auto leading-relaxed">
          Upload a CSV file, map your feedback column, and run sentiment &amp;
          keyword extraction using <strong>Zia Text Analytics</strong>.
        </p>
        <button
          type="button"
          onClick={onGoToUpload}
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium shadow-sm shadow-indigo-500/25 transition-colors cursor-pointer"
        >
          <span>Upload Feedback CSV</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    );
  }

  const { metrics, insights, model, batchInfo } = analysisResult;

  const kpis = [
    {
      label: "Total Analysed",
      value: metrics.totalAnalyzed.toLocaleString(),
      sub: `Overall tone: ${metrics.overallSentiment}`,
      icon: MessageSquareText,
      accent: "border-t-indigo-500",
      iconTone:
        "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/25",
    },
    {
      label: "Positive Share",
      value: `${metrics.positivePercentage}%`,
      sub: `${metrics.positiveCount} positive record${metrics.positiveCount === 1 ? "" : "s"}`,
      icon: Smile,
      accent: "border-t-emerald-500",
      iconTone:
        "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
    },
    {
      label: "Negative Share",
      value: `${metrics.negativePercentage}%`,
      sub: `${metrics.negativeCount} negative record${metrics.negativeCount === 1 ? "" : "s"}`,
      icon: Frown,
      accent: "border-t-rose-500",
      iconTone:
        "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25",
    },
    {
      label: "Neutral Share",
      value: `${metrics.neutralPercentage}%`,
      sub: `${metrics.neutralCount} neutral record${metrics.neutralCount === 1 ? "" : "s"}`,
      icon: Meh,
      accent: "border-t-amber-500",
      iconTone:
        "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Model Attribution Strip */}
      <div className="bg-white dark:bg-zinc-900/70 rounded-xl border border-zinc-200 dark:border-zinc-800/80 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-xs font-semibold border border-indigo-500/25">
            <Sparkles className="h-3.5 w-3.5" />
            {model.name}
          </span>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {model.provider} · {batchInfo?.batchSizeInfo}
          </span>
        </div>
        <button
          type="button"
          onClick={onGoToResults}
          className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 inline-flex items-center gap-1 cursor-pointer"
        >
          <span>Explore All Records</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className={`bg-white dark:bg-zinc-900/70 rounded-xl border border-zinc-200 dark:border-zinc-800/80 border-t-2 ${kpi.accent} p-5`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {kpi.label}
                </span>
                <span
                  className={`h-8 w-8 rounded-lg border flex items-center justify-center ${kpi.iconTone}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 text-2xl font-bold tabular-nums text-zinc-900 dark:text-white">
                {kpi.value}
              </div>
              <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {kpi.sub}
              </div>
            </div>
          );
        })}
      </div>

      {/* Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Sentiment Chart + Summary */}
        <div className="lg:col-span-2 bg-white dark:bg-zinc-900/70 rounded-xl border border-zinc-200 dark:border-zinc-800/80 p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                Sentiment Breakdown
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Computed directly from {metrics.totalAnalyzed} analyzed records
              </p>
            </div>
            {metrics.averageConfidence !== null && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                <Gauge className="h-3.5 w-3.5 text-indigo-500" />
                Avg Confidence:{" "}
                <strong className="tabular-nums">
                  {(metrics.averageConfidence * 100).toFixed(1)}%
                </strong>
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-8">
            <SentimentDonut
              positivePct={metrics.positivePercentage}
              neutralPct={metrics.neutralPercentage}
              negativePct={metrics.negativePercentage}
              total={metrics.totalAnalyzed}
            />

            <div className="flex-1 w-full space-y-3.5">
              {[
                {
                  label: "Positive",
                  pct: metrics.positivePercentage,
                  count: metrics.positiveCount,
                  bar: "bg-emerald-500",
                },
                {
                  label: "Neutral",
                  pct: metrics.neutralPercentage,
                  count: metrics.neutralCount,
                  bar: "bg-amber-500",
                },
                {
                  label: "Negative",
                  pct: metrics.negativePercentage,
                  count: metrics.negativeCount,
                  bar: "bg-rose-500",
                },
              ].map((row) => (
                <div key={row.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      {row.label}
                    </span>
                    <span className="tabular-nums text-zinc-500 dark:text-zinc-400">
                      {row.count} ({row.pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      style={{ width: `${row.pct}%` }}
                      className={`h-full ${row.bar} rounded-full transition-all duration-500`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-5 border-t border-zinc-100 dark:border-zinc-800/80">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-2">
              Executive Summary
            </h4>
            <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
              {insights.summary ||
                "No summary text was returned by the selected model."}
            </p>
          </div>
        </div>

        {/* Common Themes Card */}
        <div className="bg-white dark:bg-zinc-900/70 rounded-xl border border-zinc-200 dark:border-zinc-800/80 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <Tags className="h-4 w-4 text-indigo-500" />
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                Common Feedback Themes
              </h3>
            </div>
            {insights.commonThemes && insights.commonThemes.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {insights.commonThemes.map((theme, idx) => (
                  <span
                    key={`${theme}-${idx}`}
                    className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/90 text-zinc-700 dark:text-zinc-200 text-xs font-medium border border-zinc-200 dark:border-zinc-700/80"
                  >
                    {theme}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                No keywords or themes were extracted for this dataset.
              </p>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-zinc-100 dark:border-zinc-800/80 text-[11px] text-zinc-500 dark:text-zinc-400">
            Analyzed at {new Date(analysisResult.analyzedAt).toLocaleString()}
          </div>
        </div>
      </div>
    </div>
  );
}
