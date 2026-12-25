import { useId } from 'react';
import Explain from '../components/Explain.jsx';

// The frame of a panel: its title, what it means, and sometimes the way to the full report.
export default function Panel({ title, explanation, hasReportLink = false, children }) {
  const id = useId();
  return (
    <section className="panel" aria-labelledby={id}>
      <header>
        <h2 id={id}>{title}</h2>
        {explanation && <Explain title={title} text={explanation} />}
        {hasReportLink && <a href="/fault-report">Full report<span className="hidden"> about {title.toLowerCase()}</span></a>}
      </header>
      {children}
    </section>
  );
}
