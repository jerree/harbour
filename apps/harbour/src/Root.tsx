import { useEffect, useState } from "react";
import { ThemeToggle } from "@harbour/ui";
import { GuardianApp } from "./App.js";
import { Arena } from "./Arena.js";
import "./root.css";

type Mode = "guardian" | "arena";

function initialMode(): Mode {
  if (typeof window === "undefined") return "guardian";
  return new URLSearchParams(window.location.search).get("mode") === "arena"
    ? "arena"
    : "guardian";
}

function HarbourMark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3.2 5.7 5.7v5c0 4.3 2.6 7.5 6.3 9.1 3.7-1.6 6.3-4.8 6.3-9.1v-5L12 3.2Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="m9.1 11.8 2 2 3.8-4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Root() {
  const [mode, setMode] = useState<Mode>(initialMode);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (mode === "arena") url.searchParams.set("mode", "arena");
    else url.searchParams.delete("mode");
    window.history.replaceState({}, "", url);
    document.title =
      mode === "arena"
        ? "Harbour — Scam Arena"
        : "Harbour — Scam Shield";
  }, [mode]);

  return (
    <div className="harbour-shell">
      <header className="app-bar">
        <div className="app-bar__brand">
          <span className="app-bar__mark">
            <HarbourMark />
          </span>
          <span className="app-bar__brand-copy">
            <strong>Harbour</strong>
            <span>Scam Shield</span>
          </span>
        </div>

        <div className="app-bar__tabs" role="tablist" aria-label="Harbour mode">
          <button
            id="tab-guardian"
            type="button"
            role="tab"
            aria-selected={mode === "guardian"}
            aria-controls="mode-panel"
            className={
              mode === "guardian"
                ? "app-tab app-tab--active"
                : "app-tab"
            }
            onClick={() => setMode("guardian")}
          >
            Guardian
          </button>
          <button
            id="tab-arena"
            type="button"
            role="tab"
            aria-selected={mode === "arena"}
            aria-controls="mode-panel"
            className={mode === "arena" ? "app-tab app-tab--active" : "app-tab"}
            onClick={() => setMode("arena")}
          >
            Scam Arena
          </button>
        </div>

        <div className="app-bar__actions">
          <span className="app-bar__badge">
            <span className="app-bar__badge-dot" />
            Simulated demo
          </span>
          <ThemeToggle />
        </div>
      </header>

      <div
        id="mode-panel"
        className="app-body"
        role="tabpanel"
        aria-labelledby={mode === "guardian" ? "tab-guardian" : "tab-arena"}
      >
        {mode === "guardian" ? <GuardianApp /> : <Arena />}
      </div>
    </div>
  );
}
