"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Moon, Sun, Sparkles, UploadCloud } from "lucide-react";
import OverviewView from "@/components/OverviewView";
import ResultsView from "@/components/ResultsView";

const REPORT_STORAGE_KEY = "feedback-analyzer-report";

export default function ReportPage() {
  const router = useRouter();
  const [report, setReport] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [theme, setTheme] = useState("dark");

  useEffect(() => {
    const savedTheme =
      typeof window !== "undefined"
        ? window.localStorage.getItem("feedback-analyzer-theme")
        : null;
    const initial = savedTheme === "light" ? "light" : "dark";
    document.documentElement.classList.toggle("dark", initial === "dark");

    let parsedReport = null;
    try {
      const raw = window.sessionStorage.getItem(REPORT_STORAGE_KEY);
      if (raw) {
        parsedReport = JSON.parse(raw);
      }
    } catch {
      parsedReport = null;
    }

    Promise.resolve().then(() => {
      if (initial !== "dark") setTheme(initial);
      setReport(parsedReport);
      setLoaded(true);
    });
  }, []);

  const handleToggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      window.localStorage.setItem("feedback-analyzer-theme", next);
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 transition-colors">
      <header className="sticky top-0 z-20 backdrop-blur-md bg-white/85 dark:bg-zinc-950/85 border-b border-zinc-200 dark:border-zinc-800/80 px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.push("/")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Import CSV</span>
          </button>

          <div>
            <div className="flex items-center gap-2 text-[11px] text-zinc-400 dark:text-zinc-500 font-medium">
              <span>Feedback Analyzer</span>
              <span>/</span>
              <span className="text-zinc-700 dark:text-zinc-300">
                Detailed Report
              </span>
            </div>
            <h1 className="text-base font-semibold text-zinc-900 dark:text-white tracking-tight">
              {report?.fileName
                ? `Analysis Report — ${report.fileName}`
                : "Analysis Report"}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-xs font-medium border border-indigo-500/25">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Zia Text Analytics</span>
          </div>

          <button
            type="button"
            onClick={handleToggleTheme}
            role="switch"
            aria-checked={theme === "dark"}
            aria-label="Toggle dark mode"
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
        </div>
      </header>

      <main className="p-6 max-w-7xl w-full mx-auto space-y-8">
        {!loaded ? null : !report?.result ? (
          <div className="bg-white dark:bg-zinc-900/70 rounded-2xl border border-zinc-200 dark:border-zinc-800/80 p-10 text-center max-w-xl mx-auto mt-12">
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">
              No Report Found
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-2">
              Import a CSV file and run analysis to generate a detailed report.
            </p>
            <button
              type="button"
              onClick={() => router.push("/")}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium cursor-pointer"
            >
              <UploadCloud className="h-4 w-4" />
              <span>Go to Import CSV</span>
            </button>
          </div>
        ) : (
          <>
            <section className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Executive Overview
                </h2>
              </div>
              <OverviewView
                analysisResult={report.result}
                onGoToUpload={() => router.push("/")}
                onGoToResults={() => {
                  document
                    .getElementById("detailed-records-section")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
              />
            </section>

            <section
              id="detailed-records-section"
              className="pt-6 border-t border-zinc-200 dark:border-zinc-800/80 space-y-4"
            >
              <div>
                <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Detailed Analysis &amp; Records
                </h2>
              </div>
              <ResultsView
                analysisResult={report.result}
                onGoToUpload={() => router.push("/")}
              />
            </section>
          </>
        )}
      </main>
    </div>
  );
}
