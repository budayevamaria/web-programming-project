import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Brain, Check, ChevronDown, Plus, ScanSearch, Trash2, TriangleAlert } from 'lucide-react';
import { Topbar, PageHead } from '../components/Layout';
import { Empty, useApi } from '../components/ui';
import { del } from '../lib/api';
import { AskKind, ProbabilityBars, StackedBar, WORK, WORK_KEYS, WorkChip, pct, saveWorkLabel, useWorkDetect } from '../components/WorkDetector';
import { t } from '../lib/i18n';

const EXAMPLE = [
  'Cook dinner',
  'Plan meals for the week',
  'Remember the dentist on Friday',
  'Book swimming lessons for Diara',
  'Ask Maria to take the bins out',
  'Notice when we run out of milk',
  'Vacuum the living room',
  'Christmas',
].join('\n');

const asLines = (text) => text.split('\n').map((l) => l.trim()).filter((l) => l.length >= 2).slice(0, 50);

export default function TaskAnalyzer() {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(null);
  const [answered, setAnswered] = useState({}); // line -> label the person just gave
  const lines = useMemo(() => asLines(text), [text]);
  const { results, model, loading, error, refresh } = useWorkDetect(lines, { delay: 400, min: 2 });
  const info = useApi('/work/info');
  const taught = useApi('/work/labels');

  const rows = (results || []).map((r) => {
    const mine = answered[r.text];
    return mine ? { ...r, label: mine, kind: mine === 'physical' ? 'physical' : 'mental', confident: true, justAnswered: true } : r;
  });
  // Lines it isn't sure about are counted separately until someone answers
  const sure = rows.filter((r) => r.confident);
  const counts = Object.fromEntries(WORK_KEYS.map((k) => [k, sure.filter((r) => r.label === k).length]));
  const invisible = sure.length - counts.physical;
  const unsure = rows.length - sure.length;

  function onAnswered(line, label) {
    setAnswered((a) => ({ ...a, [line]: label }));
    setOpen(null);
    taught.reload();
    info.reload();
    refresh();
  }

  async function confirm(r) {
    await saveWorkLabel({ text: r.text, label: r.label, result: r, source: 'detector' }).catch(() => {});
    onAnswered(r.text, r.label);
  }

  async function forget(id) {
    await del(`/work/labels/${id}`).catch(() => {});
    taught.reload();
    info.reload();
    refresh();
  }

  const m = info.data?.metrics;
  return (
    <>
      <Topbar crumb="Task analyzer" />
      <PageHead
        title={<span className="row" style={{ gap: 12 }}>{t('Task analyzer')}{' '}<ScanSearch size={28} strokeWidth={2} /></span>}
        sub={t('The invisible work detector: write your to-do list and see the thinking hidden in it.')}
      />

      <div className="split">
        <section className="card stack" style={{ padding: 28 }}>
          <div className="row" style={{ justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <h2 className="h4" style={{ margin: 0 }}>{t('One task per line')}</h2>
            <div className="row" style={{ gap: 8 }}>
              {text && <button type="button" className="btn btn-light btn-sm" onClick={() => { setText(''); setAnswered({}); }}>{t('Clear')}</button>}
              <button type="button" className="btn btn-light btn-sm" onClick={() => setText(EXAMPLE)}>{t('Try an example')}</button>
            </div>
          </div>
          <textarea
            className="textarea analyzer-input"
            rows={Math.min(14, Math.max(6, text.split('\n').length + 1))}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'Cook dinner\nRemember the dentist on Friday\nPlan the weekend trip'}
            aria-label={t('Household tasks, one per line')}
            autoFocus
          />
          {model?.source === 'rules' && (
            <div className="work-hint ask small"><TriangleAlert size={14} />{' '}{t('The ML service is offline, so these are rough keyword guesses. Your answers are still saved.')}</div>
          )}
          {error && <div className="alert">{error.message}</div>}

          {!lines.length && <Empty>{t('Write a few household tasks above, or try the example. Each line is analyzed as you type.')}</Empty>}

          {rows.length > 0 && (
            <>
              <div className="analyzer-summary">
                <div>
                  <div className="big">{t('{invisible} of {length}', { invisible, length: rows.length })}</div>
                  <div className="small muted">{t('tasks are invisible work: planning, remembering, organizing or coordinating')}</div>
                </div>
                <div className="stack-xs" style={{ flex: 1, minWidth: 200 }}>
                  <div className="work-stack" style={{ height: 14 }}>
                    {WORK_KEYS.map((k) => <span key={k} style={{ width: `${(counts[k] / rows.length) * 100}%`, background: WORK[k].color }} />)}
                  </div>
                  <div className="row tiny muted" style={{ gap: 12, flexWrap: 'wrap' }}>
                    {WORK_KEYS.filter((k) => counts[k]).map((k) => <span key={k} className="row" style={{ gap: 4 }}><i className="work-dot" style={{ background: WORK[k].color }} />{WORK[k].short} {counts[k]}</span>)}
                    {unsure > 0 && <span>{t('· {unsure} to check', { unsure })}</span>}
                  </div>
                </div>
              </div>

              <ul className="analyzer-list" aria-busy={loading}>
                {rows.map((r, i) => {
                  const isOpen = open === i || (!r.confident && !r.justAnswered);
                  return (
                    <li key={`${r.text}-${i}`} className={`analyzer-row ${r.confident ? '' : 'unsure'}`}>
                      <button type="button" className="analyzer-head" onClick={() => setOpen(open === i ? null : i)} aria-expanded={isOpen}>
                        <span className="text">{r.text}</span>
                        <span className="row" style={{ gap: 8 }}>
                          {r.confident ? <WorkChip label={r.label} /> : <span className="work-chip unsure">{t('Not sure')}</span>}
                          <span className="tiny muted conf">
                            {r.justAnswered ? t('you said') : r.taught ? t('your family') : pct(r.confidence)}
                          </span>
                          <ChevronDown size={14} className={isOpen ? 'flip' : ''} />
                        </span>
                      </button>
                      <StackedBar probabilities={r.probabilities} height={5} />
                      {isOpen && (
                        <div className="analyzer-detail">
                          <ProbabilityBars probabilities={r.probabilities} highlight={r.label} />
                          {r.taught && <div className="small"><Check size={13} /> {t('{who} marked this as {kind}.', { who: r.taught.by || t('Your family'), kind: WORK[r.taught.label].label.toLowerCase() })}</div>}
                          {!r.confident && !r.justAnswered ? (
                            <AskKind text={r.text} result={r} question={t('HomeSync isn’t sure. Which kind of work is “{text}”?', { text: r.text })} onAnswered={(l) => onAnswered(r.text, l)} />
                          ) : !r.taught && !r.justAnswered ? (
                            <div className="stack-xs">
                              <div className="row small" style={{ gap: 8, flexWrap: 'wrap' }}>{t('Is {kind} right?', { kind: WORK[r.label].label.toLowerCase() })}<button type="button" className="btn btn-light btn-sm" onClick={() => confirm(r)}><Check size={13} />{' '}{t('Yes')}</button>
                              </div>
                              <AskKind compact text={r.text} result={r} question="No, it’s:" onAnswered={(l) => onAnswered(r.text, l)} />
                            </div>
                          ) : null}
                          {r.confident && <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                            {r.label === 'physical' ? (
                              <Link className="btn btn-dark btn-sm" to={`/app/tasks/new?title=${encodeURIComponent(r.text)}`}><Plus size={14} />{' '}{t('Add as a chore')}</Link>
                            ) : (
                              <Link className="btn btn-dark btn-sm" to={`/app/mental-load/new?title=${encodeURIComponent(r.text)}&category=${r.label}`}><Brain size={14} />{' '}{t('Add as a responsibility')}</Link>
                            )}
                          </div>}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>

        <aside className="stack">
          <div className="card stack-sm">
            <h2 className="h4" style={{ margin: 0 }}>{t('Five kinds of work')}</h2>
            {WORK_KEYS.map((k) => (
              <div key={k} className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
                <i className="work-dot" style={{ background: WORK[k].color, marginTop: 5 }} />
                <div>
                  <div className="small semibold">{WORK[k].label}{k !== 'physical' && <span className="muted">{' '}{t('· mental load')}</span>}</div>
                  <div className="tiny muted">{WORK[k].blurb}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="card tone-mist stack-sm" style={{ boxShadow: 'none' }}>
            <h2 className="h4" style={{ margin: 0 }}>{t('How sure is it?')}</h2>
            {info.data?.source === 'ml' && m ? (
              <>
                <p className="small" style={{ margin: 0 }}>{t('A scikit-learn text classifier trained on')}{' '}<b>{info.data.examples}</b>{' '}{t('household tasks')}{info.data.feedbackExamples ? <>{t(', including')}{' '}<b>{info.data.feedbackExamples}</b>{' '}{t('answers from families')}</> : null}.
                </p>
                <div className="grid-2" style={{ gap: 10 }}>
                  <div className="stat tone-white" style={{ padding: 12 }}>
                    <span className="stat-value" style={{ fontSize: 22 }}>{pct(m.holdout_accuracy)}</span>
                    <span className="tiny">{t('right on {holdout_size} test tasks it never saw', { holdout_size: m.holdout_size })}</span>
                  </div>
                  <div className="stat tone-white" style={{ padding: 12 }}>
                    <span className="stat-value" style={{ fontSize: 22 }}>{pct(m.confident_accuracy)}</span>
                    <span className="tiny">{t('right when it’s at least {pct} sure', { pct: pct(info.data.threshold) })}</span>
                  </div>
                </div>
                <p className="tiny muted" style={{ margin: 0 }}>{t('Below {pct} it asks you instead of guessing. Every answer is saved and the model retrains in the background.', { pct: pct(info.data.threshold) })}</p>
              </>
            ) : info.data ? (
              <p className="small" style={{ margin: 0 }}>{t('The ML service isn’t running, so HomeSync uses simple keyword rules for now and asks you about every task.')}</p>
            ) : null}
          </div>

          <div className="card stack-sm">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h2 className="h4" style={{ margin: 0 }}>{t('Your family’s answers')}</h2>
              <span className="tiny muted">{taught.data?.total ?? 0}</span>
            </div>
            {!taught.data?.labels?.length && <p className="tiny muted" style={{ margin: 0 }}>{t('When you tell HomeSync what kind of work something is, it shows up here and applies to your family’s tasks straight away.')}</p>}
            <ul className="taught-list">
              {taught.data?.labels?.slice(0, 12).map((l) => (
                <li key={l.id}>
                  <span className="text small">{l.text}</span>
                  <WorkChip label={l.label} />
                  {l.mine ? (
                    <button type="button" className="taught-remove" aria-label={t('Remove answer for {text}', { text: l.text })} onClick={() => forget(l.id)}><Trash2 size={13} /></button>
                  ) : <span className="tiny muted">{l.by}</span>}
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </>
  );
}
