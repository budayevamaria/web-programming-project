import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Brain,
  CalendarDays,
  ChartNoAxesColumn,
  Gem,
  House,
  LogOut,
  Menu,
  Search,
  ShoppingCart,
  Sparkles,
  SquareCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { get, post } from '../lib/api';
import { firstName, relativeDay, ROLE_LABEL, timeAgo } from '../lib/format';
import { Avatar, useOutside } from './ui';
import { HomeIcon } from './Public';
import { LangToggle, ThemeToggle } from './ThemeSwitch';
import { locale, t, tServer } from '../lib/i18n';
import '../styles/sidebar.css';
import '../styles/dashboard.css';

const NAV = [
  { to: '/app', label: 'Dashboard', icon: House, end: true },
  { to: '/app/tasks', label: 'Tasks', icon: SquareCheck },
  { to: '/app/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/app/shopping', label: 'Shopping', icon: ShoppingCart },
  { to: '/app/mental-load', label: 'Mental load', icon: Brain },
  { to: '/app/analytics', label: 'Analytics', icon: ChartNoAxesColumn },
  { to: '/app/family', label: 'Family', icon: Users },
  { to: '/app/ai', label: 'AI Assistant', icon: Sparkles, premium: true },
  { to: '/app/billing', label: 'Plan & billing', icon: Gem },
];

export function Logo() {
  return (
    <Link to="/app" className="dash-logo" aria-label={t('HomeSync home')}>
      <HomeIcon size={25} />
      HomeSync
    </Link>
  );
}

// On a phone the sidebar becomes a drawer, and these sections sit in a tab bar at the bottom
const TABS = NAV.slice(0, 4);

function Sidebar({ open, onClose }) {
  const { user, family, logout } = useAuth();
  const isPremium = Boolean(family?.plan?.isPremium);
  return (
    <aside id="dash-sidebar" className={`dash-sidebar ${open ? 'open' : ''}`} aria-label={t('Main navigation')}>
      <div className="dash-side-head">
        <Logo />
        <button type="button" className="dash-icon-button dash-drawer-close" onClick={onClose} aria-label={t('Close menu')}>
          <X size={20} />
        </button>
      </div>

      <Link to="/app/family" className="dash-family">
        <strong>{family?.name || t('Your family')}</strong>
        <span>{t('Shared space')}</span>
      </Link>

      <nav className="dash-menu">
        {NAV.map(({ to, label, icon: Icon, end, premium }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `dash-nav-link ${isActive ? 'active' : ''}`}>
            <span className="dash-nav-icon"><Icon size={20} strokeWidth={1.6} /></span>
            {t(label)}
            {premium && !isPremium && <Gem size={13} className="dash-nav-tag" aria-label={t('Premium')} />}
          </NavLink>
        ))}
      </nav>

      {isPremium ? (
        <div className="dash-side-note">
          <strong>{t('Premium until {date}', { date: new Date(family.plan.premiumUntil).toLocaleDateString(locale() === 'en-US' ? 'en-GB' : locale(), { day: 'numeric', month: 'short' }) })}</strong>
        </div>
      ) : (
        <Link to="/app/billing" className="dash-side-note dash-side-upgrade">
          <strong>{t('See the whole picture.')}</strong>
          <span>{t('Advanced analytics, AI recommendations and report exports.')}</span>
          <span className="dash-side-button"><Gem size={13} /> {t('Go Premium')}</span>
        </Link>
      )}

      <div className="dash-side-user">
        <Link to="/app/profile" className="dash-side-user-link" title={t('Your profile')}>
          <Avatar name={user?.name} color={user?.avatarColor} src={user?.avatarUrl} size={40} />
          <div className="dash-side-user-text">
            <strong>{user?.name}</strong>
            <span>{ROLE_LABEL[user?.familyRole]}</span>
          </div>
        </Link>
        <button type="button" className="dash-icon-button" onClick={logout} title={t('Log out')} aria-label={t('Log out')}>
          <LogOut size={17} />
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
    const timer = setTimeout(() => {
      get(`/search?q=${encodeURIComponent(q.trim())}`, { signal: ctrl.signal })
        .then((r) => setResults(r.results))
        .catch(() => {});
    }, 200);
    return () => {
      clearTimeout(timer);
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
    <div className="dash-search" ref={ref}>
      <Search size={18} strokeWidth={2} />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && results?.[0]) {
            navigate(hrefFor(results[0]));
            setQ('');
          }
        }}
        placeholder={t('Search your home')}
        aria-label={t('Search your home')}
      />
      {results && (
        <div className="search-results">
          {results.length === 0 && <div className="empty">{t('Nothing found for “{q}”', { q })}</div>}
          {results.map((r) => (
            <Link key={`${r.type}-${r.id}`} to={hrefFor(r)} onClick={() => setQ('')}>
              <span className="semibold">{r.title}</span>
              <span className="muted small" style={{ textTransform: 'capitalize' }}>{t(r.meta)}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/** A notification's identity. It includes the time, so a moved or repeating task shows up as new again. */
const noteKey = (n) => `${n.type}:${n.id}:${new Date(n.when).getTime()}`;

function Notifications() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const [read, setRead] = useState(() => new Set());
  const close = useCallback(() => setOpen(false), []);
  const ref = useOutside(close);

  useEffect(() => {
    const now = new Date();
    const soon = new Date(now.getTime() + 2 * 86400000);
    Promise.all([
      get('/tasks?view=mine'),
      get(`/events?from=${now.toISOString()}&to=${soon.toISOString()}`),
      get('/auth/me/notifications/read').catch(() => ({ keys: [] })),
      get('/notifications').catch(() => ({ items: [] })), // comments, thanks, weekly summary
    ])
      .then(([tk, e, r, social]) => {
        const tasks = tk.tasks
          .filter((x) => x.status !== 'done' && new Date(x.dueAt) < soon)
          .map((x) => ({
            type: 'task', id: x.id, title: x.title, when: x.dueAt, href: `/app/tasks/${x.id}`,
            kind: t(new Date(x.dueAt) < now ? 'Overdue chore' : x.assignee ? 'Your chore' : 'For everyone'),
            overdue: new Date(x.dueAt) < now,
          }));
        const events = e.events.map((x) => ({ type: 'event', id: x.id, title: x.title, when: x.start, href: '/app/calendar', kind: t('Event') }));
        // news from the family first (newest on top), then what's coming up (soonest on top)
        const updates = social.items.map((x) => ({ ...x, kind: tServer(x.kind), title: tServer(x.title), update: true }));
        setItems([...updates, ...[...tasks, ...events].sort((a, b) => new Date(a.when) - new Date(b.when))]);
        setRead((prev) => new Set([...prev, ...r.keys])); // merge: a click may have marked some while this loaded
      })
      .catch(() => setItems([]));
  }, [open]);

  const unread = (items || []).filter((n) => !read.has(noteKey(n)));

  async function markRead(list) {
    const keys = list.map(noteKey).filter((k) => !read.has(k));
    if (!keys.length) return;
    setRead((r) => new Set([...r, ...keys])); // show it straight away
    try {
      for (let i = 0; i < keys.length; i += 100) await post('/auth/me/notifications/read', { keys: keys.slice(i, i + 100) });
    } catch {
      // not saved: it will simply show as unread again next time
    }
  }

  function openItem(n) {
    markRead([n]);
    close();
    navigate(n.href);
  }

  const count = unread.length;
  return (
    <div className="notif-wrap" ref={ref}>
      <button type="button" className="dash-icon-button notif-button" onClick={() => setOpen((o) => !o)}
        aria-label={count ? t('Notifications, {n} unread', { n: count }) : t('Notifications')} aria-expanded={open}>
        <Bell size={23} strokeWidth={1.7} />
        {count > 0 && <span className="notif-badge">{count > 9 ? '9+' : count}</span>}
      </button>
      {open && (
        <div className="popover notif-popover">
          <div className="notif-header">
            <div className="h4">{t('Notifications')}{count > 0 && <span className="notif-count">{t('{n} new', { n: count })}</span>}</div>
            {count > 0 && (
              <button type="button" className="notif-read-all" onClick={() => markRead(items)}>{t('Mark all as read')}</button>
            )}
          </div>
          {!items?.length && <div className="muted small">{t('Nothing in the next two days. Enjoy the calm.')}</div>}
          <div className="notif-list">
            {items?.map((n) => {
              const isRead = read.has(noteKey(n));
              return (
                <button key={n.type + n.id} type="button" onClick={() => openItem(n)}
                  className={`notif-item ${isRead ? 'notif-read' : 'notif-unread'}`}>
                  {!isRead && <span className="notif-dot" aria-label={t('Unread')} />}
                  <span className="notif-text">
                    <span className="semibold">{n.title}</span>
                    <span className={`tiny ${n.overdue ? 'notif-overdue' : 'muted'}`}>{n.kind} · {n.update ? timeAgo(n.when) : relativeDay(n.when)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/** Breadcrumb + search + bell + avatar. Rendered by each page. */
export function Topbar({ crumb }) {
  const { user, family } = useAuth();
  const familyWord = (family?.name || 'Family').replace(/^(the|семья)\s+/i, '').replace(/\s+(family|семья)$/i, '');
  return (
    <header className="dash-topbar">
      <span className="dash-breadcrumb">{`${t('{family} family', { family: familyWord })} / ${t(crumb)}`.toUpperCase()}</span>
      <div className="dash-top-actions">
        <SearchBox />
        <LangToggle />
        <ThemeToggle />
        <Notifications />
        <Link to="/app/profile" className="dash-avatar-link" aria-label={t('Your profile')} title={t('Your profile')}>
          <Avatar name={user?.name} color={user?.avatarColor} src={user?.avatarUrl} size={42} />
        </Link>
      </div>
    </header>
  );
}

export function PageHead({ title, sub, action }) {
  return (
    <div className="dash-heading">
      <div>
        <h1>{t(title)}</h1>
        {sub && <p>{t(sub)}</p>}
      </div>
      {action}
    </div>
  );
}

/** Phone only (hidden by CSS on wider screens): the main sections and a button that opens the full menu. */
function TabBar({ menuOpen, onMenu }) {
  return (
    <nav className="dash-tabbar" aria-label={t('Main sections')}>
      {TABS.map(({ to, label, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => `dash-tab ${isActive && !menuOpen ? 'active' : ''}`}>
          <Icon size={21} strokeWidth={1.7} />
          <span>{t(label)}</span>
        </NavLink>
      ))}
      <button type="button" className={`dash-tab ${menuOpen ? 'active' : ''}`} onClick={onMenu}
        aria-expanded={menuOpen} aria-controls="dash-sidebar">
        <Menu size={21} strokeWidth={1.7} />
        <span>{t('Menu')}</span>
      </button>
    </nav>
  );
}

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  // Going to another page closes the drawer
  useEffect(closeMenu, [pathname, closeMenu]);

  // While the drawer is open: Escape closes it and the page behind does not scroll
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && closeMenu();
    document.addEventListener('keydown', onKey);
    document.body.classList.add('dash-drawer-open');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('dash-drawer-open');
    };
  }, [menuOpen, closeMenu]);

  return (
    <div className="dash-layout">
      <Sidebar open={menuOpen} onClose={closeMenu} />
      {menuOpen && <div className="dash-scrim" onClick={closeMenu} aria-hidden="true" />}
      <main className="dash-main">
        <Outlet />
      </main>
      <TabBar menuOpen={menuOpen} onMenu={() => setMenuOpen((o) => !o)} />
    </div>
  );
}

export { firstName };
