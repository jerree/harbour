import { useRef, useEffect } from "react";

// ---------------------------------------------------------------------------
// Transcript
//
// Full-width turn rows with a 2px left rule: no bubbles, no alignment.
// Caller text is 18px, agent text 16px, both in the body font. The agent row's
// rule uses the channel accent. Auto-scrolls to the newest turn or interim text.
// ARIA contract (aria-live, aria-relevant, aria-atomic) unchanged.
//
// interimText — optional live caller speech before it finalises.
//   Rendered as a dimmed caller turn with a blinking caret, aria-hidden so
//   the screen reader does not announce partial words.
//   The waiting state is only shown when there are no turns AND no interim
//   text.
// ---------------------------------------------------------------------------

export interface TranscriptTurn {
  role: "caller" | "agent";
  text: string;
}

export interface TranscriptProps {
  turns: TranscriptTurn[];
  /** Live interim speech — rendered dimmed, never announced via aria-live. */
  interimText?: string;
  /** Optional per-mode labels. Defaults to CALLER / AGENT. */
  labels?: Partial<Record<TranscriptTurn["role"], string>>;
}

const DEFAULT_LABEL: Record<TranscriptTurn["role"], string> = {
  caller: "Caller",
  agent: "Agent",
};

export function Transcript({ turns, interimText, labels }: TranscriptProps) {
  const roleLabel = (role: TranscriptTurn["role"]) => labels?.[role] ?? DEFAULT_LABEL[role];
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    bottomRef.current?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "nearest",
    });
  }, [turns, interimText]);

  const hasInterim = typeof interimText === "string" && interimText.length > 0;
  const isEmpty = turns.length === 0 && !hasInterim;

  return (
    <section
      className="harbour-transcript"
      aria-label="Call transcript"
      aria-live="polite"
      aria-relevant="additions"
      aria-atomic="false"
    >
      {isEmpty ? (
        <p className="harbour-transcript__empty">
          Waiting for the caller’s first line.
        </p>
      ) : (
        <>
          {turns.map((turn, i) => (
            <div
              key={i}
              className={`harbour-transcript__turn harbour-transcript__turn--${turn.role}`}
            >
              <span className="harbour-transcript__label">{roleLabel(turn.role)}</span>
              <p className="harbour-transcript__bubble">{turn.text}</p>
            </div>
          ))}

          {/* Interim caller speech — not announced by screen readers */}
          {hasInterim && (
            <div
              className="harbour-transcript__turn harbour-transcript__turn--caller harbour-transcript__turn--interim"
              aria-hidden="true"
            >
              <span className="harbour-transcript__label">{roleLabel("caller")}</span>
              <p className="harbour-transcript__bubble harbour-transcript__bubble--interim">
                {interimText}
                <span className="harbour-transcript__caret" />
              </p>
            </div>
          )}

          {/* Scroll anchor */}
          <div ref={bottomRef} aria-hidden="true" />
        </>
      )}
    </section>
  );
}
