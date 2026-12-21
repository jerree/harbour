import { useEffect, useState } from "react";

type Theme = "light" | "dark";

function readTheme(): Theme {
  if (typeof document !== "undefined") {
    const set = document.documentElement.dataset.theme;
    if (set === "light" || set === "dark") return set;
  }
  return "light";
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(readTheme);
  const next: Theme = theme === "dark" ? "light" : "dark";

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try {
      window.localStorage.setItem("harbour-theme", theme);
    } catch {
      // Storage can be unavailable in private or embedded contexts.
    }
  }, [theme]);

  useEffect(() => {
    function onThemeChange(event: Event) {
      const detail = (event as CustomEvent<Theme>).detail;
      if (detail === "light" || detail === "dark") setTheme(detail);
    }
    window.addEventListener("harbour-theme", onThemeChange);
    return () => window.removeEventListener("harbour-theme", onThemeChange);
  }, []);

  return (
    <button
      type="button"
      className="harbour-theme-toggle"
      onClick={() => setTheme(next)}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
    >
      <span className="harbour-theme-toggle__icon" aria-hidden="true">
        {next === "dark" ? (
          <svg viewBox="0 0 24 24" fill="none">
            <path
              d="M20.2 14.2A8.4 8.4 0 0 1 9.8 3.8 8.4 8.4 0 1 0 20.2 14.2Z"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none">
            <circle
              cx="12"
              cy="12"
              r="4"
              stroke="currentColor"
              strokeWidth="1.7"
            />
            <path
              d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </svg>
        )}
      </span>
      <span className="harbour-theme-toggle__label">{next === "dark" ? "Dark" : "Light"}</span>
    </button>
  );
}
