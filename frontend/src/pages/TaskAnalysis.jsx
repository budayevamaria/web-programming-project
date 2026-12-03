import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { extractWeeklyWorkload, formatDuration } from '../utils/workloadData.js';

export default function TaskAnalysis({ result }) {
  const workload = extractWeeklyWorkload(result);
  const total = workload.reduce((sum, item) => sum + item.minutes, 0);

  return (
    <div className="ta-page">
      {result && (
        <section className="ta-visual-summary">
          <div className="ta-visual-heading">
            <div>
              <span className="hs-eyebrow">AI ANALYSIS OVERVIEW</span>
              <h2>Household workload at a glance</h2>
            </div>
            <span className="ta-live-tag">Based on reported tasks</span>
          </div>

          <div className="ta-kpi-grid">
            <article className="ta-kpi-card ta-kpi-lavender">
              <span>People with calculated workload</span>
              <strong>{workload.length}</strong>
              <small>Based on available weekly data</small>
            </article>
            <article className="ta-kpi-card ta-kpi-olive">
              <span>Total known physical work</span>
              <strong>{formatDuration(total)}</strong>
              <small>Per week · reported tasks only</small>
            </article>
            <article className="ta-kpi-card ta-kpi-beige">
              <span>Mental load</span>
              <strong>Separate</strong>
              <small>Not inferred from physical tasks</small>
            </article>
          </div>

          {workload.length > 0 && (
            <div className="ta-mini-chart">
              <div className="ta-chart-title">
                <h3>Weekly time by person</h3>
                <span>Minutes per week</span>
              </div>
              {workload.map((item, index) => (
                <div className="ta-chart-row" key={item.name}>
                  <div className="ta-chart-label">
                    <strong>{item.name}</strong>
                    <span>{formatDuration(item.minutes)}</span>
                  </div>
                  <div className="ta-chart-track">
                    <div
                      className={`ta-chart-fill ${index % 2 ? 'fill-olive' : 'fill-lavender'}`}
                      style={{ width: `${Math.max(2, (item.minutes / Math.max(...workload.map((x) => x.minutes))) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="ta-table-card">
        <h2>The task is only part of the story.</h2>
        <p className="ta-description">
          Analysis of physical tasks, mental load and responsibility ownership
          based on information provided to HomeSync AI.
        </p>

        {result ? (
          <div className="hs-markdown ta-report">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{result}</ReactMarkdown>
          </div>
        ) : (
          <p className="ta-note">
            No task analysis yet. Open AI Assistant and describe your
            household responsibilities to generate an analysis.
          </p>
        )}
      </section>

      <section className="ta-invisible">
        <h2>Make the invisible work visible.</h2>
        <p className="ta-note">
          Physical work and mental load are analyzed separately.
          Unknown responsibilities are not treated as confirmed facts.
        </p>
      </section>
    </div>
  );
}
