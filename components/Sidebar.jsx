"use client";

import {
  UploadCloud,
  MessageSquareText,
  BarChart3,
  Sparkles,
  ChevronRight,
} from "lucide-react";

const WORKSPACE_ITEMS = [
  { id: "upload", label: "Feedback Upload", icon: UploadCloud },
  { id: "text", label: "Quick Text Analysis", icon: MessageSquareText },
  { id: "results", label: "Analysis Results", icon: BarChart3 },
];

export default function Sidebar({
  activeTab,
  onSelectTab,
  hasResults,
  healthData,
}) {
  const ziaReady = Boolean(healthData?.config?.ziaConfigured);

  const renderNavButton = (item) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectTab(item.id)}
        className={`group w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all cursor-pointer ${
          isActive
            ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 shadow-2xs"
            : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100 border border-transparent"
        }`}
      >
        <span className="flex items-center gap-2.5">
          <Icon
            className={`h-4 w-4 shrink-0 transition-colors ${
              isActive
                ? "text-indigo-600 dark:text-indigo-400"
                : "text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-700 dark:group-hover:text-zinc-300"
            }`}
          />
          <span>{item.label}</span>
        </span>
        {item.id === "results" && hasResults ? (
          <span className="h-2 w-2 rounded-full bg-emerald-500 ring-4 ring-emerald-500/20" />
        ) : (
          isActive && (
            <ChevronRight className="h-3.5 w-3.5 text-indigo-500/70" />
          )
        )}
      </button>
    );
  };

  return (
    <aside className="w-full md:w-64 shrink-0 bg-white dark:bg-zinc-950 border-b md:border-b-0 md:border-r border-zinc-200 dark:border-zinc-800/80 flex flex-col justify-between transition-colors">
      <div>
        {/* Brand Header */}
        <div className="px-5 py-5 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
            <Sparkles className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="font-semibold text-sm tracking-tight text-zinc-900 dark:text-white">
              Feedback Analyzer
            </div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Zia Text Analytics
            </div>
          </div>
        </div>

        {/* Navigation */}
        <div className="p-3.5">
          <div className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            Workspace
          </div>
          <nav className="space-y-1">
            {WORKSPACE_ITEMS.map(renderNavButton)}
          </nav>
        </div>
      </div>

      {/* Bottom Status Cards */}
      <div className="p-3.5 space-y-2.5 hidden md:block">
        <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800/80 space-y-2">
          <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
            Engine Readiness
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-zinc-500 dark:text-zinc-400">
              Zia Text Analytics
            </span>
            <span
              className={`inline-flex items-center gap-1 font-medium ${
                ziaReady
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-amber-600 dark:text-amber-400"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  ziaReady ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              {ziaReady ? "Ready" : "Setup"}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
