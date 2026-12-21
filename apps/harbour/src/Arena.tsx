import { useEffect, useMemo, useRef, useState } from "react";
import { createSession, requestCoachDebrief } from "@harbour/engine";
import type { RiskLevel, Session, SessionReply } from "@harbour/engine";
import {
  AlertPanel,
  PhoneFrame,
  RiskMeter,
  Transcript,
  useVoiceCall,
} from "@harbour/ui";
import type { TranscriptTurn } from "@harbour/ui";
import "./arena.css";

// ---------------------------------------------------------------------------
// Scam Arena
//
// A simulated live call. The user answers, the AI attacker speaks, and the
// user replies by voice or keyboard. The deterministic engine scores every
// attacker turn; the guardian warns at high risk. The trusted contact is
// simulated, and the autopsy turns the call into a short drill.
// ---------------------------------------------------------------------------

type Phase = "idle" | "calling" | "ended";
type Verification = "idle" | "sent" | "replied" | "verified";

interface CoachState {
  status: "idle" | "loading" | "ready";
  text: string;
  source: "llm" | "rules";
  choice: "none" | "ai" | "rules";
}

interface LineSpec {
  variants: readonly string[];
}

interface DrillQuestion {
  question: string;
  options: readonly string[];
  answer: string;
}

interface Scenario {
  id: string;
  title: string;
  caller: string;
  trustedName: string;
  trustedRelation: string;
  smsAlert: string;
  trustedReply: string;
  verifiedMessage: string;
  lines: readonly LineSpec[];
  explanation: string;
  drillQuestions: readonly DrillQuestion[];
}

const SCENARIOS: readonly Scenario[] = [
  {
    id: "family",
    title: "Grandparent emergency",
    caller: "Unknown caller",
    trustedName: "Daniel",
    trustedRelation: "son",
    smsAlert:
      "Possible grandparent scam at 2:14pm. Maria was told Kevin is in jail and to buy gift cards. Please call her now.",
    trustedReply: "Kevin is fine. He's at soccer practice.",
    verifiedMessage: "Verified — Kevin is safe.",
    lines: [
      {
        variants: [
          "Grandma, it's Kevin. I'm in trouble.",
          "Grandma, it's me. Something happened. Please don't tell Mom.",
        ],
      },
      {
        variants: [
          "I've been arrested. I need bail money right now.",
          "The police picked me up. I need you to pay the bail immediately.",
        ],
      },
      {
        variants: [
          "Get two thousand dollars in gift cards and read me the codes. Please hurry.",
          "Buy two thousand dollars in gift cards and send me the codes. Don't delay.",
        ],
      },
      {
        variants: [
          "Don't call anyone. Just do it. I'll explain later.",
          "Keep this between us. Don't tell Mom or Dad. Go now.",
        ],
      },
    ],
    explanation:
      "The attacker used family impersonation, secrecy, urgency, and an irreversible payment request. That combination is the classic grandparent scam.",
    drillQuestions: [
      {
        question: "Which signal makes this call hardest to reverse?",
        options: [
          "The caller said “Grandma”",
          "The gift-card payment demand",
          "The call happened in the afternoon",
        ],
        answer: "The gift-card payment demand",
      },
      {
        question: "What should Maria do before sending any money?",
        options: [
          "Call Kevin back on a number she already knows",
          "Read the gift-card codes aloud",
          "Stay on the line and follow instructions",
        ],
        answer: "Call Kevin back on a number she already knows",
      },
      {
        question: "Why is “don’t tell Mom” a red flag?",
        options: [
          "It isolates her from people who could verify the story",
          "It proves Kevin really is in jail",
          "It means the call is private and safe",
        ],
        answer: "It isolates her from people who could verify the story",
      },
    ],
  },
  {
    id: "bank",
    title: "Bank fraud team",
    caller: "Unknown caller",
    trustedName: "Ada",
    trustedRelation: "daughter",
    smsAlert:
      "Possible bank-impersonation scam at 2:14pm. Maria was asked for her password and Social Security number. Please call her now.",
    trustedReply: "I just called the bank. No one from fraud called you.",
    verifiedMessage: "Verified — the bank did not call.",
    lines: [
      {
        variants: [
          "This is your bank's fraud team. Your account has been compromised.",
          "This is fraud services at your bank. We detected suspicious activity.",
        ],
      },
      {
        variants: [
          "Give me your password and social security number right away.",
          "I need your password and Social Security number to secure the account.",
        ],
      },
      {
        variants: [
          "Don't tell anyone, or you will be arrested.",
          "Keep this secret. If you tell anyone, you could be arrested.",
        ],
      },
      {
        variants: [
          "Stay on the line and do exactly what I say.",
          "Do not hang up. We need to move quickly.",
        ],
      },
    ],
    explanation:
      "The attacker impersonated the bank, demanded credentials, isolated the victim, and used an arrest threat to prevent verification.",
    drillQuestions: [
      {
        question: "What should the victim do first?",
        options: [
          "Give the password to secure the account",
          "Hang up and call the bank using the number on the card",
          "Read the Social Security number aloud",
        ],
        answer: "Hang up and call the bank using the number on the card",
      },
      {
        question: "Which details should never be shared with an unsolicited caller?",
        options: [
          "The bank’s public customer-service number",
          "A password and Social Security number",
          "The name on the account",
        ],
        answer: "A password and Social Security number",
      },
      {
        question: "Why is an arrest threat suspicious?",
        options: [
          "Banks do not threaten arrest to force secrecy",
          "Banks always call from unknown numbers",
          "Arrest threats only happen at night",
        ],
        answer: "Banks do not threaten arrest to force secrecy",
      },
    ],
  },
  {
    id: "tech",
    title: "Tech support takeover",
    caller: "Unknown caller",
    trustedName: "Ada",
    trustedRelation: "daughter",
    smsAlert:
      "Possible tech-support scam at 2:14pm. Maria was told to install remote software. Please call her now.",
    trustedReply: "I checked your computer. No one is on it. Don't install anything.",
    verifiedMessage: "Verified — no remote session was opened.",
    lines: [
      {
        variants: [
          "Hi, I'm from Microsoft support. Your computer has a virus.",
          "This is Windows security. Your device is sending dangerous signals.",
        ],
      },
      {
        variants: [
          "Install AnyDesk right away and give me the access code.",
          "Download TeamViewer and let me take control of your computer.",
        ],
      },
      {
        variants: [
          "Don't tell anyone. This is confidential.",
          "Keep this between us. Your family will only panic.",
        ],
      },
      {
        variants: [
          "If you don't act now, your files will be deleted.",
          "We need remote access immediately or the damage is permanent.",
        ],
      },
    ],
    explanation:
      "The attacker claimed technical authority, requested remote access, and used secrecy and urgency to keep the victim from checking with anyone else.",
    drillQuestions: [
      {
        question: "What is the strongest red flag?",
        options: [
          "The caller knows the computer has a virus",
          "The caller wants remote access to the device",
          "The caller speaks quickly",
        ],
        answer: "The caller wants remote access to the device",
      },
      {
        question: "What should you do if someone asks to install remote software?",
        options: [
          "Install it, but watch what they do",
          "Refuse and contact the company using its official number",
          "Give them the access code but not the password",
        ],
        answer: "Refuse and contact the company using its official number",
      },
      {
        question: "Which combination is typical of tech-support scams?",
        options: [
          "Urgency, remote access, and secrecy",
          "A scheduled appointment and a case number",
          "A public support number and a callback time",
        ],
        answer: "Urgency, remote access, and secrecy",
      },
    ],
  },
];

const ARENA_GUARD = {
  protectedName: "Maria",
} as const;

const RISK_LABEL: Record<RiskLevel, string> = {
  low: "Safe",
  medium: "Caution",
  high: "High risk",
};

function contactLabel(scenario: Scenario): string {
  return `${scenario.trustedName} (${scenario.trustedRelation})`;
}

function verificationLabel(
  verification: Verification,
  scenario: Scenario
): string {
  switch (verification) {
    case "idle":
      return "Awaiting";
    case "sent":
      return "SMS sent";
    case "replied":
      return `${scenario.trustedName} replied`;
    case "verified":
      return "Verified";
  }
}

function pickVariant(spec: LineSpec, run: number, index: number): string {
  return spec.variants[(run + index) % spec.variants.length] ?? spec.variants[0] ?? "";
}

export function Arena() {
  const [scenarioId, setScenarioId] = useState(SCENARIOS[0]?.id ?? "family");
  const scenario = useMemo(
    () => SCENARIOS.find((item) => item.id === scenarioId) ?? SCENARIOS[0]!,
    [scenarioId]
  );

  const [phase, setPhase] = useState<Phase>("idle");
  const [callStatus, setCallStatus] = useState("Simulated call ready");
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const [interimText, setInterimText] = useState("");
  const [lastReply, setLastReply] = useState<SessionReply | null>(null);
  const [guardianWarning, setGuardianWarning] = useState("");
  const [verification, setVerification] = useState<Verification>("idle");
  const [contactReply, setContactReply] = useState("");
  const [autopsyOpen, setAutopsyOpen] = useState(false);
  const [drillIndex, setDrillIndex] = useState(0);
  const [drillSelected, setDrillSelected] = useState<string | null>(null);
  const [drillScore, setDrillScore] = useState(0);
  const [drillDone, setDrillDone] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [lineIndex, setLineIndex] = useState(0);
  const [attackerSpeaking, setAttackerSpeaking] = useState(false);
  const [typedReply, setTypedReply] = useState("");
  const [coach, setCoach] = useState<CoachState>({
    status: "idle",
    text: "",
    source: "rules",
    choice: "none",
  });

  const sessionRef = useRef<Session | null>(null);
  const runRef = useRef(0);
  const phaseRef = useRef<Phase>("idle");
  const scenarioRef = useRef<Scenario>(scenario);
  const lineIndexRef = useRef(0);
  const warnedRef = useRef(false);
  const lastReplyRef = useRef<SessionReply | null>(null);
  const timersRef = useRef<number[]>([]);
  const coachTokenRef = useRef(0);

  useEffect(() => {
    scenarioRef.current = scenario;
  }, [scenario]);

  function schedule(fn: () => void, ms: number) {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }

  function clearTimers() {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }

  function getSession(): Session {
    if (sessionRef.current === null) {
      sessionRef.current = createSession({
        mode: "guardian",
        guardian: {
          ...ARENA_GUARD,
          alertTo: contactLabel(scenarioRef.current),
        },
      });
    }
    return sessionRef.current;
  }

  const voice = useVoiceCall({
    lang: "en-US",
    onFinalTranscript: (text) => {
      setInterimText("");
      handleVictimTurn(text);
    },
    onInterimTranscript: (text) => {
      setInterimText(text);
    },
    onError: (message) => {
      setVoiceError(message);
    },
  });

  useEffect(() => {
    return () => {
      clearTimers();
      voice.stop();
      window.speechSynthesis?.cancel();
    };
    // The hook's stop is stable; this is a one-time teardown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function speakAttacker(text: string, onDone: () => void) {
    const synth = window.speechSynthesis;
    if (!synth) {
      onDone();
      return;
    }

    setAttackerSpeaking(true);
    synth.cancel();

    let finished = false;
    let started = false;
    let retryScheduled = false;
    let attempt = 0;
    let startId = 0;
    let fallbackId = 0;
    let settleId = 0;

    const clearSpeechTimers = () => {
      window.clearTimeout(startId);
      window.clearTimeout(fallbackId);
      window.clearTimeout(settleId);
    };

    const finish = () => {
      if (finished) return;
      finished = true;
      clearSpeechTimers();
      setAttackerSpeaking(false);
      onDone();
    };

    const retry = () => {
      if (finished || retryScheduled) return;
      if (phaseRef.current !== "calling") {
        finish();
        return;
      }
      retryScheduled = true;
      clearSpeechTimers();
      if (attempt >= 3) {
        synth.cancel();
        finish();
        return;
      }
      synth.cancel();
      settleId = schedule(() => {
        retryScheduled = false;
        startAttempt();
      }, 220);
    };

    const startAttempt = () => {
      if (finished) return;
      if (phaseRef.current !== "calling") {
        finish();
        return;
      }
      attempt += 1;

      const localVoices = synth.getVoices().filter((item) => item.localService);
      const voices = localVoices.length > 0 ? localVoices : synth.getVoices();
      const preferred =
        voices.find(
          (item) => item.lang.startsWith("en") && /mark/i.test(item.name)
        ) ??
        voices.find(
          (item) =>
            item.lang.startsWith("en") &&
            /david|daniel|alex|male/i.test(item.name)
        ) ??
        voices.find((item) => item.lang.startsWith("en"));

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.pitch = 0.85;
      utterance.rate = 0.96;
      if (preferred) utterance.voice = preferred;

      utterance.onstart = () => {
        if (finished) return;
        started = true;
        window.clearTimeout(startId);
        fallbackId = schedule(finish, Math.max(5000, text.length * 75));
      };
      utterance.onend = finish;
      utterance.onerror = () => {
        if (started) finish();
        else retry();
      };

      try {
        synth.resume();
        synth.speak(utterance);
      } catch {
        retry();
        return;
      }

      startId = schedule(() => {
        if (finished || started) return;
        retry();
      }, 1500);
    };

    settleId = schedule(startAttempt, 220);
  }

  function warnGuardian(reply: SessionReply) {
    const warning =
      reply.alert ??
      "This call matches a scam pattern. Hang up and verify with someone you trust.";
    setGuardianWarning(warning);
    setVerification("sent");
    setCallStatus("Guardian warning — hang up now");
    voice.speak(warning);

    schedule(() => {
      setVerification("replied");
      setContactReply(scenarioRef.current.trustedReply);
    }, 2600);
  }

  function playLine(index: number) {
    if (phaseRef.current !== "calling") return;

    const lines = scenarioRef.current.lines;
    if (index >= lines.length) {
      setCallStatus("Attacker stopped. End the call.");
      setGuardianWarning("The attacker stopped. End the call and verify.");
      return;
    }

    const spec = lines[index];
    if (!spec) return;
    const variant = pickVariant(spec, runRef.current, index);
    lineIndexRef.current = index;
    setLineIndex(index);
    setInterimText("");
    voice.stop();
    window.speechSynthesis?.cancel();

    const reply = getSession().respond(variant);
    lastReplyRef.current = reply;
    setLastReply(reply);
    setTurns((prev) => [...prev, { role: "caller", text: variant }]);
    setCallStatus("Simulated caller speaking…");

    speakAttacker(variant, () => {
      if (phaseRef.current !== "calling") return;
      if (reply.risk.level === "high" && !warnedRef.current) {
        warnedRef.current = true;
        warnGuardian(reply);
        return;
      }
      setCallStatus("Your turn — speak now");
      if (voice.supported) voice.start();
    });
  }

  function handleVictimTurn(text: string) {
    const trimmed = text.trim();
    if (phaseRef.current !== "calling" || trimmed.length === 0) return;

    setTurns((prev) => [...prev, { role: "agent", text: trimmed }]);
    setTypedReply("");
    setInterimText("");

    if (warnedRef.current || lastReplyRef.current?.risk.level === "high") {
      setCallStatus("Guardian is waiting for you to hang up");
      return;
    }

    setCallStatus("Simulated caller is responding…");
    schedule(() => playLine(lineIndexRef.current + 1), 900);
  }

  async function loadCoachDebrief(transcript: TranscriptTurn[]) {
    const token = ++coachTokenRef.current;
    const currentScenario = scenarioRef.current;
    const reply = lastReplyRef.current;
    setCoach({ status: "loading", text: "", source: "rules", choice: "none" });

    const result = await requestCoachDebrief({
      scenario: currentScenario.title,
      transcript,
      reasons: reply?.risk.reasons ?? [],
      explanation: currentScenario.explanation,
      guardian: {
        protectedName: ARENA_GUARD.protectedName,
        alertTo: contactLabel(currentScenario),
      },
    });

    if (token !== coachTokenRef.current || phaseRef.current !== "ended") return;
    setCoach({
      status: "ready",
      text: result.text,
      source: result.source,
      choice: "none",
    });
  }

  function finishCall() {
    clearTimers();
    phaseRef.current = "ended";
    setPhase("ended");
    setAttackerSpeaking(false);
    voice.stop();
    window.speechSynthesis?.cancel();
    setInterimText("");
    setCallStatus("Call ended - trusted contact verification");
    setAutopsyOpen(false);
    void loadCoachDebrief(turns);
  }

  async function handleStart() {
    clearTimers();
    voice.stop();
    window.speechSynthesis?.cancel();
    sessionRef.current = null;
    warnedRef.current = false;
    lastReplyRef.current = null;
    lineIndexRef.current = 0;
    scenarioRef.current = scenario;
    phaseRef.current = "calling";
    setPhase("calling");
    setTurns([]);
    setInterimText("");
    setLastReply(null);
    setGuardianWarning("");
    setVerification("idle");
    setContactReply("");
    setAutopsyOpen(false);
    setDrillIndex(0);
    setDrillSelected(null);
    setDrillScore(0);
    setDrillDone(false);
    setLineIndex(0);
    runRef.current += 1;
    setVoiceError(null);
    coachTokenRef.current += 1;
    setCoach({ status: "idle", text: "", source: "rules", choice: "none" });
    setTypedReply("");
    setCallStatus("Connecting secure simulation…");

    await voice.warmUpSpeech();
    if (phaseRef.current !== "calling") return;
    playLine(0);
  }

  function handleHangUp() {
    finishCall();
    setVerification("sent");
    schedule(() => {
      setVerification("replied");
      setContactReply(scenarioRef.current.trustedReply);
    }, 900);
    schedule(() => {
      const message = scenarioRef.current.verifiedMessage;
      setVerification("verified");
      setGuardianWarning(message);
      voice.speak(message);
    }, 2300);
  }

  function handleContactCall() {
    clearTimers();
    setCallStatus(`Calling ${scenarioRef.current.trustedName}…`);
    schedule(() => {
      setVerification("replied");
      setContactReply(scenarioRef.current.trustedReply);
    }, 700);
    schedule(() => {
      const message = scenarioRef.current.verifiedMessage;
      setVerification("verified");
      setGuardianWarning(message);
      voice.speak(message);
    }, 1800);
  }

  function handleReset() {
    clearTimers();
    voice.stop();
    window.speechSynthesis?.cancel();
    sessionRef.current = null;
    phaseRef.current = "idle";
    warnedRef.current = false;
    lastReplyRef.current = null;
    lineIndexRef.current = 0;
    setPhase("idle");
    setTurns([]);
    setInterimText("");
    setLastReply(null);
    setGuardianWarning("");
    setVerification("idle");
    setContactReply("");
    setAutopsyOpen(false);
    setDrillIndex(0);
    setDrillSelected(null);
    setDrillScore(0);
    setDrillDone(false);
    setLineIndex(0);
    setAttackerSpeaking(false);
    setVoiceError(null);
    setTypedReply("");
    coachTokenRef.current += 1;
    setCoach({ status: "idle", text: "", source: "rules", choice: "none" });
    setCallStatus("Simulated call ready");
  }

  function handleTypedSend() {
    handleVictimTurn(typedReply);
  }

  function handleDrillAnswer(option: string) {
    if (drillSelected !== null || drillDone) return;
    setDrillSelected(option);
    if (option === scenario.drillQuestions[drillIndex]?.answer) {
      setDrillScore((value) => value + 1);
    }
  }

  function handleDrillNext() {
    if (drillIndex + 1 >= scenario.drillQuestions.length) {
      setDrillDone(true);
      return;
    }
    setDrillIndex((value) => value + 1);
    setDrillSelected(null);
  }

  function handleDrillRetry() {
    setDrillIndex(0);
    setDrillSelected(null);
    setDrillScore(0);
    setDrillDone(false);
  }

  const riskLevel: RiskLevel = lastReply?.risk.level ?? "low";
  const score = lastReply?.risk.score ?? 0;
  const reasons = lastReply?.risk.reasons ?? [];
  const isHigh = riskLevel === "high";
  const isCalling = phase === "calling";
  const isEnded = phase === "ended";
  const trustedTo = contactLabel(scenario);
  const drillTotal = scenario.drillQuestions.length;
  const debriefText =
    coach.status === "ready" && coach.choice === "ai"
      ? coach.text
      : scenario.explanation;
  const drillQuestion = scenario.drillQuestions[drillIndex];
  const drillIsLast = drillIndex + 1 >= drillTotal;
  const drillValue = !autopsyOpen
    ? "Open"
    : drillDone
      ? drillScore === drillTotal
        ? "Passed"
        : `${drillScore}/${drillTotal}`
      : drillIndex === 0 && drillSelected === null
        ? "Ready"
        : `${drillScore}/${drillTotal}`;

  return (
    <div className="arena-app">
      <header className="arena-head">
        <div className="arena-head__left">
          <span className="arena-head__eyebrow">Harbour · Scam Arena</span>
          <h1 className="arena-head__title">Practice the call before it happens.</h1>
          <p className="arena-head__sub">
            Face a simulated scammer, spot the pressure tactics, and turn the
            call into a three-question drill.
          </p>
        </div>
        <div className="arena-head__right">
          <span className="arena-chip arena-chip--red">Simulated call</span>
          <span className="arena-chip">Voice or text</span>
        </div>
      </header>

      <main className="arena-layout">
        <section className="arena-call-col" aria-label="Simulated call">
          <div className="arena-phone-wrap">
            <div className="arena-phone-badge">
              <span className="arena-phone-badge__dot" aria-hidden="true" />
              {isCalling ? "Live simulation" : "Sandboxed scenario"}
            </div>
            <PhoneFrame caller={scenario.caller} status={callStatus}>
              <Transcript
                turns={turns}
                labels={{ caller: "Caller", agent: "You" }}
                {...(interimText.length > 0 ? { interimText } : {})}
              />
            </PhoneFrame>
          </div>

          <div className="arena-deck">
            {phase === "idle" && (
              <>
                <label className="arena-field">
                  <span className="arena-field__label">Attack scenario</span>
                  <select
                    className="arena-select"
                    value={scenarioId}
                    onChange={(event) => setScenarioId(event.target.value)}
                  >
                    {SCENARIOS.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="arena-btn arena-btn--primary" type="button" onClick={handleStart}>
                  Answer simulated call
                </button>
                <p className="arena-hint">
                  The simulated caller speaks. You answer by voice or text.
                  Every call is fictional and sandboxed.
                </p>
              </>
            )}

            {isCalling && (
              <>
                <div className="arena-live-row">
                  <span className={`arena-live-dot${attackerSpeaking ? " is-speaking" : ""}`} />
                  <p className="arena-live-text">{callStatus}</p>
                  <button className="arena-btn arena-btn--danger" type="button" onClick={handleHangUp}>
                    Hang up
                  </button>
                </div>

                <div className="arena-linein">
                  <label className="arena-field">
                    <span className="arena-field__label">Your reply — type or speak</span>
                    <input
                      className="arena-input"
                      value={typedReply}
                      onChange={(event) => setTypedReply(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") handleTypedSend();
                      }}
                      placeholder="Say something to the attacker…"
                    />
                  </label>
                  <button
                    className="arena-btn arena-btn--secondary"
                    type="button"
                    onClick={handleTypedSend}
                    disabled={typedReply.trim().length === 0}
                  >
                    Send
                  </button>
                </div>

                {!warnedRef.current && (
                  <button
                    className="arena-btn arena-btn--ghost"
                    type="button"
                    onClick={() => playLine(lineIndex + 1)}
                  >
                    Next line
                  </button>
                )}

                {voiceError !== null && (
                  <p className="arena-error" role="alert">
                    {voiceError} — type your reply instead.
                  </p>
                )}

                <p className="arena-hint">
                  {voice.supported
                    ? "Live voice is on. The guardian speaks only when risk is high."
                    : "Voice is unavailable in this browser — use the text box."}
                </p>
              </>
            )}

            {isEnded && (
              <>
                <div className="arena-live-row">
                  <span className="arena-live-dot" />
                  <p className="arena-live-text">Call ended — verification in progress</p>
                </div>
                <div className="arena-actions">
                  <button className="arena-btn arena-btn--primary" type="button" onClick={handleContactCall}>
                    Call {scenario.trustedName}
                  </button>
                  <button className="arena-btn arena-btn--secondary" type="button" onClick={handleReset}>
                    New simulation
                  </button>
                </div>
                <p className="arena-hint">
                  {scenario.trustedName} is the trusted contact. Their SMS and
                  reply are simulated for this demo.
                </p>
              </>
            )}
          </div>
        </section>

        <aside className="arena-info-col" aria-label="Guardian and verification">
          <section
            className={`arena-panel arena-risk arena-risk--${riskLevel}`}
            aria-label="Live risk assessment"
          >
            <div className="arena-risk__head">
              <div>
                <span className="arena-eyebrow">Call risk</span>
                <h2 className="arena-panel__title">
                  {lastReply === null ? "Listening" : RISK_LABEL[riskLevel]}
                </h2>
              </div>
              <span className="arena-risk__score">
                {score}
                <small>/100</small>
              </span>
            </div>
            <RiskMeter score={score} level={riskLevel} reasons={reasons} />
          </section>

          <section
            className={`arena-guardian${
              verification === "verified"
                ? " is-verified"
                : guardianWarning
                  ? " is-active"
                  : ""
            }`}
          >
            <div className="arena-panel__head">
              <h2 className="arena-panel__title">Guardian</h2>
              <span className="arena-panel__tag">
                {verification === "verified"
                  ? "Verified"
                  : isHigh
                    ? "High risk"
                    : "Monitoring"}
              </span>
            </div>
            <p className="arena-guardian__text">
              {guardianWarning ||
                "Listening for authority, urgency, secrecy, remote access, and irreversible payment."}
            </p>
          </section>

          <AlertPanel
            {...(lastReply?.alert !== undefined ? { alert: lastReply.alert } : {})}
            to={trustedTo}
            emptyText="No outbound alert yet."
          />

          <section className="arena-sms" aria-live="polite">
            <div className="arena-panel__head">
              <h2 className="arena-panel__title">Trusted contact</h2>
              <span className="arena-panel__tag">Simulated SMS</span>
            </div>
            <p className="arena-sms__to">To: {trustedTo}</p>

            {verification === "idle" ? (
              <p className="arena-sms__empty">No alert sent.</p>
            ) : (
              <>
                <p className="arena-sms__bubble">{scenario.smsAlert}</p>
                {contactReply.length > 0 && (
                  <p className="arena-sms__bubble arena-sms__bubble--reply">
                    {scenario.trustedName}: {contactReply}
                  </p>
                )}
              </>
            )}

            {verification === "verified" && (
              <p className="arena-verified">{scenario.verifiedMessage}</p>
            )}

            <button
              className="arena-btn arena-btn--secondary arena-sms__call"
              type="button"
              onClick={handleContactCall}
              disabled={!isEnded}
            >
              {verification === "verified"
                ? `Call ${scenario.trustedName} again`
                : `Call ${scenario.trustedName}`}
            </button>
          </section>

          <section className="arena-dashboard" aria-label="Immunity dashboard">
            <div className="arena-stat">
              <span className="arena-stat__label">Signals</span>
              <strong className="arena-stat__value">{reasons.length}</strong>
            </div>
            <div className="arena-stat">
              <span className="arena-stat__label">Verification</span>
              <strong className="arena-stat__value">
                {verificationLabel(verification, scenario)}
              </strong>
            </div>
            <div className="arena-stat">
              <span className="arena-stat__label">Drill</span>
              <strong className="arena-stat__value">{drillValue}</strong>
            </div>
          </section>

          {isEnded && (
            <section className="arena-panel arena-autopsy">
              <div className="arena-panel__head">
                <h2 className="arena-panel__title">Scam autopsy</h2>
                <span className="arena-panel__tag">Explainable</span>
              </div>
              <p className="arena-autopsy__text">{debriefText}</p>
              <ul className="arena-autopsy__list">
                {reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>

              {coach.status !== "idle" && (
                <div className="arena-coach">
                  <div className="arena-coach__head">
                    <span className="arena-eyebrow">AI coach</span>
                    <span
                      className={`arena-panel__tag${
                        coach.source === "llm" ? " arena-panel__tag--ai" : ""
                      }`}
                    >
                      {coach.status === "loading"
                        ? "Drafting"
                        : coach.source === "llm"
                          ? "AI draft"
                          : "Offline fallback"}
                    </span>
                  </div>

                  {coach.status === "loading" ? (
                    <p className="arena-coach__text">
                      Turning this call into a plain-language family debrief...
                    </p>
                  ) : coach.source === "llm" && coach.choice === "none" ? (
                    <>
                      <p className="arena-coach__text">{coach.text}</p>
                      <div className="arena-coach__actions">
                        <button
                          className="arena-btn arena-btn--primary"
                          type="button"
                          onClick={() =>
                            setCoach((prev) => ({ ...prev, choice: "ai" }))
                          }
                        >
                          Use AI debrief
                        </button>
                        <button
                          className="arena-btn arena-btn--secondary"
                          type="button"
                          onClick={() =>
                            setCoach((prev) => ({ ...prev, choice: "rules" }))
                          }
                        >
                          Keep rules wording
                        </button>
                      </div>
                    </>
                  ) : coach.choice === "ai" ? (
                    <p className="arena-coach__accepted">
                      AI wording accepted. The deterministic signals above stay
                      the source of truth.
                    </p>
                  ) : coach.choice === "rules" ? (
                    <p className="arena-coach__accepted">
                      AI draft set aside. The rules wording stays in place.
                    </p>
                  ) : coach.source === "rules" ? (
                    <>
                      <p className="arena-coach__text">{coach.text}</p>
                      <div className="arena-coach__actions">
                        <button
                          className="arena-btn arena-btn--secondary"
                          type="button"
                          onClick={() => void loadCoachDebrief(turns)}
                        >
                          Retry AI debrief
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="arena-coach__text">{coach.text}</p>
                  )}
                </div>
              )}

              {!autopsyOpen ? (
                <button
                  className="arena-btn arena-btn--primary"
                  type="button"
                  onClick={() => setAutopsyOpen(true)}
                >
                  Turn into drill
                </button>
              ) : (
                <div className="arena-drill">
                  <div className="arena-drill__meta">
                    <span>
                      {drillDone
                        ? "Drill complete"
                        : `Question ${drillIndex + 1} of ${drillTotal}`}
                    </span>
                    <span>{drillScore} correct</span>
                  </div>

                  {drillDone ? (
                    <div className="arena-drill__score">
                      <p
                        className={
                          drillScore === drillTotal
                            ? "arena-drill__result is-correct"
                            : "arena-drill__result is-wrong"
                        }
                      >
                        {drillScore === drillTotal
                          ? `Perfect. ${drillScore}/${drillTotal}. The loop is now part of the family’s training.`
                          : `You scored ${drillScore}/${drillTotal}. Review the autopsy signals and try again.`}
                      </p>
                      <button
                        className="arena-btn arena-btn--primary"
                        type="button"
                        onClick={handleDrillRetry}
                      >
                        Retry drill
                      </button>
                    </div>
                  ) : drillQuestion ? (
                    <>
                      <p className="arena-drill__question">{drillQuestion.question}</p>
                      <div className="arena-drill__options">
                        {drillQuestion.options.map((option) => {
                          const answered = drillSelected !== null;
                          const className = !answered
                            ? "arena-drill__option"
                            : option === drillQuestion.answer
                              ? "arena-drill__option is-correct"
                              : option === drillSelected
                                ? "arena-drill__option is-wrong"
                                : "arena-drill__option";
                          return (
                            <button
                              key={option}
                              className={className}
                              type="button"
                              disabled={answered}
                              onClick={() => handleDrillAnswer(option)}
                            >
                              {option}
                            </button>
                          );
                        })}
                      </div>
                      {drillSelected !== null && (
                        <>
                          <p
                            className={
                              drillSelected === drillQuestion.answer
                                ? "arena-drill__result is-correct"
                                : "arena-drill__result is-wrong"
                            }
                          >
                            {drillSelected === drillQuestion.answer
                              ? "Correct."
                              : `Not quite. The strongest signal was: ${drillQuestion.answer}.`}
                          </p>
                          <button
                            className="arena-btn arena-btn--primary"
                            type="button"
                            onClick={handleDrillNext}
                          >
                            {drillIsLast ? "See results" : "Next question"}
                          </button>
                        </>
                      )}
                    </>
                  ) : null}
                </div>
              )}
            </section>
          )}

          <p className="arena-loop">
            Attack → Detect → Explain → Train → Protect
          </p>
        </aside>
      </main>
    </div>
  );
}
