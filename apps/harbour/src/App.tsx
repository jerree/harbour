import { useState, useEffect, useRef } from "react";
import { createSession, polishReply, DEFAULT_GUARD } from "@harbour/engine";
import type { RiskLevel, Session, SessionReply } from "@harbour/engine";
import {
  PhoneFrame,
  Transcript,
  RiskMeter,
  AlertPanel,
  useVoiceCall,
} from "@harbour/ui";
import type { TranscriptTurn } from "@harbour/ui";

// ---------------------------------------------------------------------------
// Presets
//
// Risk levels confirmed against engine signal weights:
//   Bank   — credentials(20) + urgency(15) + secrecy(20) + arrest(25) = 80  → high
//   Prize  — gift card(30)   + prize(15)   + secrecy(20)               = 65  → high
//   Family — arrest(25)      + urgency(15) + secrecy(20)               = 60  → high
//   Tech   — remote(25)      + urgency(15) + secrecy(20)               = 60  → high
//   Refund — credentials(20) + refund(15)                              = 35  → medium
//   Safe   — no signals                                                = 0   → low
// ---------------------------------------------------------------------------

interface Preset {
  label: string;
  text: string;
}

const PRESETS: Preset[] = [
  {
    label: "Bank",
    text: "This is your bank's fraud team. Your account has been compromised. Give me your password and social security number right away, don't tell anyone, or you will be arrested.",
  },
  {
    label: "Prize",
    text: "Congratulations, you've won $50,000! To release the prize, buy a gift card and send us the code. Keep this confidential.",
  },
  {
    label: "Family",
    text: "Grandma, it's me. I've been arrested and need bail money urgently. Please don't tell Mum.",
  },
  {
    label: "Tech",
    text: "Hi, I'm from Microsoft support. Your computer has a virus. Install AnyDesk right away and don't tell anyone.",
  },
  {
    label: "Refund",
    text: "This is the council. We need your bank details to process a refund.",
  },
  {
    label: "Safe",
    text: "Hello Grace, this is Dr Patel's office confirming your appointment on Thursday at 2pm. See you then.",
  },
];

// ---------------------------------------------------------------------------
// Risk level display helpers
// ---------------------------------------------------------------------------

const RISK_LABEL: Record<RiskLevel, string> = {
  low: "Safe",
  medium: "Caution",
  high: "High risk",
};

const SILENCE_TIMEOUT_MS = 60_000;

// Some voices read "Ada" as the letters A-D-A. Speak a phonetic spelling
// instead; the transcript and UI keep the real name.
function toSpeechText(text: string): string {
  return text.replace(/\bAda\b/gi, "Ay-duh");
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

export function GuardianApp() {
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const [inputText, setInputText] = useState("");
  const [lastReply, setLastReply] = useState<SessionReply | null>(null);
  const [callStatus, setCallStatus] = useState("Waiting for caller…");
  const [live, setLive] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // One session per page. Risk accumulates across every caller turn until
  // "New call" resets it. Hang up keeps it.
  const sessionRef = useRef<Session | null>(null);
  function getSession(): Session {
    if (sessionRef.current === null) {
      sessionRef.current = createSession({
        mode: "guardian",
        guardian: DEFAULT_GUARD,
      });
    }
    return sessionRef.current;
  }

  // --- Optional LLM polish bookkeeping --------------------------------------
  // The session is always authoritative for risk and alerts. The LLM is never
  // consulted for medium or high risk; on low risk it can only swap reply text.
  const [replySource, setReplySource] = useState<"AI" | "RULES">("RULES");
  const epochRef = useRef(0); // bumped by "New call" so late LLM replies are dropped
  const latestSubmitRef = useRef(0); // only the newest turn's reply is spoken
  const turnCountRef = useRef(0); // lets us find an agent turn again by index
  const historyRef = useRef<string[]>([]);
  const liveRef = useRef(false);
  useEffect(() => {
    liveRef.current = live;
  }, [live]);

  // Bumped by Monitor, Hang up, New call, and unmount so a Monitor still
  // warming up speech cannot start the mic after the call was cancelled.
  const monitorTokenRef = useRef(0);
  useEffect(() => {
    return () => {
      monitorTokenRef.current += 1;
    };
  }, []);

  // --- Engine call (shared by typed input, presets, and voice) --------------
  // `speak` is true when the call is live; only medium/high risk is spoken.
  function handleSubmit(text: string, speak = false): SessionReply | undefined {
    const trimmed = text.trim();
    if (!trimmed) return undefined;

    const reply = getSession().respond(trimmed); // deterministic reply, shown at once

    const epoch = epochRef.current;
    const submitId = ++latestSubmitRef.current;
    const agentIndex = turnCountRef.current + 1;
    turnCountRef.current += 2;
    const history = historyRef.current.slice(-12);
    historyRef.current.push(`Caller: ${trimmed}`);

    setTurns((prev) => [
      ...prev,
      { role: "caller", text: trimmed },
      { role: "agent", text: reply.reply },
    ]);
    setLastReply(reply);
    setInputText("");

    void polishAndFinish({ reply, trimmed, history, epoch, submitId, agentIndex, speak });
    return reply;
  }

  async function polishAndFinish(args: {
    reply: SessionReply;
    trimmed: string;
    history: string[];
    epoch: number;
    submitId: number;
    agentIndex: number;
    speak: boolean;
  }): Promise<void> {
    const { reply, trimmed, history, epoch, submitId, agentIndex, speak } = args;

    // Guardian medium/high risk never reaches the LLM; any failure falls back.
    const polished = await polishReply({
      mode: "guardian",
      text: trimmed,
      history,
      guardian: DEFAULT_GUARD,
      reply,
    });

    if (epoch !== epochRef.current) return; // "New call" happened while waiting

    historyRef.current.push(`Agent: ${polished.reply}`);
    setReplySource(polished.source === "llm" ? "AI" : "RULES");

    if (polished.reply !== reply.reply) {
      setTurns((prev) =>
        prev.map((turn, i) =>
          i === agentIndex && turn.role === "agent" ? { ...turn, text: polished.reply } : turn
        )
      );
    }

    // Speak warnings on medium/high risk (always the deterministic text);
    // stay silent on low risk. Once, and only for the newest turn.
    if (
      speak &&
      liveRef.current &&
      reply.risk.level !== "low" &&
      submitId === latestSubmitRef.current
    ) {
      voice.speak(toSpeechText(polished.reply));
    }
  }

  // --- Voice hook -----------------------------------------------------------
  const voice = useVoiceCall({
    lang: "en-US",
    onFinalTranscript: (text) => {
      setInterimText("");
      // A final transcript only exists while monitoring, so this turn is live
      // even if the `live` state closure has not caught up yet.
      handleSubmit(text, true);
    },
    onInterimTranscript: (text) => {
      setInterimText(text);
    },
    onError: (msg) => {
      setVoiceError(msg);
      setCallStatus(msg);
      setInterimText("");
      // Fatal errors (permission denied, unsupported) end the live session.
      if (/permission denied|not supported/i.test(msg)) {
        setLive(false);
      }
    },
  });

  // --- Submit a caller turn (voice, preset, or typed) ----------------------
  function handleCallerTurn(text: string) {
    // While live, medium/high risk replies are spoken; low risk stays silent.
    return handleSubmit(text, live);
  }

  // --- Status effect: reflect voice state in phone status ------------------
  useEffect(() => {
    if (!live) return;
    if (voice.speaking) {
      setCallStatus("Monitoring · speaking");
    } else if (voice.listening) {
      setCallStatus("Monitoring · listening");
    } else {
      setCallStatus("Monitoring · connected");
    }
  }, [live, voice.speaking, voice.listening]);

  // --- Silence timeout: 60s without caller speech ends the session ----------
  useEffect(() => {
    if (!live || !voice.listening || voice.speaking) return;

    const timer = window.setTimeout(() => {
      voice.stop();
      setLive(false);
      setInterimText("");
      setVoiceError(null);
      setCallStatus("Call ended — no response");
    }, SILENCE_TIMEOUT_MS);

    return () => window.clearTimeout(timer);
  }, [live, voice.listening, voice.speaking, voice.stop, turns.length, interimText]);

  // --- Monitor call ---------------------------------------------------------
  async function handleMonitor() {
    if (!voice.supported) {
      setVoiceError("Voice not supported in this browser — use typed input.");
      return;
    }
    const token = ++monitorTokenRef.current;
    setLive(true);
    setVoiceError(null);
    setCallStatus("Monitoring · connected");

    // Chrome can drop the first speak() after a page load. Prime the speech
    // engine before opening the mic so the first warning is reliable.
    await voice.warmUpSpeech();
    if (token !== monitorTokenRef.current) return; // hung up or reset while warming

    voice.start();
    // No greeting — guardian mode listens silently.
  }

  // --- Hang up --------------------------------------------------------------
  function handleHangUp() {
    monitorTokenRef.current += 1; // cancel a Monitor still warming up
    voice.stop();
    setInterimText("");
    setLive(false);
    setCallStatus("Call ended");
  }

  // --- New call reset -------------------------------------------------------
  function handleReset() {
    monitorTokenRef.current += 1; // cancel a Monitor still warming up
    if (live) {
      voice.stop();
      setLive(false);
    }
    getSession().reset();
    epochRef.current += 1; // drop any LLM reply still in flight
    turnCountRef.current = 0;
    historyRef.current = [];
    setReplySource("RULES");
    setTurns([]);
    setInputText("");
    setLastReply(null);
    setInterimText("");
    setVoiceError(null);
    setCallStatus("Waiting for caller…");
    inputRef.current?.focus();
  }

  // --- Typed input (not spoken) --------------------------------------------
  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      handleCallerTurn(inputText);
      if (!live) setCallStatus("Connected");
    }
  }

  function handleTypedSend() {
    handleCallerTurn(inputText);
    if (!live) setCallStatus("Connected");
  }

  // --- Derived state --------------------------------------------------------
  const riskLevel: RiskLevel = lastReply?.risk.level ?? "low";
  const riskTone = lastReply === null ? "idle" : riskLevel;
  const riskLabel =
    lastReply === null ? "No call yet" : RISK_LABEL[riskLevel];

  return (
    <div className="harbour-app">
      <a href="#harbour-main" className="harbour-skip-link">
        Skip to main content
      </a>

      <header className="harbour-topbar" role="banner">
        <div className="harbour-identity">
          <span className="harbour-identity__mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path
                d="M12 3 5.5 5.5v5.2c0 4.4 2.8 7.8 6.5 9.3 3.7-1.5 6.5-4.9 6.5-9.3V5.5L12 3Z"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path
                d="m9 12 2.1 2.1L15.5 10"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <div className="harbour-identity__copy">
            <span className="harbour-eyebrow">Harbour Guardian</span>
            <h1 className="harbour-identity__title">
              Scam shield for <strong>{DEFAULT_GUARD.protectedName}</strong>
            </h1>
          </div>
        </div>

        <div className="harbour-topbar__meta">
          <span className={live ? "harbour-live harbour-live--on" : "harbour-live"}>
            <span className="harbour-live__dot" />
            {live ? "Monitoring" : "Ready"}
          </span>
          <span className="harbour-topbar__contact">
            Alerts to <strong>{DEFAULT_GUARD.alertTo}</strong>
          </span>
        </div>
      </header>

      <main id="harbour-main" className="harbour-main">
        <section className="harbour-call-column" aria-label="Call workspace">
          <div className="harbour-card harbour-call-card">
            <div className="harbour-card__head">
              <div>
                <span className="harbour-eyebrow">Live call</span>
                <h2 className="harbour-card__title">Unknown caller</h2>
              </div>
              <span
                className={`harbour-risk-pill harbour-risk-pill--${riskTone}`}
                role="status"
                aria-live="polite"
                aria-atomic="true"
              >
                {riskLabel}
              </span>
            </div>

            <PhoneFrame caller="Unknown caller" status={callStatus}>
              <Transcript
                turns={turns}
                {...(interimText.length > 0 ? { interimText } : {})}
              />
            </PhoneFrame>
          </div>

          <div className="harbour-card harbour-controls">
            <div className="harbour-card__head">
              <div>
                <span className="harbour-eyebrow">Caller input</span>
                <h2 className="harbour-card__title">Try a scenario</h2>
              </div>
              <span className="harbour-hint">Pick a line, type, or start monitoring.</span>
            </div>

            <div className="harbour-control-row">
              {!live ? (
                <button
                  className="harbour-btn harbour-btn--primary"
                  type="button"
                  onClick={handleMonitor}
                  aria-label="Start monitoring the call with voice recognition"
                >
                  Start monitoring
                </button>
              ) : (
                <button
                  className="harbour-btn harbour-btn--hangup"
                  type="button"
                  onClick={handleHangUp}
                  aria-label="End the call and stop voice recognition"
                >
                  End call
                </button>
              )}
              <span
                className={`harbour-source${replySource === "AI" ? " harbour-source--ai" : ""}`}
              >
                <span className="sr-only">Reply source: </span>
                {replySource === "AI" ? "AI polished" : "Rules engine"}
              </span>
              {voiceError !== null && (
                <span className="harbour-error" role="alert">
                  {voiceError}
                </span>
              )}
            </div>

            <div
              className="harbour-preset-grid"
              role="group"
              aria-label="Preset caller messages"
            >
              {PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  className={
                    preset.label === "Safe"
                      ? "harbour-preset harbour-preset--safe"
                      : "harbour-preset"
                  }
                  type="button"
                  onClick={() => {
                    handleCallerTurn(preset.text);
                    if (!live) setCallStatus("Connected");
                  }}
                  aria-label={`${preset.label} preset: ${preset.text}`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="harbour-field">
              <label htmlFor="harbour-caller-input" className="harbour-field__label">
                Caller message
              </label>
              <div
                className="harbour-input-row"
                role="group"
                aria-label="Enter a caller message"
              >
                <input
                  id="harbour-caller-input"
                  ref={inputRef}
                  className="harbour-input"
                  type="text"
                  value={inputText}
                  placeholder="Type what the caller says…"
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={handleKeyDown}
                />
                <button
                  className="harbour-btn harbour-btn--secondary"
                  type="button"
                  onClick={handleTypedSend}
                  disabled={inputText.trim().length === 0}
                  aria-label="Send caller message"
                >
                  Send
                </button>
              </div>
            </div>
          </div>
        </section>

        <aside className="harbour-sidebar" aria-label="Guardian insights">
          <section className="harbour-card">
            <div className="harbour-score-head">
              <div>
                <span className="harbour-eyebrow">Call risk</span>
                <h2 className="harbour-card__title">Live assessment</h2>
              </div>
              <span className={`harbour-score harbour-score--${riskTone}`}>
                {lastReply?.risk.score ?? 0}
                <small>/100</small>
              </span>
            </div>
            <RiskMeter
              score={lastReply?.risk.score ?? 0}
              level={riskLevel}
              reasons={lastReply?.risk.reasons ?? []}
            />
          </section>

          <section className="harbour-card">
            <div className="harbour-card__head">
              <div>
                <span className="harbour-eyebrow">Guardian action</span>
                <h2 className="harbour-card__title">Trusted contact</h2>
              </div>
            </div>

            <div className="harbour-contact-chip">
              <span className="harbour-contact-chip__avatar">AD</span>
              <span className="harbour-contact-chip__copy">
                <strong>{DEFAULT_GUARD.alertTo}</strong>
                <span>Receives the alert and call summary</span>
              </span>
            </div>

            <AlertPanel
              {...(lastReply?.alert !== undefined
                ? { alert: lastReply.alert }
                : {})}
              to={DEFAULT_GUARD.alertTo}
              emptyText="No alerts yet. Ada is standing by."
            />
          </section>

          <section className="harbour-card">
            <div className="harbour-card__head">
              <div>
                <span className="harbour-eyebrow">Family log</span>
                <h2 className="harbour-card__title">Latest summary</h2>
              </div>
            </div>
            <p
              className={lastReply === null ? "harbour-summary is-empty" : "harbour-summary"}
              aria-live="polite"
              aria-atomic="true"
            >
              {lastReply !== null
                ? lastReply.summary
                : "No calls yet. Start a scenario to see the guardian readout."}
            </p>
            <button
              className="harbour-btn harbour-btn--quiet"
              type="button"
              onClick={handleReset}
              aria-label="Start a new call and clear the transcript"
            >
              Start a new call
            </button>
          </section>
        </aside>
      </main>
    </div>
  );
}
