"use client";

import { Cpu, FileSpreadsheet, Moon, Sun, UploadCloud } from "lucide-react";

const TITLES = {
  upload: {
    title: "Feedback Upload & Overview",
    subtitle:
      "Validate CSVs, map columns, and view sentiment distribution & executive summary",
  },
  text: {
    title: "Quick Text Analysis",
    subtitle: "Analyze individual customer feedback text in real time with Zia",
  },
  results: {
    title: "Analysis Results",
    subtitle: "Per-record sentiment classifications, confidence scores, and action items",
  },
};

export default function TopBar({
  activeTab,
  analysisResult,
  fileName,
  theme = "dark",
  onToggleTheme,
  onGoToUpload,
}) {
  const meta = TITLES[activeTab] || TITLES.upload;
  const activeModelLabel =
    analysisResult?.model?.name || "Zia Text Analytics";

  return (
    <header className="sticky top-0 z-20 backdrop-blur-md bg-white/85 dark:bg-zinc-950/85 border-b border-zinc-200 dark:border-zinc-800/80 px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 transition-colors">
      <div>
        <div className="flex items-center gap-2 text-[11px] text-zinc-400 dark:text-zinc-500 font-medium mb-0.5">
          <span>Feedback Analyzer</span>
          <span>/</span>
          <span className="text-zinc-700 dark:text-zinc-300">{meta.title}</span>
        </div>
        <h1 className="text-base font-semibold text-zinc-900 dark:text-white tracking-tight">
          {meta.title}
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 hidden sm:block">
          {meta.subtitle}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {fileName && activeTab !== "text" && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 text-xs font-medium border border-zinc-200 dark:border-zinc-800">
            <FileSpreadsheet className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
            <span className="max-w-[150px] truncate">{fileName}</span>
          </div>
        )}

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-xs font-medium border border-indigo-500/25">
          <Cpu className="h-3.5 w-3.5" />
          <span>{activeModelLabel}</span>
        </div>

        {/* Sleek Dark / Light Switch */}
        <button
          type="button"
          onClick={onToggleTheme}
          role="switch"
          aria-checked={theme === "dark"}
          aria-label="Toggle dark mode"
          title={
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
          className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-xs font-medium transition-colors cursor-pointer"
        >
          {theme === "dark" ? (
            <Moon className="h-3.5 w-3.5 text-indigo-400" />
          ) : (
            <Sun className="h-3.5 w-3.5 text-amber-500" />
          )}
          <span className="hidden sm:inline">
            {theme === "dark" ? "Dark" : "Light"}
          </span>
        </button>

        {activeTab !== "upload" && (
          <button
            type="button"
            onClick={onGoToUpload}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium shadow-xs shadow-indigo-500/20 transition-colors cursor-pointer"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            <span>Upload CSV</span>
          </button>
        )}
      </div>
    </header>
  );
}
