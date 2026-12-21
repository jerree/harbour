import { ThemeToggle } from "@harbour/ui";

declare global {
  interface ImportMetaEnv {
    readonly VITE_HARBOUR_URL?: string;
  }
}

const HARBOUR_URL =
  import.meta.env.VITE_HARBOUR_URL ?? "http://localhost:5174";
const ARENA_URL = `${HARBOUR_URL}?mode=arena`;

function BrandMark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 12h3.2l2-5 3.2 10 2.4-7.2L15.4 12H21"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg className="arrow" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2.75 8h10.5M9 3.75 13.25 8 9 12.25"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="m3.5 8.2 3 3 6-6.4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3.2 5.7 5.7v5c0 4.3 2.6 7.5 6.3 9.1 3.7-1.6 6.3-4.8 6.3-9.1v-5L12 3.2Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="m9.1 11.8 2 2 3.8-4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M7.1 4.5h2.3l1.2 3.2-1.8 1.5a12.3 12.3 0 0 0 5.9 5.9l1.5-1.8 3.2 1.2v2.3a1.7 1.7 0 0 1-1.9 1.7C10.8 17.7 6.3 13.2 5.4 6.4a1.7 1.7 0 0 1 1.7-1.9Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const FEATURES = [
  {
    id: "guardian",
    eyebrow: "Live call protection",
    name: "Guardian",
    summary:
      "A calm line of defense around the people you love. Harbour spots scam tactics early, explains them plainly, and warns a trusted contact when pressure rises.",
    points: [
      "Scores risk live and explains the signals",
      "Warns the person on the call and a trusted contact",
      "Keeps the deterministic engine in charge of every alert",
    ],
    href: HARBOUR_URL,
    cta: "Open Guardian",
  },
  {
    id: "arena",
    eyebrow: "Practice space",
    name: "Scam Arena",
    summary:
      "Face a realistic simulated caller, then see every tactic exposed in an autopsy. An optional AI coach drafts a plain-language family debrief, and a short drill makes the lesson stick.",
    points: [
      "Scripted scam calls with browser voice",
      "Autopsy with visible signals and an AI coach draft",
      "Three-question drill after every call",
    ],
    href: ARENA_URL,
    cta: "Enter Scam Arena",
  },
] as const;

const LOOP = [
  {
    step: "01",
    title: "Attack",
    text: "Meet a realistic simulated caller who applies urgency, secrecy, and authority.",
  },
  {
    step: "02",
    title: "Detect",
    text: "The engine scores each tactic as it appears, with reasons you can read in plain language.",
  },
  {
    step: "03",
    title: "Protect",
    text: "Guardian warns the person on the call and sends a simulated alert to a trusted contact.",
  },
  {
    step: "04",
    title: "Train",
    text: "An autopsy breaks down the play, then a short drill makes the lesson stick.",
  },
] as const;

function Header() {
  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <a className="brand" href="#top" aria-label="Harbour home">
          <span className="brand__mark">
            <BrandMark />
          </span>
          <span className="brand__name">Harbour</span>
        </a>

        <nav className="site-nav" aria-label="Primary">
          <a href="#features">Features</a>
          <a href="#loop">How it works</a>
          <a href={ARENA_URL} target="_blank" rel="noopener noreferrer">
            Scam Arena
          </a>
        </nav>

        <div className="site-header__actions">
          <ThemeToggle />
          <a
            className="btn btn--primary btn--small"
            href={HARBOUR_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Harbour
            <ArrowIcon />
          </a>
        </div>
      </div>
    </header>
  );
}

function HeroVisual() {
  return (
    <div className="hero-visual" aria-hidden="true">
      <div className="call-window">
        <div className="call-window__top">
          <div className="caller">
            <span className="caller__avatar">?</span>
            <span className="caller__copy">
              <strong>Unknown number</strong>
              <span>Incoming call · 00:42</span>
            </span>
          </div>
          <span className="status-pill status-pill--danger">High risk</span>
        </div>

        <div className="call-window__transcript">
          <div className="quote quote--caller">
            <span>Caller</span>
            <p>
              “Grandma, it’s me. I’m in trouble — please don’t tell Mom.”
            </p>
          </div>
          <div className="quote quote--guardian">
            <span>Harbour</span>
            <p>
              Payment request, secrecy, and urgency detected. Ada has been
              notified.
            </p>
          </div>
        </div>

        <div className="risk-summary">
          <div className="risk-summary__row">
            <span>Risk score</span>
            <strong>86</strong>
          </div>
          <div className="risk-summary__track">
            <span />
          </div>
          <div className="risk-summary__foot">
            <span className="live-dot" />
            Trusted contact alerted · simulated
          </div>
        </div>
      </div>

      <div className="float-card">
        <span className="float-card__icon">
          <CheckIcon />
        </span>
        <span className="float-card__copy">
          <strong>Drill complete</strong>
          <span>3 of 3 correct · tactics identified</span>
        </span>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="container hero__grid">
        <div className="hero__copy">
          <p className="eyebrow">
            <span className="live-dot" />
            Scam-call shield + rehearsal space
          </p>

          <h1 id="hero-title" className="hero__title">
            Every call screened.
            <span className="hero__title-accent">Every family prepared.</span>
          </h1>

          <p className="hero__lede">
            <strong>Harbour</strong> is a calm line of defense for families. It
            spots scam tactics live, explains what is happening in plain
            language, warns a trusted contact, and turns every call into
            practice for the next one.
          </p>

          <div className="hero__actions">
            <a
              className="btn btn--primary"
              href={ARENA_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Try Scam Arena
              <ArrowIcon />
            </a>
            <a
              className="btn btn--secondary"
              href={HARBOUR_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open Guardian
            </a>
          </div>

          <div className="hero__proof">
            <span>No signup</span>
            <span>Browser demo</span>
            <span>Alerts simulated</span>
          </div>
        </div>

        <HeroVisual />
      </div>
    </section>
  );
}

function TrustStrip() {
  return (
    <section className="trust-strip" aria-label="What makes Harbour different">
      <div className="container trust-strip__grid">
        <div className="trust-item">
          <span className="trust-item__icon">
            <ShieldIcon />
          </span>
          <div>
            <strong>Explainable by design</strong>
            <p>Risk decisions come from visible signals, not a black box.</p>
          </div>
        </div>
        <div className="trust-item">
          <span className="trust-item__icon">
            <PhoneIcon />
          </span>
          <div>
            <strong>Built for real conversation</strong>
            <p>Plain language, large type, and one clear next step.</p>
          </div>
        </div>
        <div className="trust-item">
          <span className="trust-item__icon">
            <BrandMark />
          </span>
          <div>
            <strong>Private in the browser</strong>
            <p>No account, no uploads, and no live phone access.</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className="section products" aria-labelledby="features-title">
      <div className="container">
        <div className="section-head">
          <p className="eyebrow">Inside Harbour</p>
          <h2 id="features-title" className="section-title">
            Protection and practice in one place.
          </h2>
          <p className="section-lede">
            Guardian handles the live call. Scam Arena turns the tactics into
            practice, with a deterministic engine behind both.
          </p>
        </div>

        <div className="product-grid">
          {FEATURES.map((feature) => (
            <article key={feature.id} className={`product-card product-card--${feature.id}`}>
              <div className="product-card__head">
                <span className="product-card__icon">
                  {feature.id === "arena" ? <PhoneIcon /> : <ShieldIcon />}
                </span>
                <span className="product-card__eyebrow">{feature.eyebrow}</span>
              </div>
              <h3 className="product-card__name">{feature.name}</h3>
              <p className="product-card__summary">{feature.summary}</p>
              <ul className="check-list">
                {feature.points.map((point) => (
                  <li key={point}>
                    <CheckIcon />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
              <div className="product-card__actions">
                <a
                  className="text-link"
                  href={feature.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {feature.cta}
                  <ArrowIcon />
                </a>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Loop() {
  return (
    <section id="loop" className="section loop" aria-labelledby="loop-title">
      <div className="container">
        <div className="section-head section-head--split">
          <div>
            <p className="eyebrow">The scam immunity loop</p>
            <h2 id="loop-title" className="section-title">
              From scam call to street smarts.
            </h2>
          </div>
          <p className="section-lede section-lede--right">
            Harbour does not just block a call. It explains what happened,
            warns the right person, and builds the instinct for next time.
          </p>
        </div>

        <ol className="loop-grid">
          {LOOP.map((item) => (
            <li key={item.step} className="loop-step">
              <span className="loop-step__number">{item.step}</span>
              <h3 className="loop-step__title">{item.title}</h3>
              <p className="loop-step__text">{item.text}</p>
            </li>
          ))}
        </ol>

        <div className="loop__cta">
          <a
            className="btn btn--primary"
            href={ARENA_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            Start the loop in Scam Arena
            <ArrowIcon />
          </a>
          <span>About three minutes. No account needed.</span>
        </div>
      </div>
    </section>
  );
}

function SharedEngine() {
  return (
    <section id="shared-engine" className="section" aria-labelledby="shared-engine-title">
      <div className="container">
        <div className="section-head">
          <p className="eyebrow">Shared engine</p>
          <h2 id="shared-engine-title" className="section-title">
            One deterministic engine, two apps.
          </h2>
          <p className="section-lede">
            Harbour runs on the shared call engine in <code>packages/engine</code>.
            The repo also includes <strong>Harbour Desk</strong>, a secondary
            business-receptionist demo built on the same engine. Harbour Desk is
            not part of the Slay submission.
          </p>
        </div>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section className="closing" aria-labelledby="closing-title">
      <div className="container closing__inner">
        <div className="closing__copy">
          <p className="closing__eyebrow">Practice beats panic</p>
          <h2 id="closing-title" className="closing__title">
            A family that has practiced is harder to fool.
          </h2>
          <p className="closing__text">
            Face a simulated scam caller in the Arena, then open Guardian and
            watch the same tactics get caught in real time.
          </p>
        </div>
        <div className="closing__actions">
          <a
            className="btn btn--light"
            href={ARENA_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            Enter Scam Arena
            <ArrowIcon />
          </a>
          <a
            className="btn btn--ghost-light"
            href={HARBOUR_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Guardian
          </a>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <div className="site-footer__brand">
          <span className="brand__mark brand__mark--small">
            <BrandMark />
          </span>
          <div>
            <strong>Harbour</strong>
            <span>A calm line of defense for families.</span>
          </div>
        </div>
        <nav className="site-footer__nav" aria-label="Footer">
          <a href={HARBOUR_URL} target="_blank" rel="noopener noreferrer">
            Guardian
          </a>
          <a href={ARENA_URL} target="_blank" rel="noopener noreferrer">
            Scam Arena
          </a>
        </nav>
        <p className="site-footer__note">
          Browser demo · Alerts and calls are simulated · Built for Slay Hacks
          2026
        </p>
      </div>
    </footer>
  );
}

export function App() {
  return (
    <div className="page" id="top">
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <Header />
      <main id="main" tabIndex={-1}>
        <Hero />
        <TrustStrip />
        <Features />
        <Loop />
        <SharedEngine />
        <Closing />
      </main>
      <Footer />
    </div>
  );
}
