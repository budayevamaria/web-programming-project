import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useNavigate } from 'react-router-dom';
import { extractWeeklyWorkload, formatDuration } from '../utils/workloadData.js';

function ResultCard({ title, subtitle, result }) {
  return (
    <section className="wf-work-card">
      <h2>{title}</h2>
      <p className="wf-subtitle">{subtitle}</p>
      {result ? (
        <div className="hs-markdown wf-report">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{result}</ReactMarkdown>
        </div>
      ) : (
        <p className="wf-footnote">
          No data yet. Send a request to HomeSync AI to generate this analysis.
        </p>
      )}
    </section>
  );
}

export default function WorkloadFairness({ calculation, fairness }) {
  const navigate = useNavigate();
  const people = extractWeeklyWorkload(calculation);
  const total = people.reduce((sum, person) => sum + person.minutes, 0);
  const maxMinutes = Math.max(1, ...people.map((person) => person.minutes));
  const gap = people.length > 1
    ? Math.max(...people.map((person) => person.minutes)) - Math.min(...people.map((person) => person.minutes))
    : null;

  return (
    <div className="wf-page">
      {people.length > 0 && (
        <section className="wf-visual-panel">
          <div className="wf-visual-heading">
            <div>
              <span className="hs-eyebrow">WEEKLY OVERVIEW</span>
              <h2>How household work is shared</h2>
              <p>Calculated from the tasks and durations reported to HomeSync AI.</p>
            </div>
            <div className="wf-total-chip">
              <strong>{formatDuration(total)}</strong>
              <span>known work / week</span>
            </div>
          </div>

          <div className="wf-chart">
            {people.map((person, index) => (
              <div className="wf-chart-person" key={person.name}>
                <div className="wf-chart-meta">
                  <strong>{person.name}</strong>
                  <span>{formatDuration(person.minutes)} <small>({person.minutes} min)</small></span>
                </div>
                <div className="wf-chart-track">
                  <div
                    className={`wf-chart-fill ${index % 2 ? 'fill-olive' : 'fill-lavender'}`}
                    style={{ width: `${Math.max(2, (person.minutes / maxMinutes) * 100)}%` }}
                  />
                </div>
                <small className="wf-chart-share">
                  {total ? `${Math.round((person.minutes / total) * 100)}% of known physical time` : ''}
                </small>
              </div>
            ))}
          </div>

          <div className="wf-summary-stats">
            <div><span>Total known time</span><strong>{formatDuration(total)}</strong></div>
            {gap !== null && <div><span>Difference between highest and lowest</span><strong>{formatDuration(gap)}</strong></div>}
            <div><span>Mental workload</span><strong>Not yet quantified</strong></div>
          </div>
          <p className="wf-chart-disclaimer">
            This chart represents reported physical task time only. It does not measure effort,
            intensity, mental load or the fairness of the entire household arrangement.
          </p>
        </section>
      )}

      <div className="wf-columns">
        <ResultCard
          title="Workload calculation"
          subtitle="Verified weekly workload based on reported tasks and durations."
          result={calculation}
        />
        <ResultCard
          title="Fairness analysis"
          subtitle="Evidence-based assessment of household workload distribution."
          result={fairness}
        />
      </div>

      <section className="wf-insight">
        <h2>Fair doesn’t have to mean equal.</h2>
        <p>
          Review the available evidence, missing information and possible
          workload imbalances before making changes.
        </p>
        <button type="button" onClick={() => navigate('/ai/recommendations')}>
          See AI recommendations →
        </button>
      </section>

      <section className="wf-about">
        <h3>About these numbers</h3>
        <p>
          Calculations use reported task frequency and duration.
          Missing information is not replaced with estimates.
          Physical time and mental load are considered separately.
        </p>
        <small>HomeSync AI analysis · Results depend on the information provided.</small>
      </section>
    </div>
  );
}
