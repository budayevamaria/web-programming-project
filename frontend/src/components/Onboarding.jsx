import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Compass, X } from 'lucide-react';
import { patch } from '../lib/api';
import { useAuth } from '../lib/auth';
import { t } from '../lib/i18n';

const STEPS = {
  invite: { label: 'Invite your family', hint: 'Chores are easier to share with someone to share them with.', to: '/app/family/invite' },
  task: { label: 'Create your first chore', hint: 'Who does what, and by when.', to: '/app/tasks/new' },
  event: { label: 'Add an event to the calendar', hint: 'A dentist visit, a birthday, a family dinner.', to: '/app/calendar/events/new' },
  mental: { label: 'Name one piece of invisible work', hint: 'Planning, remembering, coordinating: it counts too.', to: '/app/mental-load/new' },
  shopping: { label: 'Put something on the shopping list', hint: 'Whoever goes shopping next will see it.', to: '/app/shopping' },
  profile: { label: 'Add a photo or a few words about you', hint: 'So your family knows it’s you.', to: '/app/profile' },
};

/** Save "first steps" choices on the account, so they hold on every device. */
export function useOnboardingPrefs() {
  const { updateUser } = useAuth();
  return useCallback(async (values) => {
    try {
      const { user } = await patch('/auth/me/prefs', { onboarding: values });
      updateUser(user);
    } catch {
      /* not saved: it just shows again next time */
    }
  }, [updateUser]);
}

/** The "Get started" checklist on the dashboard. Steps tick themselves off as people do them. */
export function GettingStarted({ data, onTour, onClose }) {
  const done = data.steps.filter((s) => s.done).length;
  const total = data.steps.length;
  return (
    <section className="dash-panel getting-started" aria-labelledby="getting-started-title">
      <div className="getting-started-head">
        <div>
          <h2 id="getting-started-title">{t('Get started')}</h2>
          <p>{done === 0 ? t('A few small steps to make HomeSync yours.') : t('{done} of {total} done. Nice going!', { done, total })}</p>
        </div>
        <div className="getting-started-actions">
          <button type="button" className="dash-button dash-button-light" onClick={onTour}>
            <Compass size={15} />{' '}{t('Take the tour')}</button>
          <button type="button" className="getting-started-close" onClick={onClose} aria-label={t('Hide the checklist')} title={t('Hide the checklist')}>
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="getting-started-progress" role="progressbar" aria-label={t('Get started progress')}
        aria-valuenow={done} aria-valuemin={0} aria-valuemax={total}>
        <div style={{ width: `${(done / total) * 100}%` }} />
      </div>

      <ol className="getting-started-list">
        {data.steps.map((s) => {
          const step = STEPS[s.key];
          if (!step) return null;
          return (
            <li key={s.key} className={s.done ? 'done' : ''}>
              <span className="getting-started-check" aria-hidden="true">{s.done && <Check size={13} strokeWidth={3} />}</span>
              <span className="getting-started-text">
                {s.done ? <strong>{t(step.label)}</strong> : <Link to={step.to}><strong>{t(step.label)}</strong></Link>}
                <span>{s.done ? t('Done') : t(step.hint)}</span>
              </span>
              {s.key === 'task' && !s.done && !data.hasTasks && (
                <Link to="/welcome" className="getting-started-extra">{t('or add a starter set')}</Link>
              )}
              <span className="hs-visually-hidden">{s.done ? t('(done)') : t('(to do)')}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ---- Welcome tour -----------------------------------------------------------------------
const TOUR = [
  { target: '.dash-menu a[href="/app/tasks"]', title: 'Tasks', text: 'The family’s chores. Each person’s tasks wear their avatar colour, and yellow ones are for everyone. Only the person a task is for can move it to the next stage.' },
  { target: '.dash-menu a[href="/app/calendar"]', title: 'Calendar', text: 'Events and chores together, by day, week or month. Tap a day to add something quickly.' },
  { target: '.dash-menu a[href="/app/shopping"]', title: 'Shopping list', text: 'One list for the whole family. Whoever goes shopping ticks things off, and everyone sees it.' },
  { target: '.dash-menu a[href="/app/mental-load"]', title: 'Mental load', text: 'The invisible work: planning, remembering, coordinating. When you hand a chore to someone, following up on it is counted for you here.' },
  { target: '.dash-menu a[href="/app/family"]', title: 'Family', text: 'Invite people, give roles and see everyone’s birthdays and contacts.' },
  { target: '.notif-button', title: 'Notifications', text: 'Chores that are due, comments on your tasks and thank-yous from your family show up here.' },
];

const PAD = 6;

/** A short guided tour: dims the page, lights up one part at a time and explains it. */
export function Tour({ onFinish }) {
  const steps = TOUR.filter((s) => document.querySelector(s.target)); // skip what isn't on screen
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const bubbleRef = useRef(null);
  const step = steps[i];

  const measure = useCallback(() => {
    const el = step && document.querySelector(step.target);
    if (!el) return setRect(null);
    el.scrollIntoView({ block: 'nearest' });
    const r = el.getBoundingClientRect();
    return setRect({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 });
  }, [step]);

  useLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [measure]);

  useEffect(() => {
    bubbleRef.current?.focus();
  }, [i]);

  const next = useCallback(() => (i < steps.length - 1 ? setI(i + 1) : onFinish()), [i, steps.length, onFinish]);
  const back = useCallback(() => setI((n) => Math.max(0, n - 1)), []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onFinish();
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') back();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [next, back, onFinish]);

  if (!step || !rect) return null;

  // Bubble beside the item (sidebar) or under it (top bar), kept on screen
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const bubbleW = Math.min(320, vw - 24);
  const beside = rect.left + rect.width + 16 + bubbleW < vw;
  const style = beside
    ? { top: Math.min(Math.max(12, rect.top), vh - 230), left: rect.left + rect.width + 16, width: bubbleW }
    : { top: Math.min(rect.top + rect.height + 12, vh - 230), left: Math.max(12, Math.min(rect.left + rect.width - bubbleW, vw - bubbleW - 12)), width: bubbleW };

  return (
    <div className="tour" role="presentation">
      <div className="tour-backdrop" onClick={onFinish} aria-hidden="true" />
      <div className="tour-spotlight" style={rect} aria-hidden="true" />
      <div className={`tour-bubble ${beside ? 'tour-beside' : 'tour-below'}`} style={style} ref={bubbleRef} tabIndex={-1}
        role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text">
        <span className="tour-step">{t('{n} of {total}', { n: i + 1, total: steps.length })}</span>
        <h3 id="tour-title">{t(step.title)}</h3>
        <p id="tour-text">{t(step.text)}</p>
        <div className="tour-actions">
          <button type="button" className="tour-skip" onClick={onFinish}>{t('Skip tour')}</button>
          <span className="tour-nav">
            {i > 0 && <button type="button" className="dash-button dash-button-light" onClick={back}>{t('Back')}</button>}
            <button type="button" className="dash-button" onClick={next}>{i < steps.length - 1 ? t('Next') : t('Got it')}</button>
          </span>
        </div>
      </div>
    </div>
  );
}
