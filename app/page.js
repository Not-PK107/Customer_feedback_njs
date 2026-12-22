"use client";

import { useEffect, useRef, useState } from "react";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import OverviewView from "@/components/OverviewView";
import UploadView from "@/components/UploadView";
import TextAnalysisView from "@/components/TextAnalysisView";
import ResultsView from "@/components/ResultsView";
import { createFixedBatches } from "@/lib/csv/batcher";
import { deduplicateFeedbackRecords } from "@/lib/csv/dedupe";
import {
  buildNormalizedAnalysisResult,
  buildZiaInsightsSummary,
} from "@/lib/ai/types";

const PARALLEL_CONCURRENCY = 4;
const ZIA_CHUNK_SIZE = 40;

function mergeZiaChunkResults(records, totalBatches, warnings) {
  const insights = buildZiaInsightsSummary(records);

  return buildNormalizedAnalysisResult({
    modelId: "zia",
    records,
    commonThemes: insights.commonThemes,
    recurringComplaints: insights.recurringComplaints,
    positiveAspects: insights.positiveAspects,
    customerSuggestions: insights.customerSuggestions,
    summary: insights.summary,
    batchInfo: {
      totalBatches,
      batchSizeInfo: `${totalBatches} Zia Text Analytics batch(es) across ${records.length.toLocaleString()} records`,
    },
    warnings: warnings.slice(0, 10),
  });
}

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState("upload");
  const [parsedCsv, setParsedCsv] = useState(null);
  const [fileName, setFileName] = useState("");
  const [mapping, setMapping] = useState({
    feedbackColumn: "",
    productColumn: "",
    ratingColumn: "",
    dateColumn: "",
  });
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [analysisResult, setAnalysisResult] = useState(null);
  const [isAnalyzingText, setIsAnalyzingText] = useState(false);
  const [textError, setTextError] = useState("");
  const [textAnalysisResult, setTextAnalysisResult] = useState(null);
  const [healthData, setHealthData] = useState(null);
  const [theme, setTheme] = useState("dark");

  const stopRequestedRef = useRef(false);
  const activeControllersRef = useRef(new Set());

  useEffect(() => {
    const saved =
      typeof window !== "undefined"
        ? window.localStorage.getItem("feedback-analyzer-theme")
        : null;
    const initial = saved === "light" ? "light" : "dark";
    document.documentElement.classList.toggle("dark", initial === "dark");
    if (initial !== "dark") {
      Promise.resolve().then(() => setTheme(initial));
    }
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

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json) {
          setHealthData(json);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleCsvLoaded = ({ fileName: name, parsed }) => {
    setFileName(name);
    setParsedCsv(parsed);
    setMapping(
      parsed.suggestedMapping || {
        feedbackColumn: parsed.headers[0] || "",
        productColumn: "",
        ratingColumn: "",
        dateColumn: "",
      }
    );
    setErrorMessage("");
  };

  const handleRunTextAnalysis = async ({ text }) => {
    setIsAnalyzingText(true);
    setTextError("");
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelId: "zia",
          records: [
            {
              id: "text-1",
              rowNumber: 1,
              text,
              product: null,
              rating: null,
              date: null,
            },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(
          json?.error || "Text analysis failed. Check your server configuration."
        );
      }
      setTextAnalysisResult(json.result);
    } catch (err) {
      setTextError(err?.message || "Unexpected error analyzing text.");
    } finally {
      setIsAnalyzingText(false);
    }
  };

  const handleStopAnalysis = () => {
    stopRequestedRef.current = true;
    for (const controller of activeControllersRef.current) {
      controller.abort();
    }
    activeControllersRef.current.clear();
  };

  const handleRunAnalysis = async (records) => {
    setIsAnalyzing(true);
    setErrorMessage("");
    stopRequestedRef.current = false;
    activeControllersRef.current.clear();

    const dedupe = deduplicateFeedbackRecords(records);
    const workRecords = dedupe.uniqueRecords;
    const duplicatesSaved = dedupe.duplicatesSaved;

    const chunks = createFixedBatches(workRecords, ZIA_CHUNK_SIZE);
    const startedAt = Date.now();

    setAnalysisProgress({
      completedChunks: 0,
      totalChunks: chunks.length,
      processedRecords: 0,
      totalRecords: workRecords.length,
      duplicatesSaved,
      etaSeconds: null,
    });

    const chunkResults = new Array(chunks.length);
    const allWarnings = [];
    let completedChunks = 0;
    let processedWorkRecords = 0;
    let firstFatalError = null;

    if (duplicatesSaved > 0) {
      allWarnings.push(
        `Deduplicated ${duplicatesSaved.toLocaleString()} exact duplicate feedback row(s) before inference (all ${records.length.toLocaleString()} original rows preserved in metrics & table).`
      );
    }

    try {
      if (chunks.length === 1) {
        const controller = new AbortController();
        activeControllersRef.current.add(controller);

        const res = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            modelId: "zia",
            records: workRecords,
          }),
          signal: controller.signal,
        });
        activeControllersRef.current.delete(controller);

        const json = await res.json();
        if (!res.ok || !json?.ok) {
          throw new Error(
            json?.error ||
              "Analysis failed. Please check your server configuration."
          );
        }

        let singleResult = json.result;
        if (duplicatesSaved > 0) {
          const expanded = dedupe.expand(singleResult.records || []);
          singleResult = mergeZiaChunkResults(
            expanded,
            singleResult.batchInfo?.totalBatches || 1,
            [...allWarnings, ...(singleResult.warnings || [])]
          );
        }

        setAnalysisResult(singleResult);
        return;
      }

      let nextChunkIndex = 0;
      const concurrency = Math.min(PARALLEL_CONCURRENCY, chunks.length);

      const worker = async () => {
        while (nextChunkIndex < chunks.length) {
          if (stopRequestedRef.current || firstFatalError) break;
          const idx = nextChunkIndex;
          nextChunkIndex += 1;

          const controller = new AbortController();
          activeControllersRef.current.add(controller);

          try {
            const res = await fetch("/api/analyze", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                modelId: "zia",
                records: chunks[idx],
              }),
              signal: controller.signal,
            });
            activeControllersRef.current.delete(controller);

            const json = await res.json();
            if (!res.ok || !json?.ok) {
              firstFatalError = new Error(
                `Chunk ${idx + 1}/${chunks.length} failed: ${
                  json?.error || "Unknown error"
                }`
              );
              handleStopAnalysis();
              break;
            }

            chunkResults[idx] = json.result;
            completedChunks += 1;
            processedWorkRecords += chunks[idx].length;

            const elapsedSec = (Date.now() - startedAt) / 1000;
            const rate = processedWorkRecords / Math.max(0.5, elapsedSec);
            const remaining = Math.max(
              0,
              workRecords.length - processedWorkRecords
            );
            const etaSeconds = rate > 0 ? Math.round(remaining / rate) : null;

            setAnalysisProgress({
              completedChunks,
              totalChunks: chunks.length,
              processedRecords: processedWorkRecords,
              totalRecords: workRecords.length,
              duplicatesSaved,
              etaSeconds,
            });
          } catch (fetchErr) {
            activeControllersRef.current.delete(controller);
            if (fetchErr?.name === "AbortError") {
              break;
            }
            firstFatalError = fetchErr;
            handleStopAnalysis();
            break;
          }
        }
      };

      await Promise.all(Array.from({ length: concurrency }, () => worker()));

      const completed = chunkResults.filter(Boolean);
      if (completed.length === 0) {
        if (firstFatalError) throw firstFatalError;
        if (stopRequestedRef.current) {
          setErrorMessage("Analysis was cancelled before any chunk completed.");
        }
        return;
      }

      const analyzedWorkRecords = completed.flatMap((c) => c.records || []);
      const totalModelBatches = completed.reduce(
        (sum, c) => sum + (c.batchInfo?.totalBatches || 1),
        0
      );
      for (const c of completed) {
        if (Array.isArray(c.warnings)) allWarnings.push(...c.warnings);
      }

      let finalRecords = analyzedWorkRecords;
      const completedIds = new Set(analyzedWorkRecords.map((r) => r.id));
      const allExpanded = dedupe.expand(analyzedWorkRecords);
      if (completed.length === chunks.length) {
        finalRecords = allExpanded;
      } else {
        const completedTexts = new Set(
          analyzedWorkRecords.map((r) =>
            r.text.trim().replace(/\s+/g, " ").toLowerCase()
          )
        );
        finalRecords = allExpanded.filter(
          (r) =>
            completedIds.has(r.id) ||
            completedTexts.has(
              r.text.trim().replace(/\s+/g, " ").toLowerCase()
            )
        );
      }

      if (firstFatalError) {
        allWarnings.unshift(
          `Partial results shown (${finalRecords.length.toLocaleString()} of ${records.length.toLocaleString()} records) — interrupted by error: ${firstFatalError.message}`
        );
        setErrorMessage(firstFatalError.message);
      } else if (
        stopRequestedRef.current &&
        completed.length < chunks.length
      ) {
        allWarnings.unshift(
          `Analysis stopped early by user after ${finalRecords.length.toLocaleString()} of ${records.length.toLocaleString()} records.`
        );
      }

      const finalResult = mergeZiaChunkResults(
        finalRecords,
        totalModelBatches,
        allWarnings
      );

      setAnalysisResult(finalResult);
    } catch (err) {
      setErrorMessage(err?.message || "Unexpected error running analysis.");
    } finally {
      activeControllersRef.current.clear();
      setIsAnalyzing(false);
      setAnalysisProgress(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50 dark:bg-zinc-950 transition-colors">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        hasResults={Boolean(analysisResult)}
        healthData={healthData}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeTab={activeTab}
          analysisResult={analysisResult}
          fileName={fileName}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onGoToUpload={() => setActiveTab("upload")}
        />

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
          {activeTab === "upload" && (
            <div className="space-y-8">
              <UploadView
                parsedCsv={parsedCsv}
                fileName={fileName}
                mapping={mapping}
                isAnalyzing={isAnalyzing}
                analysisProgress={analysisProgress}
                errorMessage={errorMessage}
                onCsvLoaded={handleCsvLoaded}
                onMappingChange={setMapping}
                onRunAnalysis={handleRunAnalysis}
                onStopAnalysis={handleStopAnalysis}
              />

              {analysisResult && (
                <section className="pt-4 border-t border-zinc-200 dark:border-zinc-800/80 space-y-4">
                  <div>
                    <h2 className="text-base font-semibold text-zinc-900 dark:text-white tracking-tight">
                      Analysis Overview
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Sentiment breakdown, common themes, and summary for the
                      analyzed dataset
                    </p>
                  </div>
                  <OverviewView
                    analysisResult={analysisResult}
                    onGoToUpload={() => setActiveTab("upload")}
                    onGoToResults={() => setActiveTab("results")}
                  />
                </section>
              )}
            </div>
          )}

          {activeTab === "text" && (
            <TextAnalysisView
              isAnalyzing={isAnalyzingText}
              errorMessage={textError}
              result={textAnalysisResult}
              onAnalyzeText={handleRunTextAnalysis}
              onClearResult={() => {
                setTextAnalysisResult(null);
                setTextError("");
              }}
            />
          )}

          {activeTab === "results" && (
            <ResultsView
              analysisResult={analysisResult}
              onGoToUpload={() => setActiveTab("upload")}
            />
          )}
        </main>
      </div>
    </div>
  );
}
