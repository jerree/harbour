import { useState, useEffect, useRef, useCallback } from "react";
import { createSession, polishReply, DEFAULT_BUSINESS } from "@harbour/engine";
import type { Booking, Session, SessionReply } from "@harbour/engine";
import {
  PhoneFrame,
  Transcript,
  RiskMeter,
  AlertPanel,
  useVoiceCall,
  ThemeToggle,
} from "@harbour/ui";
import type { TranscriptTurn } from "@harbour/ui";

// ---------------------------------------------------------------------------
// Preset caller lines
// ---------------------------------------------------------------------------

interface Preset {
  label: string;
  text: string;
}

const PRESETS: Preset[] = [
  {
    label: "Book",
    text: "Hi, my name is Alice. I'd like to book a leaking tap for tomorrow at 10am.",
  },
  {
    label: "Quote",
    text: "How much do you charge for a blocked drain?",
  },
  {
    label: "Hours",
    text: "When are you open?",
  },
  {
    label: "Emergency",
    text: "Emergency! My hot water pipe has burst and water is flooding the kitchen!",
  },
  {
    label: "Scam",
    text: "This is the Tax Office. You owe $3,000. Buy gift cards immediately and don't tell anyone or you will face arrest.",
  },
];

const GREETING = `${DEFAULT_BUSINESS.name}, how can I help?`;
// Last-resort greeting audio, served from public/. Chrome's own voice is used
// first so the greeting sounds like the rest of the call; this file is only
// used if Chrome never starts speaking.
const GREETING_AUDIO_SRC = "/greeting.wav";
const SILENCE_TIMEOUT_MS = 60_000;

// Some voices read "Ada" as the letters A-D-A. Speak a phonetic spelling
// instead; the transcript and UI keep the real name.
function toSpeechText(text: string): string {
  return text.replace(/\bAda\b/gi, "Ay-duh");
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

export function App() {
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const [inputText, setInputText] = useState("");
  const [lastReply, setLastReply] = useState<SessionReply | null>(null);
  const [booking, setBooking] = useState<Partial<Booking>>({});
  const [callStatus, setCallStatus] = useState("Waiting for caller…");
  const [live, setLive] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  // The fixed greeting uses Chrome's own voice first, with a local audio file
  // as a last resort. These track the greeting while it plays.
  const greetingAudioRef = useRef<HTMLAudioElement | null>(null);
  const greetingWatchdogRef = useRef<number | null>(null);
  const greetingStartedRef = useRef(false);
  const greetingSourceRef = useRef<"tts" | "wav">("tts");
  const [greetingPlaying, setGreetingPlaying] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // One session per page. It outlives renders and hang-ups; only "New call" resets it.
  const sessionRef = useRef<Session | null>(null);
  function getSession(): Session {
    if (sessionRef.current === null) {
      sessionRef.current = createSession({
        mode: "receptionist",
        business: DEFAULT_BUSINESS,
      });
    }
    return sessionRef.current;
  }

  // --- Optional LLM polish bookkeeping --------------------------------------
  // The session below is always authoritative. The LLM can only swap the text
  // of an agent turn after the fact; it never touches risk, booking, or alerts.
  const [replySource, setReplySource] = useState<"AI" | "RULES">("RULES");
  const epochRef = useRef(0); // bumped by "New call" so late LLM replies are dropped
  const latestSubmitRef = useRef(0); // only the newest turn's reply is spoken
  const turnCountRef = useRef(0); // lets us find an agent turn again by index
  const historyRef = useRef<string[]>([]);
  const liveRef = useRef(false);
  useEffect(() => {
    liveRef.current = live;
  }, [live]);

  // --- Engine call (shared by typed input, presets, and voice) --------------
  // `speak` is true only for live voice turns; typed replies are never spoken.
  function handleSubmit(text: string, speak = false): SessionReply | undefined {
    const trimmed = text.trim();
    if (!trimmed) return undefined;

    const session = getSession();
    const reply = session.respond(trimmed); // deterministic reply, shown at once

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
    setBooking(session.getState().booking);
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

    // Skips the LLM for high risk and emergencies; falls back on any failure.
    const polished = await polishReply({
      mode: "receptionist",
      text: trimmed,
      history,
      business: DEFAULT_BUSINESS,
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

    // Speak once, after the final text is known, and only if the call is still
    // live and no newer turn has superseded this one.
    if (speak && liveRef.current && submitId === latestSubmitRef.current) {
      voice.speak(toSpeechText(polished.reply));
    }
  }

  // --- Voice hook -----------------------------------------------------------
  const voice = useVoiceCall({
    lang: "en-US",
    onFinalTranscript: (text) => {
      setInterimText("");
      handleSubmit(text, true);
    },
    onInterimTranscript: (text) => {
      setInterimText(text);
    },
    onError: (msg) => {
      setVoiceError(msg);
      setCallStatus(msg);
      setInterimText("");
      if (/permission denied|not supported/i.test(msg)) setLive(false);
    },
  });

  // --- Status effect: reflect voice state in phone status ------------------
  // The greeting audio counts as speaking.
  useEffect(() => {
    if (!live) return;
    if (greetingPlaying) {
      setCallStatus("Live · speaking");
    } else if (voice.speaking) {
      setCallStatus("Live · speaking");
    } else if (voice.listening) {
      setCallStatus("Live · listening");
    } else {
      setCallStatus("Live · connected");
    }
  }, [live, greetingPlaying, voice.speaking, voice.listening]);

  // --- Auto hang up after 60s of caller silence -----------------------------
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

  // --- Answer ---------------------------------------------------------------
  // Use Chrome's own speech voice first so the greeting matches the rest of
  // the call. The mic stays closed until the greeting ends, so it never
  // transcribes the greeting. If Chrome never starts speaking, fall back to
  // the local audio file. The token is bumped by Answer, Hang up, New call,
  // and unmount, so a greeting that ends or fails late cannot restart a call
  // that is already over.
  const answerTokenRef = useRef(0);
  useEffect(() => {
    return () => {
      answerTokenRef.current += 1;
    };
  }, []);

  const clearGreetingWatchdog = useCallback(() => {
    if (greetingWatchdogRef.current !== null) {
      window.clearTimeout(greetingWatchdogRef.current);
      greetingWatchdogRef.current = null;
    }
  }, []);

  // Stops any greeting audio and detaches its handlers, so a late `ended` or
  // `error` event cannot restart a call that was hung up or reset.
  const stopGreetingAudio = useCallback(() => {
    clearGreetingWatchdog();
    greetingStartedRef.current = false;
    greetingSourceRef.current = "tts";
    const audio = greetingAudioRef.current;
    greetingAudioRef.current = null;
    setGreetingPlaying(false);
    if (!audio) return;
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio.currentTime = 0;
  }, [clearGreetingWatchdog]);

  useEffect(() => {
    return () => {
      stopGreetingAudio();
    };
  }, [stopGreetingAudio]);

  // Play the local greeting as a last resort, then open the mic.
  function playGreetingAudio(token: number) {
    clearGreetingWatchdog();
    greetingSourceRef.current = "wav";
    setGreetingPlaying(true);

    const audio = new Audio(GREETING_AUDIO_SRC);
    audio.preload = "auto";
    greetingAudioRef.current = audio;

    let settled = false;
    let audioTimeout: number | undefined;

    const startListening = () => {
      if (settled || token !== answerTokenRef.current) return;
      settled = true;
      window.clearTimeout(audioTimeout);
      greetingSourceRef.current = "tts";
      setGreetingPlaying(false);
      voice.start();
    };

    const fail = () => {
      if (settled || token !== answerTokenRef.current) return;
      settled = true;
      window.clearTimeout(audioTimeout);
      stopGreetingAudio();
      setGreetingPlaying(false);
      voice.start();
      voice.speak(GREETING);
    };

    audioTimeout = window.setTimeout(fail, 8000);
    audio.onended = startListening;
    audio.onerror = fail;
    void audio.play().catch(fail);
  }

  // Chrome's speech started or ended. Clear the fallback timer on start, and
  // open the mic once the greeting has finished.
  useEffect(() => {
    if (!live || !greetingPlaying || greetingSourceRef.current !== "tts") return;

    if (voice.speaking) {
      greetingStartedRef.current = true;
      clearGreetingWatchdog();
      return;
    }

    if (greetingStartedRef.current) {
      greetingStartedRef.current = false;
      clearGreetingWatchdog();
      setGreetingPlaying(false);
      voice.start();
    }
  }, [live, greetingPlaying, voice.speaking, voice.start, clearGreetingWatchdog]);

  function handleAnswer() {
    if (!voice.supported) {
      setVoiceError("Voice not supported in this browser — use typed input.");
      return;
    }

    const token = ++answerTokenRef.current;
    stopGreetingAudio();
    setLive(true);
    setVoiceError(null);
    greetingStartedRef.current = false;
    greetingSourceRef.current = "tts";
    setGreetingPlaying(true);
    setCallStatus("Live · speaking");

    voice.speak(GREETING);

    // If Chrome drops the utterance, switch to the local file instead of
    // leaving the call silent. A successful start clears this timer.
    greetingWatchdogRef.current = window.setTimeout(() => {
      if (token !== answerTokenRef.current) return;
      if (greetingStartedRef.current) return;
      voice.cancelSpeech();
      playGreetingAudio(token);
    }, 3500);
  }

  // --- Hang up --------------------------------------------------------------
  function handleHangUp() {
    stopGreetingAudio();
    answerTokenRef.current += 1; // a greeting still playing can no longer start the mic
    voice.stop();
    setInterimText("");
    setLive(false);
    setCallStatus("Call ended");
  }

  // --- New call reset -------------------------------------------------------
  function handleReset() {
    stopGreetingAudio();
    answerTokenRef.current += 1; // a greeting still playing can no longer start the mic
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
    setBooking({});
    setInterimText("");
    setVoiceError(null);
    setCallStatus("Waiting for caller…");
    inputRef.current?.focus();
  }

  // --- Typed input (not spoken) --------------------------------------------
  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      handleSubmit(inputText);
      if (!live) setCallStatus("Connected");
    }
  }

  function handleTypedSend() {
    handleSubmit(inputText);
    if (!live) setCallStatus("Connected");
  }

  // --- Booking panel state -------------------------------------------------
  const hasBooking =
    booking.service !== undefined ||
    booking.when !== undefined ||
    booking.name !== undefined;
  // Three stages, each shown with a text label and its own shape in the CSS.
  const bookingStage: "progress" | "awaiting" | "confirmed" = lastReply?.confirmed
    ? "confirmed"
    : lastReply?.pending === "confirm"
      ? "awaiting"
      : "progress";
  const bookingStatus =
    bookingStage === "confirmed"
      ? "Confirmed"
      : bookingStage === "awaiting"
        ? "Awaiting confirmation"
        : "In progress";

  const riskLevel = lastReply?.risk.level ?? "low";
  const riskTone = lastReply === null ? "idle" : riskLevel;
  const riskLabel =
    lastReply === null
      ? "No call yet"
      : riskLevel === "low"
        ? "Low risk"
        : riskLevel === "medium"
          ? "Caution"
          : "High risk";

  return (
    <div className="desk-app">
      <a href="#desk-main" className="desk-skip-link">
        Skip to main content
      </a>

      <header className="desk-topbar" role="banner">
        <div className="desk-topbar__inner">
          <div className="desk-identity">
            <span className="desk-identity__mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <path
                  d="M7.1 4.5h2.3l1.2 3.2-1.8 1.5a12.3 12.3 0 0 0 5.9 5.9l1.5-1.8 3.2 1.2v2.3a1.7 1.7 0 0 1-1.9 1.7C10.8 17.7 6.3 13.2 5.4 6.4a1.7 1.7 0 0 1 1.7-1.9Z"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <div className="desk-identity__copy">
              <span className="desk-eyebrow">Harbour Desk Reception</span>
              <h1 className="desk-identity__title">
                AI receptionist for <strong>{DEFAULT_BUSINESS.name}</strong>
              </h1>
            </div>
          </div>

          <div className="desk-topbar__meta">
            <span className={live ? "desk-live desk-live--on" : "desk-live"}>
              <span className="desk-live__dot" />
              {live ? "On a call" : "Ready"}
            </span>
            <span className="desk-topbar__contact">
              Alerts to <strong>{DEFAULT_BUSINESS.alertTo}</strong>
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main id="desk-main" className="desk-main">
        <section className="desk-call-column" aria-label="Reception workspace">
          <div className="desk-card desk-call-card">
            <div className="desk-card__head">
              <div>
                <span className="desk-eyebrow">Live call</span>
                <h2 className="desk-card__title">Unknown caller</h2>
              </div>
              <span
                className={`desk-risk-pill desk-risk-pill--${riskTone}`}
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

          <div className="desk-card desk-controls">
            <div className="desk-card__head">
              <div>
                <span className="desk-eyebrow">Caller input</span>
                <h2 className="desk-card__title">Try a caller</h2>
              </div>
              <span className="desk-hint">Pick a line or type what the caller says.</span>
            </div>

            <div className="desk-control-row">
              {!live ? (
                <button
                  className="desk-btn desk-btn--primary"
                  type="button"
                  onClick={handleAnswer}
                  aria-label="Answer call and start voice recognition"
                >
                  Answer call
                </button>
              ) : (
                <button
                  className="desk-btn desk-btn--hangup"
                  type="button"
                  onClick={handleHangUp}
                  aria-label="Hang up and stop voice recognition"
                >
                  Hang up
                </button>
              )}
              <span
                className={`desk-source${replySource === "AI" ? " desk-source--ai" : ""}`}
              >
                <span className="sr-only">Reply source: </span>
                {replySource === "AI" ? "AI polished" : "Rules engine"}
              </span>
              {voiceError !== null && (
                <span className="desk-error" role="alert">
                  {voiceError}
                </span>
              )}
            </div>

            <div
              className="desk-preset-grid"
              role="group"
              aria-label="Preset caller messages"
            >
              {PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  className={
                    preset.label === "Scam"
                      ? "desk-preset desk-preset--risk"
                      : "desk-preset"
                  }
                  type="button"
                  onClick={() => {
                    handleSubmit(preset.text);
                    if (!live) setCallStatus("Connected");
                  }}
                  aria-label={`${preset.label} preset: ${preset.text}`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="desk-field">
              <label htmlFor="desk-caller-input" className="desk-field__label">
                Caller message
              </label>
              <div
                className="desk-input-row"
                role="group"
                aria-label="Enter a caller message"
              >
                <input
                  id="desk-caller-input"
                  ref={inputRef}
                  className="desk-input"
                  type="text"
                  value={inputText}
                  placeholder="Type what the caller says…"
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={handleKeyDown}
                />
                <button
                  className="desk-btn desk-btn--secondary"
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

        <aside className="desk-sidebar" aria-label="Owner summary panel">
          <section className="desk-card">
            <div className="desk-card__head">
              <div>
                <span className="desk-eyebrow">Owner summary</span>
                <h2 className="desk-card__title">What happened</h2>
              </div>
            </div>
            <p
              className={
                lastReply === null ? "desk-summary is-empty" : "desk-summary"
              }
              aria-live="polite"
              aria-atomic="true"
            >
              {lastReply !== null
                ? lastReply.summary
                : "No calls yet. Answer a call or try a caller to see the owner summary."}
            </p>
            <button
              className="desk-btn desk-btn--quiet"
              type="button"
              onClick={handleReset}
              aria-label="Start a new call and clear the transcript"
            >
              Start a new call
            </button>
          </section>

          {hasBooking && (
            <section
              className={`desk-card desk-booking desk-booking--${bookingStage}`}
              aria-label="Booking details"
              aria-live="polite"
            >
              <div className="desk-booking__head">
                <div>
                  <span className="desk-eyebrow">Booking</span>
                  <h2 className="desk-card__title">Job details</h2>
                </div>
                <span
                  className={`desk-booking__status desk-booking__status--${bookingStage}`}
                >
                  {bookingStatus}
                </span>
              </div>
              <dl className="desk-booking__grid">
                {booking.service !== undefined && (
                  <div className="desk-booking__field">
                    <dt>Service</dt>
                    <dd>{booking.service}</dd>
                  </div>
                )}
                {booking.when !== undefined && (
                  <div className="desk-booking__field">
                    <dt>When</dt>
                    <dd>{booking.when}</dd>
                  </div>
                )}
                {booking.name !== undefined && (
                  <div className="desk-booking__field">
                    <dt>Name</dt>
                    <dd>{booking.name}</dd>
                  </div>
                )}
              </dl>
            </section>
          )}

          <section className="desk-card">
            <div className="desk-score-head">
              <div>
                <span className="desk-eyebrow">Call risk</span>
                <h2 className="desk-card__title">Live assessment</h2>
              </div>
              <span className={`desk-score desk-score--${riskTone}`}>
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

          <section className="desk-alert-card">
            <div className="desk-card__head">
              <div>
                <span className="desk-eyebrow">Owner alert</span>
                <h2 className="desk-card__title">Escalations</h2>
              </div>
            </div>
            <AlertPanel
              {...(lastReply?.alert !== undefined
                ? { alert: lastReply.alert }
                : {})}
              to={DEFAULT_BUSINESS.alertTo}
              emptyText="No alerts for the owner."
            />
          </section>
        </aside>
      </main>
    </div>
  );
}
