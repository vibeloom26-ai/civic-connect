"use client";
import Link from "next/link";
import { homeCopy } from "./home-copy";
import { useCopy, useLanguage } from "./shell";

export default function Home() {
  const t = useCopy();
  const h = homeCopy[useLanguage()];
  return (
    <>
      <section className="home-hero">
        <div className="home-hero-copy">
          <p className="eyebrow-pill">
            <span className="eyebrow-dot" /> {t.demo}
          </p>
          <h1>{t.title}</h1>
          <p className="lead">{t.intro}</p>
          <div className="hero-actions">
            <Link className="action-primary" href="/operations">
              {h.operations} <span aria-hidden="true">↗</span>
            </Link>
            <Link className="action-secondary" href="/connection">
              {h.connection} <span aria-hidden="true">→</span>
            </Link>
          </div>
          <p className="hero-caveat">{h.caveat}</p>
        </div>
        <div className="journey-preview" aria-label={t.process}>
          <div className="preview-topline">
            <span>{h.caseJourney}</span>
            <span className="preview-live">{h.localPrototype}</span>
          </div>
          <div className="preview-ticket">
            <span className="ticket-mark">CC</span>
            <div>
              <small>{h.residentReport}</small>
              <strong>{h.verifiedOutcome}</strong>
            </div>
          </div>
          <div className="preview-steps">
            {t.steps.map((step, index) => (
              <div className="preview-step" key={step}>
                <span className="step-number">0{index + 1}</span>
                <p>{step}</p>
              </div>
            ))}
          </div>
          <div className="preview-foot">
            <span className="preview-indicator" /> {h.history}
          </div>
        </div>
      </section>
      <section className="overview-section" aria-labelledby="overview-title">
        <div className="section-heading">
          <div>
            <p className="section-kicker">{h.currentDemo}</p>
            <h2 id="overview-title">{h.clearerPath}</h2>
          </div>
          <p>{h.oneWorkflow}</p>
        </div>
        <div className="capability-grid">
          <article className="capability-card">
            <span className="capability-icon" aria-hidden="true">
              ＋
            </span>
            <span className="capability-label">{h.citizen}</span>
            <h3>{h.reportTitle}</h3>
            <p>{h.reportText}</p>
          </article>
          <article className="capability-card">
            <span className="capability-icon" aria-hidden="true">
              ⌖
            </span>
            <span className="capability-label">{h.routing}</span>
            <h3>{h.routeTitle}</h3>
            <p>{h.routeText}</p>
          </article>
          <article className="capability-card">
            <span className="capability-icon" aria-hidden="true">
              ✓
            </span>
            <span className="capability-label">{h.accountability}</span>
            <h3>{h.closeTitle}</h3>
            <p>{h.closeText}</p>
          </article>
        </div>
      </section>
      <section className="oversight-strip">
        <div>
          <p className="section-kicker">{h.roleOversight}</p>
          <h2>{t.process}</h2>
        </div>
        <p>{t.oversight}</p>
      </section>
      <section className="scope-note">
        <strong>{h.boundary}</strong>
        <p>{h.boundaryText}</p>
      </section>
    </>
  );
}
