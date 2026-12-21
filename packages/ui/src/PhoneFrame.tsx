import type { ReactNode } from "react";

// ---------------------------------------------------------------------------
// PhoneFrame
//
// A raised device frame around a sunken screen: caller and status in the
// header, transcript content in the scrolling body.
// Props, exports, and ARIA contracts are unchanged.
// The root is <section> (not <main>) so the app can own the main landmark.
// ---------------------------------------------------------------------------

export interface PhoneFrameProps {
  /** Caller identifier — phone number, name, or "Unknown caller". */
  caller: string;
  /** Short status string shown below the caller, e.g. "Connected", "Ended". */
  status: string;
  children: ReactNode;
}

export function PhoneFrame({ caller, status, children }: PhoneFrameProps) {
  return (
    <section className="harbour-phone" aria-label="Harbour phone interface">
      {/* Screen */}
      <div className="harbour-phone__screen">
        {/* Header: caller (with the per-app line prefix) and status */}
        <header className="harbour-phone__head">
          <p className="harbour-phone__caller" aria-label={`Caller: ${caller}`}>
            {caller}
          </p>
          <div className="harbour-phone__status-wrap">
            <span className="harbour-phone__led" aria-hidden="true" />
            <p
              className="harbour-phone__status"
              aria-live="polite"
              aria-atomic="true"
            >
              {status}
            </p>
          </div>
        </header>

        {/* Transcript scroll area */}
        <div className="harbour-phone__body">{children}</div>
      </div>
    </section>
  );
}
