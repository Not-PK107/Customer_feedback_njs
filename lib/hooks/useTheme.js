"use client";

import { useEffect, useState } from "react";

const THEME_STORAGE_KEY = "feedback-analyzer-theme";

/**
 * Shared dark/light theme hook (defaults to dark theme).
 */
export function useTheme() {
  const [theme, setTheme] = useState("dark");

  useEffect(() => {
    const saved =
      typeof window !== "undefined"
        ? window.localStorage.getItem(THEME_STORAGE_KEY)
        : null;
    const initial = saved === "light" ? "light" : "dark";
    document.documentElement.classList.toggle("dark", initial === "dark");
    if (initial !== "dark") {
      Promise.resolve().then(() => setTheme(initial));
    }
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  return { theme, toggleTheme };
}
