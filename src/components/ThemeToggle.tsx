"use client";

import { useEffect, useState } from "react";

type Theme = "dark" | "light";

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    const stored = window.localStorage.getItem("ww-theme");
    const next: Theme = stored === "light" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
  }, []);

  function toggleTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    window.localStorage.setItem("ww-theme", next);
    setTheme(next);
  }

  const nextTheme = theme === "dark" ? "Light" : "Dark";

  return <button className="themeToggle" type="button" onClick={toggleTheme} aria-label={`Switch to ${nextTheme.toLowerCase()} theme`} aria-pressed={theme === "light"}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={theme === "dark" ? "M12 3v2m0 14v2m9-9h-2M5 12H3m15.36-6.36-1.42 1.42M7.05 16.95l-1.41 1.41m12.72 0-1.42-1.41M7.05 7.05 5.64 5.64M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0" : "M20.6 15.8A8.2 8.2 0 0 1 8.2 3.4 8.2 8.2 0 1 0 20.6 15.8Z"} /></svg><span>{nextTheme}</span></button>;
}
