import { Link } from 'react-router-dom';
import { Check, Gem, Heart } from 'lucide-react';
import { Logo } from '../components/Layout';
import { useAuth } from '../lib/auth';
import HomeJourney from '../components/HomeJourney';
import { FREE_FEATURES, PREMIUM_FEATURES } from '../components/Premium';

export function PublicHeader() {
  const { user } = useAuth();
  return (
    <header className="public-header">
      <Logo size={27} />
      <span className="tagline">A little less to carry. A lot more together.</span>
      <div className="row">
        {user ? (
          <Link to={user.family ? '/app' : '/onboarding'} className="btn btn-dark">Open HomeSync</Link>
        ) : (
          <>
            <Link to="/login" className="btn btn-white">Log in</Link>
            <Link to="/register" className="btn btn-dark">Get started</Link>
          </>
        )}
      </div>
    </header>
  );
}

const FEATURES = [
  ['01', 'Share the doing', 'Assign chores, set a deadline and celebrate what gets done.', 'tone-white'],
  ['02', 'Share the remembering', 'Give planning and invisible work an owner, not just a to-do.', 'tone-mist'],
  ['03', 'See the bigger picture', 'A shared calendar and balance insights keep everyone in sync.', 'tone-olive'],
];

const STEPS = [
  ['1 / Create your family', 'Invite the people you share a home with.'],
  ['2 / Make a plan', 'Add chores and the thinking behind them.'],
  ['3 / Find your balance', 'Check in, redistribute and keep going.'],
];

export default function Landing() {
  return (
    <>
      <PublicHeader />
      <main className="public-main stack-lg">
        <section className="hero">
          <div className="stack-lg" style={{ alignSelf: 'center' }}>
            <h1 className="hero-title">A little less to carry. A lot more together.</h1>
            <div className="stack">
              <Link to="/register" className="btn btn-dark" style={{ alignSelf: 'flex-start', minWidth: 254 }}>
                Get started — it’s free →
              </Link>
              <p className="small muted">A shared space for every kind of family.</p>
            </div>
          </div>

          <div className="card stack" style={{ borderRadius: 28 }} aria-hidden="true">
            <div className="eyebrow">Monday, 16 November</div>
            <div className="row" style={{ fontSize: 30, fontWeight: 700, gap: 10 }}>
              Hello, Nika <Heart size={24} />
            </div>
            <p className="small muted">A little teamwork goes a long way.</p>
            <div className="preview tone-dark" style={{ padding: 18 }}>
              <span className="h4" style={{ fontSize: 18 }}>Do the laundry</span>
              <span className="meta tiny">10:00 · Nika · In progress</span>
            </div>
            <div className="preview tone-olive" style={{ padding: 18 }}>
              <span className="h4" style={{ fontSize: 18 }}>Prepare dinner</span>
              <span className="meta tiny">18:00 · Anna · To do</span>
            </div>
            <div className="preview tone-lavender" style={{ padding: 18 }}>
              <span className="h4" style={{ fontSize: 18 }}>Plan the weekend</span>
              <span className="meta tiny">Planning · Ivan · Tomorrow</span>
            </div>
            <div className="pill tiny semibold" style={{ padding: '12px 16px' }}>
              36 chores done · 16 responsibilities shared
            </div>
          </div>
        </section>

        <section className="stack-sm" style={{ marginTop: 8 }}>
          <h2 className="display">Everything a shared home needs.</h2>
          <p className="muted">Less chasing. Less reminding. More being a family.</p>
        </section>

        <section className="grid-3">
          {FEATURES.map(([n, t, d, tone]) => (
            <div key={n} className={`feature ${tone}`} style={tone === 'tone-white' ? { boxShadow: 'var(--shadow)' } : undefined}>
              <span className="small muted">{n}</span>
              <span className="h3" style={{ fontSize: 21 }}>{t}</span>
              <span className="small muted">{d}</span>
            </div>
          ))}
        </section>

        <HomeJourney />

        <section className="steps">
          <h2 className="h2" style={{ fontSize: 28, lineHeight: 1.25 }}>
            A calmer home,
            <br />
            in three small steps.
          </h2>
          {STEPS.map(([t, d]) => (
            <div key={t} className="stack-sm">
              <span className="semibold">{t}</span>
              <span className="small muted">{d}</span>
            </div>
          ))}
        </section>

        <section className="promise">
          <h2 className="display">Not all work looks like work.</h2>
          <p style={{ maxWidth: 880, lineHeight: 1.5 }}>
            Remembering the school trip. Planning the meals. Coordinating the dentist. HomeSync makes the thinking
            visible, so it can be shared fairly.
          </p>
          <p className="tiny semibold" style={{ whiteSpace: 'pre' }}>
            {'PLANNING  /  REMEMBERING  /  ORGANIZING  /  COORDINATING'}
          </p>
        </section>

        <section className="stack" id="pricing">
          <div className="stack-sm">
            <h2 className="display">Start free. Grow when you’re ready.</h2>
            <p className="muted">One plan covers the whole family. Payments are handled securely by Halyk ePay.</p>
          </div>
          <div className="grid-2">
            <article className="plan-card tone-white">
              <div className="stack-sm">
                <span className="h3">Free</span>
                <span className="plan-price">0 ₸</span>
                <span className="small muted">For every family, forever</span>
              </div>
              <ul className="check-list">{FREE_FEATURES.map((f) => <li key={f}><Check size={15} /> {f}</li>)}</ul>
              <Link to="/register" className="btn btn-light" style={{ alignSelf: 'flex-start' }}>Get started</Link>
            </article>
            <article className="plan-card tone-olive">
              <div className="stack-sm">
                <span className="h3 row" style={{ gap: 8 }}><Gem size={18} /> Premium</span>
                <span className="plan-price">2 990 ₸ <small>/ 30 days</small></span>
                <span className="small">Everything in Free, plus:</span>
              </div>
              <ul className="check-list">{PREMIUM_FEATURES.map((f) => <li key={f}><Check size={15} /> {f}</li>)}</ul>
              <Link to="/register" className="btn btn-dark" style={{ alignSelf: 'flex-start' }}>Start free, upgrade anytime</Link>
            </article>
          </div>
        </section>

        <section className="cta">
          <h2 className="display">A lighter home starts here.</h2>
          <p className="small">Start with one task. Build a little more balance, together.</p>
          <Link to="/register" className="btn btn-olive" style={{ minWidth: 260, color: 'var(--ink)' }}>
            Create your family →
          </Link>
        </section>

        <footer className="stack-sm" style={{ padding: '8px 8px 0' }}>
          <span className="semibold small">{'HomeSync  ·  One home. One team.'}</span>
          <span className="tiny muted">© 2026 HomeSync · Privacy · Terms</span>
        </footer>
      </main>
    </>
  );
}
