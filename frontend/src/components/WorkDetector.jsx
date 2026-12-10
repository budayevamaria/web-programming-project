/**
 * Invisible work detector: shared pieces for the Task analyzer, the task form and the
 * responsibility form. The model lives in the ML service (scikit-learn); people's answers
 * are saved and used to retrain it.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Brain, Check, ScanSearch, Sparkles } from 'lucide-react';
import { post } from '../lib/api';
import { MENTAL, translated } from '../lib/format';
import { t as tr } from '../lib/i18n';

// Texts translate when read (WORK.physical.label in Russian shows Russian)
export const WORK = translated({
  physical: { label: 'Physical work', short: 'Doing', blurb: 'Hands-on: cooking, cleaning, driving, caring', color: '#f1cfae' },
  planning: { label: 'Planning', short: 'Planning', blurb: MENTAL.planning.blurb, color: MENTAL.planning.color },
  remembering: { label: 'Remembering', short: 'Remembering', blurb: MENTAL.remembering.blurb, color: MENTAL.remembering.color },
  organizing: { label: 'Organizing', short: 'Organizing', blurb: 'Book, order, sort out the admin', color: MENTAL.organizing.color },
  coordinating: { label: 'Coordinating', short: 'Coordinating', blurb: MENTAL.coordinating.blurb, color: MENTAL.coordinating.color },
});
export const WORK_KEYS = Object.keys(WORK);
export const pct = (p) => `${Math.round((p || 0) * 100)}%`;

/** Same normalisation as the server, to remember which texts were answered. */
export const workKey = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();

/**
 * Live detection while typing (debounced; stale answers are dropped).
 * @param {string|string[]} input one text or a list
 */
export function useWorkDetect(input, { enabled = true, delay = 350, min = 3 } = {}) {
  const [state, setState] = useState({ results: null, model: null, loading: false, error: null });
  const seq = useRef(0);
  const texts = (Array.isArray(input) ? input : [input]).map((t) => String(t || '').trim()).filter((t) => t.length >= min).slice(0, 50);
  const sig = texts.join('\n');

  useEffect(() => {
    if (!enabled || !texts.length) {
      seq.current += 1;
      setState({ results: null, model: null, loading: false, error: null });
      return undefined;
    }
    const id = ++seq.current;
    setState((s) => ({ ...s, loading: true }));
    const t = setTimeout(() => {
      post('/work/detect', { texts })
        .then((r) => id === seq.current && setState({ results: r.results, model: r.model, loading: false, error: null }))
        .catch((error) => id === seq.current && setState((s) => ({ ...s, loading: false, error })));
    }, delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, enabled]);

  const refresh = () => {
    const id = ++seq.current;
    post('/work/detect', { texts }).then((r) => id === seq.current && setState({ results: r.results, model: r.model, loading: false, error: null })).catch(() => {});
  };
  return { ...state, texts, refresh };
}

export function saveWorkLabel({ text, label, result, source }) {
  return post('/work/labels', {
    text,
    label,
    predicted: result && !result.taught ? result.label : null,
    confidence: result && !result.taught ? result.confidence : null,
    source,
  });
}

/** One colour chip for a kind of work. */
export function WorkChip({ label, children }) {
  const w = WORK[label];
  if (!w) return null;
  return (
    <span className="work-chip" style={{ background: w.color }}>
      {children || w.short}
    </span>
  );
}

/** A task's kind of work, as stored on the task. */
export function TaskWorkChip({ work }) {
  if (!work || !WORK[work.label]) return null;
  const sure = work.confident || work.source === 'person' || work.source === 'family';
  return (
    <span className={`work-chip ${sure ? '' : 'guess'}`} style={{ background: WORK[work.label].color }}
      title={sure ? WORK[work.label].label : tr('{kind}? HomeSync isn’t sure', { kind: WORK[work.label].label })}>
      {WORK[work.label].short}{sure ? '' : '?'}
    </span>
  );
}

/** A thin bar split by probability. */
export function StackedBar({ probabilities, height = 8 }) {
  return (
    <div className="work-stack" style={{ height }} aria-hidden="true">
      {WORK_KEYS.map((k) => (
        <span key={k} style={{ width: pct(probabilities?.[k]), background: WORK[k].color }} />
      ))}
    </div>
  );
}

/** One row per kind of work, with its probability. */
export function ProbabilityBars({ probabilities, highlight }) {
  const keys = [...WORK_KEYS].sort((a, b) => (probabilities?.[b] || 0) - (probabilities?.[a] || 0));
  return (
    <div className="work-bars" role="list">
      {keys.map((k) => (
        <div key={k} className={`work-bar ${k === highlight ? 'on' : ''}`} role="listitem">
          <span className="name">{WORK[k].label}</span>
          <span className="track"><span style={{ width: pct(probabilities?.[k]), background: WORK[k].color }} /></span>
          <span className="val">{pct(probabilities?.[k])}</span>
        </div>
      ))}
    </div>
  );
}

/** "Which is it?" buttons: the answer is saved and teaches the model. */
export function AskKind({ text, result, source = 'detector', question = 'Which kind of work is it?', onAnswered, onPick, compact }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  async function answer(label) {
    setBusy(label);
    setError(null);
    try {
      if (onPick) await onPick(label);
      else await saveWorkLabel({ text, label, result, source });
      onAnswered?.(label);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  }
  return (
    <div className={`ask-kind ${compact ? 'compact' : ''}`}>
      {question && <div className="small semibold">{question}</div>}
      <div className="ask-options">
        {WORK_KEYS.map((k) => (
          <button key={k} type="button" className="ask-option" disabled={Boolean(busy)} onClick={() => answer(k)}
            style={{ '--c': WORK[k].color }} aria-label={`${WORK[k].label}: ${WORK[k].blurb}`}>
            <i style={{ background: WORK[k].color }} />
            {k === 'physical' ? tr('Doing it (a chore)') : WORK[k].label}
          </button>
        ))}
      </div>
      {error && <div className="error-text">{error.message}</div>}
    </div>
  );
}

const responsibilityLink = (text, category) =>
  `/app/mental-load/new?title=${encodeURIComponent(text)}${category && category !== 'physical' ? `&category=${category}` : ''}`;

/**
 * Under the title of a new chore: "This looks like mental load, save it as a responsibility?"
 * When the model is unsure it asks; every answer is saved as training data.
 */
/**
 * Live analysis of a title while it is typed, shared by the hint and the analyzer panel of the
 * task form (one request for both). `chosen` is the answer the person gave for this exact title.
 */
export function useTitleAnalysis(title) {
  const { results, model, loading } = useWorkDetect(title, { delay: 450, min: 4 });
  const [answered, setAnswered] = useState({}); // key -> label the person chose
  const key = workKey(title || '');
  const r = results?.[0] && workKey(results[0].text) === key ? results[0] : null;
  return {
    result: r,
    model,
    loading,
    title,
    chosen: answered[key],
    answer: (label) => setAnswered((a) => ({ ...a, [key]: label })),
  };
}

/** The Task analyzer inside the task form: kind of work, how sure, all five probabilities. */
export function TaskAnalyzerPanel({ analysis }) {
  const { result: r, model, loading, chosen, title } = analysis;
  const typed = String(title || '').trim().length >= 4;
  const label = chosen || r?.label;
  let verdict = null;
  if (r) {
    if (chosen) verdict = <>{tr('You said:')}{' '}<b>{WORK[chosen].label}</b></>;
    else if (r.taught) verdict = <>{tr('Your family marked this as')}{' '}<b>{WORK[r.taught.label].label}</b></>;
    else if (r.confident) verdict = <><b>{WORK[r.label].label}</b>{' '}{tr('· {pct} sure', { pct: pct(r.confidence) })}</>;
    else verdict = <>{tr('Not sure yet · best guess')}{' '}<b>{WORK[r.label].label.toLowerCase()}</b> ({pct(r.confidence)})</>;
  }
  const sure = r && (chosen || r.taught || r.confident);
  return (
    <section className="card stack-sm analyzer-panel" aria-live="polite">
      <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
        <h2 className="h4 row" style={{ margin: 0, gap: 8 }}><ScanSearch size={16} />{' '}{tr('Task analyzer')}</h2>
        {loading && typed && <span className="tiny muted">{tr('analyzing…')}</span>}
      </div>
      {!typed ? (
        <p className="small muted" style={{ margin: 0 }}>{tr('Start typing the title to see what kind of work it is: the doing, or the thinking behind it.')}</p>
      ) : !r ? (
        <p className="small muted" style={{ margin: 0 }}>{tr('Analyzing “{trim}”…', { trim: title.trim() })}</p>
      ) : (
        <>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            {sure ? <WorkChip label={label} /> : <span className="work-chip unsure">{tr('Not sure')}</span>}
            <span className="small">{verdict}</span>
          </div>
          <div className="tiny muted">
            {sure
              ? label === 'physical'
                ? tr('Physical work: it fits here as a chore.')
                : tr('Mental load: the thinking counts more when it’s saved as a responsibility.')
              : tr('Answer the question under the title and HomeSync learns from it.')}
          </div>
          {(chosen || r.taught) && <div className="tiny muted" style={{ marginTop: 4 }}>{tr('What the model thought:')}</div>}
          <ProbabilityBars probabilities={r.probabilities} highlight={chosen || r.taught ? r.label : label} />
          {model?.source === 'rules' && <div className="tiny muted">{tr('The ML service is offline: rough keyword guess.')}</div>}
        </>
      )}
      <Link to="/app/analyzer" className="tiny muted" style={{ textDecoration: 'underline', textUnderlineOffset: 2 }}>{tr('Analyze a whole to-do list →')}</Link>
    </section>
  );
}

export function TaskFormWorkHint({ analysis }) {
  const navigate = useNavigate();
  const { result: r, model, chosen, answer, title } = analysis;
  if (!r) return null;
  const label = chosen || r.label;

  if (chosen === 'physical' || (!chosen && r.confident && label === 'physical')) {
    return chosen ? <div className="work-hint quiet"><Check size={13} />{' '}{tr('Thanks, HomeSync will remember this is a chore.')}</div> : null;
  }

  async function switchToResponsibility() {
    if (!chosen && !r.taught) {
      // Accepting the suggestion confirms it; ignore failures, the move matters more
      await saveWorkLabel({ text: title, label, result: r, source: 'task-form' }).catch(() => {});
    }
    navigate(responsibilityLink(title, label));
  }

  if (!chosen && !r.confident) {
    return (
      <div className="work-hint ask">
        <div className="small">
          <Sparkles size={13} style={{ verticalAlign: '-2px', marginRight: 6 }} />{tr('Is this the')}{' '}<b>{tr('doing')}</b>{tr(', or the')}{' '}<b>{tr('thinking')}</b>{' '}{tr('behind it? HomeSync isn’t sure')}{model?.source === 'ml' ? ` (${tr('best guess: {kind}, {pct}', { kind: WORK[r.label].label.toLowerCase(), pct: pct(r.confidence) })})` : ''}.
        </div>
        <AskKind text={title} result={r} source="task-form" question={null} compact onAnswered={answer} />
      </div>
    );
  }

  return (
    <div className="work-hint mental" role="status">
      <Brain size={18} style={{ flex: 'none' }} />
      <div className="stack-xs" style={{ flex: 1 }}>
        <div className="small">
          {r.taught && !chosen ? (
            <>{tr('Your family marked this as')}{' '}<b>{WORK[label].label.toLowerCase()}</b>{r.taught.by ? ` (${r.taught.by})` : ''}.</>
          ) : chosen ? (
            <>{tr('Got it:')}{' '}<b>{WORK[label].label.toLowerCase()}</b>.</>
          ) : (
            <>{tr('This looks like mental load:')}{' '}<b>{WORK[label].label.toLowerCase()}</b>{' '}{tr('({pct} sure).', { pct: pct(r.confidence) })}</>
          )}{' '}{tr('Save it as a responsibility, so the thinking gets counted?')}</div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-dark btn-sm" onClick={switchToResponsibility}>{tr('Save as a responsibility')}{' '}<ArrowRight size={14} />
          </button>
          {!chosen && (
            <button type="button" className="btn btn-light btn-sm"
              onClick={() => saveWorkLabel({ text: title, label: 'physical', result: r, source: 'task-form' }).then(() => answer('physical')).catch(() => {})}>{tr('No, it’s a chore')}</button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Under the title of a new responsibility: "This sounds like a chore". */
export function ResponsibilityFormWorkHint({ title, category }) {
  const { results } = useWorkDetect(title, { delay: 450, min: 4 });
  const [answered, setAnswered] = useState({});
  const r = results?.[0];
  const key = workKey(title);
  if (!r || workKey(r.text) !== key || answered[key] || r.label !== 'physical' || !r.confident) return null;
  return (
    <div className="work-hint physical" role="status">
      <div className="small">{tr('This sounds like the')}{' '}<b>{tr('doing')}</b>{' '}{tr('({pct} sure), which HomeSync tracks as a chore.', { pct: pct(r.probabilities.physical) })}</div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <Link className="btn btn-dark btn-sm" to={`/app/tasks/new?title=${encodeURIComponent(title)}`}
          onClick={() => !r.taught && saveWorkLabel({ text: title, label: 'physical', result: r, source: 'responsibility-form' }).catch(() => {})}>{tr('Add it as a chore')}{' '}<ArrowRight size={14} />
        </Link>
        <button type="button" className="btn btn-light btn-sm"
          onClick={() => saveWorkLabel({ text: title, label: category, result: r, source: 'responsibility-form' }).then(() => setAnswered((a) => ({ ...a, [key]: category }))).catch(() => {})}>{tr('No, it’s')}{' '}{WORK[category]?.label.toLowerCase() || tr('mental load')}
        </button>
      </div>
    </div>
  );
}
