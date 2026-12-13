"use client";
import { useCopy } from "./shell";
export default function Home() {
  const t = useCopy();
  return (
    <>
      <section className="intro">
        <p className="kicker">{t.demo}</p>
        <h1>{t.title}</h1>
        <p className="lead">{t.intro}</p>
      </section>
      <section className="journey">
        <div>
          <h2>{t.process}</h2>
          <p>{t.oversight}</p>
          <p className="scope">{t.scope}</p>
        </div>
        <ol>
          {t.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
    </>
  );
}
