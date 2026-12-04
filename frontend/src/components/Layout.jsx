import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  Brain,
  CalendarDays,
  ChartNoAxesColumn,
  Gem,
  House,
  LogOut,
  ScanSearch,
  Search,
  Sparkles,
  SquareCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { get } from '../lib/api';
import { firstName, relativeDay, ROLE_LABEL } from '../lib/format';
import { Avatar, useOutside } from './ui';

const NAV = [
  { to: '/app', label: 'Dashboard', short: 'Home', icon: House, end: true },
  { to: '/app/tasks', label: 'Tasks', short: 'Tasks', icon: SquareCheck },
  { to: '/app/calendar', label: 'Calendar', short: 'Calendar', icon: CalendarDays },
  { to: '/app/mental-load', label: 'Mental load', short: 'Mind', icon: Brain },
  { to: '/app/analyzer', label: 'Task analyzer', icon: ScanSearch },
  { to: '/app/analytics', label: 'Analytics', icon: ChartNoAxesColumn },
  { to: '/app/family', label: 'Family', short: 'Family', icon: Users },
  { to: '/app/ai', label: 'AI Assistant', icon: Sparkles, premium: true },
  { to: '/app/billing', label: 'Plan & billing', icon: Gem },
];

export function Logo({ size = 26 }) {
  return (
    <Link to="/" className="brand" aria-label="HomeSync home">
      <House size={size} strokeWidth={1.6} />
      <span>HomeSync</span>
    </Link>
  );
}

function Sidebar() {
  const { user, family, logout } = useAuth();
  const isPremium = Boolean(family?.plan?.isPremium);
  return (
    <aside className="sidebar" aria-label="Main navigation">
      <Logo />
      <Link to="/app/family" className="family-switcher">
        <div className="name">{family?.name || 'Your family'}</div>
        <div className="sub">Shared space ⌄</div>
      </Link>
      <nav className="nav">
        {NAV.map(({ to, label, icon: Icon, end, premium }) => (
          <NavLink key={to} to={to} end={end}>
            <Icon size={21} strokeWidth={1.6} />
            {label}
            {premium && !isPremium && <Gem size={14} className="nav-tag" aria-label="Premium" />}
          </NavLink>
        ))}
      </nav>
      {isPremium ? (
        <div className="side-note" style={{ marginTop: 'auto' }}>
          <div className="big">
            Less on your mind.
            <br />
            More on your side.
          </div>
          <div className="small">{`Premium until ${new Date(family.plan.premiumUntil).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`}</div>
        </div>
      ) : (
        <Link to="/app/billing" className="side-note side-upgrade" style={{ marginTop: 'auto' }}>
          <div className="big">See the whole picture.</div>
          <div className="small" style={{ marginTop: 10 }}>Advanced analytics, AI recommendations and report exports.</div>
          <span className="btn btn-dark btn-sm" style={{ marginTop: 14 }}><Gem size={13} /> Go Premium</span>
        </Link>
      )}
      <div className="side-user">
        <Avatar name={user?.name} color={user?.avatarColor} size={40} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="name">{user?.name}</div>
          <div className="role">{ROLE_LABEL[user?.familyRole]}</div>
        </div>
        <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={logout} title="Log out" aria-label="Log out">
          <LogOut size={16} />
        </button>
      </div>
    </aside>
  );
}

function SearchBox() {
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const navigate = useNavigate();
  const close = useCallback(() => setResults(null), []);
  const ref = useOutside(close);

  useEffect(() => {
    if (q.trim().length < 2) {
      setResults(null);
      return undefined;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      get(`/search?q=${encodeURIComponent(q.trim())}`, { signal: ctrl.signal })
        .then((r) => setResults(r.results))
        .catch(() => {});
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  const hrefFor = (r) =>
    ({
      task: `/app/tasks/${r.id}`,
      responsibility: `/app/mental-load/${r.id}/edit`,
      event: `/app/calendar/events/${r.id}/edit`,
      person: '/app/family',
    })[r.type];

  return (
    <div className="search" ref={ref}>
      <Search size={18} strokeWidth={1.6} />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && results?.[0]) {
            navigate(hrefFor(results[0]));
            setQ('');
          }
        }}
        placeholder="Search your home"
        aria-label="Search your home"
      />
      {results && (
        <div className="search-results">
          {results.length === 0 && <div className="empty">Nothing found for “{q}”</div>}
          {results.map((r) => (
            <Link key={`${r.type}-${r.id}`} to={hrefFor(r)} onClick={() => setQ('')}>
              <span className="semibold">{r.title}</span>
              <span className="muted small" style={{ textTransform: 'capitalize' }}>{r.meta}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const close = useCallback(() => setOpen(false), []);
  const ref = useOutside(close);

  useEffect(() => {
    const now = new Date();
    const soon = new Date(now.getTime() + 2 * 86400000);
    Promise.all([
      get('/tasks?view=mine'),
      get(`/events?from=${now.toISOString()}&to=${soon.toISOString()}`),
    ])
      .then(([t, e]) => {
        const tasks = t.tasks
          .filter((x) => x.status !== 'done' && new Date(x.dueAt) < soon)
          .map((x) => ({ id: x.id, title: x.title, when: x.dueAt, href: `/app/tasks/${x.id}`, kind: new Date(x.dueAt) < now ? 'Overdue chore' : 'Your chore' }));
        const events = e.events.map((x) => ({ id: x.id, title: x.title, when: x.start, href: '/app/calendar', kind: 'Event' }));
        setItems([...tasks, ...events].sort((a, b) => new Date(a.when) - new Date(b.when)).slice(0, 6));
      })
      .catch(() => setItems([]));
  }, [open]);

  return (
    <div style={{ position: 'relative' }} ref={ref}>
      <button className="icon-btn" onClick={() => setOpen((o) => !o)} aria-label="Notifications" aria-expanded={open}>
        <Bell size={22} strokeWidth={1.6} />
        {items?.length > 0 && <span className="dot" />}
      </button>
      {open && (
        <div className="popover">
          <div className="h4">Coming up</div>
          {!items?.length && <div className="muted small">Nothing in the next two days. Enjoy the calm.</div>}
          {items?.map((n) => (
            <Link key={n.kind + n.id} to={n.href} onClick={close} className="stack-sm" style={{ gap: 2 }}>
              <span className="semibold">{n.title}</span>
              <span className="muted tiny">
                {n.kind} · {relativeDay(n.when)}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/** Breadcrumb + search + bell + avatar. Rendered by each page. */
export function Topbar({ crumb }) {
  const { user, family } = useAuth();
  const familyWord = (family?.name || 'Family').replace(/^the\s+/i, '').replace(/\s+family$/i, '');
  return (
    <header className="topbar">
      <div className="crumbs">{`${familyWord} family  /  ${crumb}`}</div>
      <SearchBox />
      <Notifications />
      <Link to="/app/family" aria-label="Your profile">
        <Avatar name={user?.name} color={user?.avatarColor} size={42} />
      </Link>
    </header>
  );
}

export function PageHead({ title, sub, action }) {
  return (
    <div className="page-head">
      <div>
        <h1 className="h1">{title}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function AppLayout() {
  const { user } = useAuth();
  const mobileNav = NAV.filter((n) => n.short);
  return (
    <div className="shell">
      <Sidebar />
      <div className="mobile-top">
        <Logo size={24} />
        <Link to="/app/ai" aria-label="AI Assistant" className="row" style={{ gap: 8 }}>
          <Sparkles size={20} strokeWidth={1.6} />
          <Avatar name={user?.name} color={user?.avatarColor} size={36} />
        </Link>
      </div>
      <main className="main">
        <Outlet />
      </main>
      <nav className="bottom-nav" aria-label="Main navigation">
        {mobileNav.map(({ to, short, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}>
            <Icon size={21} strokeWidth={1.6} />
            {short}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export { firstName };
