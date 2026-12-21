import type { CSSProperties } from "react";
import type { RiskLevel } from "@harbour/engine";

// ---------------------------------------------------------------------------
// RiskMeter
//
// 20-segment bar with a score marker, a level stamp (word + shape + color),
// and a list of signals. Content only: the app supplies the surrounding panel.
// Props, exports, and ARIA contract (role="meter", aria-valuenow/min/max,
// aria-label, aria-describedby) are unchanged.
// --harbour-score is set as an inline custom property for the marker position.
// ---------------------------------------------------------------------------

export interface RiskMeterProps {
  score: number;
  level: RiskLevel;
  reasons: string[];
}

const LEVEL_LABEL: Record<RiskLevel, string> = {
  low: "Low risk",
  medium: "Medium risk",
  high: "High risk",
};

const LEVEL_STAMP: Record<RiskLevel, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

export function RiskMeter({ score, level, reasons }: RiskMeterProps) {
  const levelId = "harbour-risk-level";
  const clampedScore = Math.min(100, Math.max(0, score));

  return (
    <section className="harbour-risk-meter" aria-label="Risk assessment">
      {/* Header: THREAT LEVEL + stamp */}
      <div className="harbour-risk-meter__header">
        <span className="harbour-risk-meter__label">Threat level</span>
        <span
          id={levelId}
          className={`harbour-risk-meter__level harbour-risk-meter__level--${level}`}
          aria-label={LEVEL_LABEL[level]}
        >
          {LEVEL_STAMP[level]}
        </span>
      </div>

      {/* Segmented bar with a score marker */}
      <div
        role="meter"
        aria-valuenow={clampedScore}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Risk score: ${clampedScore} out of 100`}
        aria-describedby={levelId}
        className="harbour-risk-meter__track"
      >
        <div
          className={`harbour-risk-meter__fill harbour-risk-meter__fill--${level}`}
          style={{ width: `${clampedScore}%` }}
          aria-hidden="true"
        />
        {/* Marker at the score position */}
        <div
          className="harbour-risk-meter__needle"
          style={{ "--harbour-score": `${clampedScore}%` } as CSSProperties}
          aria-hidden="true"
        />
      </div>

      {/* Signals list */}
      {reasons.length > 0 && (
        <>
          <p className="harbour-risk-meter__signals-heading" aria-hidden="true">
            Signals detected
          </p>
          <ul
            className="harbour-risk-meter__reasons"
            aria-label="Risk signals detected"
          >
            {reasons.map((reason) => (
              <li
                key={reason}
                className={`harbour-risk-meter__reason harbour-risk-meter__reason--${level}`}
              >
                {reason}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
