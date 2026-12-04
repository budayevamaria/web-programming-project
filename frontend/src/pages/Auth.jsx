import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Check } from 'lucide-react';
import { PublicHeader } from './Landing';
import { useAuth } from '../lib/auth';
import { get, post } from '../lib/api';
import { ErrorBox, Field } from '../components/ui';

function AuthShell({ children }) {
  return (
    <>
      <PublicHeader />
      <main className="public-main">
        <div className="auth-grid">
          <aside className="auth-aside" aria-hidden="true">
            <div className="card">
              <div className="h2">Today feels lighter.</div>
              <ul>
                <li><Check size={16} /> Dinner is planned</li>
                <li><Check size={16} /> School forms are remembered</li>
                <li><Check size={16} /> Everyone knows their part</li>
              </ul>
            </div>
            <div className="card tone-olive" style={{ boxShadow: 'none' }}>
              <div className="h2" style={{ fontSize: 26 }}>One home. One team.</div>
              <p className="small" style={{ marginTop: 14 }}>Chores, plans and the invisible work in between.</p>
            </div>
          </aside>
          <section className="auth-card">{children}</section>
        </div>
      </main>
    </>
  );
}

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '', remember: true });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const u = await login(form.email, form.password, form.remember);
      navigate(u.family ? location.state?.from || '/app' : '/onboarding', { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <form className="form" onSubmit={submit}>
        <ErrorBox error={error} />
        <Field label="Email address">
          <input className="input" type="email" autoComplete="email" required value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="nika.miller@email.com" />
        </Field>
        <Field label="Password">
          <input className="input" type="password" autoComplete="current-password" required value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </Field>
        <label className="checkbox">
          <input type="checkbox" checked={form.remember} onChange={(e) => setForm({ ...form, remember: e.target.checked })} />
          Remember me
        </label>
        <button className="btn btn-dark btn-block" disabled={busy}>{busy ? 'Logging in…' : 'Log in →'}</button>
        <Link to="/register" className="btn btn-mist btn-block">New here? Create an account</Link>
        <p className="tiny muted">Your family’s information stays private.</p>
      </form>
    </AuthShell>
  );
}

export function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', agree: false });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const pwOk = form.password.length >= 8 && /\d/.test(form.password);

  async function submit(e) {
    e.preventDefault();
    if (!pwOk) return setError(new Error('Your password needs at least 8 characters, with a number.'));
    if (!form.agree) return setError(new Error('Please agree to the Terms and Privacy Policy.'));
    setBusy(true);
    setError(null);
    try {
      const u = await register(form.name, form.email, form.password);
      navigate(u.family ? '/app' : '/onboarding', { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
    return undefined;
  }

  return (
    <AuthShell>
      <form className="form" onSubmit={submit}>
        <ErrorBox error={error} />
        <Field label="Full name">
          <input className="input" autoComplete="name" required value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nika Miller" />
        </Field>
        <Field label="Email address">
          <input className="input" type="email" autoComplete="email" required value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="nika.miller@email.com" />
        </Field>
        <Field label="Password" hint="At least 8 characters, with a number.">
          <input className="input" type="password" autoComplete="new-password" required value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </Field>
        <label className="checkbox">
          <input type="checkbox" checked={form.agree} onChange={(e) => setForm({ ...form, agree: e.target.checked })} />
          I agree to the Terms and Privacy Policy.
        </label>
        <button className="btn btn-dark btn-block" disabled={busy}>{busy ? 'Creating account…' : 'Create account →'}</button>
        <Link to="/login" className="btn btn-light btn-block">Already a member? Log in</Link>
      </form>
    </AuthShell>
  );
}

export function CreateFamily() {
  const { user, setMembership } = useAuth();
  const navigate = useNavigate();
  const surname = user?.name.split(' ').slice(1).join(' ');
  const [name, setName] = useState(surname ? `The ${surname} family` : '');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user?.family) navigate('/app', { replace: true });
  }, [user, navigate]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setMembership(await post('/family', { name }));
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <form className="form" onSubmit={submit}>
        <div className="eyebrow">{'01 / 02  ·  Your family'}</div>
        <div className="card tone-olive" style={{ boxShadow: 'none', padding: 20 }}>
          <div className="h3" style={{ fontSize: 20 }}>Create a family</div>
          <p className="small muted" style={{ marginTop: 8 }}>A fresh start for your household.</p>
        </div>
        <ErrorBox error={error} />
        <Field label="Family name">
          <input className="input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="The Miller family" />
        </Field>
        <Field label="Your role" hint="The person who creates the family is its admin. You can add more admins later.">
          <select className="select" value="admin" disabled>
            <option value="admin">Family admin</option>
          </select>
        </Field>
        <button className="btn btn-dark btn-block" disabled={busy}>{busy ? 'Creating…' : 'Create family →'}</button>
        <Link to="/join" className="btn btn-mist btn-block">I have an invitation code</Link>
        <p className="tiny muted">Invite everyone once you’re settled in.</p>
      </form>
    </AuthShell>
  );
}

export function JoinFamily() {
  const { setMembership } = useAuth();
  const navigate = useNavigate();
  const params = useParams();
  const [code, setCode] = useState((params.code || '').toUpperCase());
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const c = code.replace(/\s/g, '');
    setPreview(null);
    if (c.length < 5) return undefined;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      get(`/family/lookup/${encodeURIComponent(c)}`, { signal: ctrl.signal })
        .then((p) => {
          setPreview(p);
          setError(null);
        })
        .catch((err) => err.name !== 'AbortError' && setPreview({ notFound: true }));
    }, 300);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [code]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setMembership(await post('/family/join', { code: code.replace(/\s/g, '') }));
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <form className="form" onSubmit={submit}>
        <div className="eyebrow">{'02 / 02  ·  Find your people'}</div>
        <ErrorBox error={error} />
        <Field label="Invitation code">
          <input className="input code" required value={code} maxLength={12} autoFocus
            onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="MILLER26" />
        </Field>
        {preview && !preview.notFound && (
          <div className="card tone-mist" style={{ boxShadow: 'none', padding: 20 }}>
            <div className="h3" style={{ fontSize: 20 }}>{preview.name}</div>
            <p className="small semibold" style={{ marginTop: 8 }}>
              {preview.invitedBy ? `Invited by ${preview.invitedBy} · ` : ''}
              {preview.memberCount} member{preview.memberCount === 1 ? '' : 's'}
            </p>
            <p className="small muted" style={{ marginTop: 8 }}>
              You’ll join as a family member. Only your family can see your shared space.
            </p>
          </div>
        )}
        {preview?.notFound && <p className="error-text">We couldn’t find a family with that code.</p>}
        <button className="btn btn-dark btn-block" disabled={busy || !preview || preview.notFound}>
          {busy ? 'Joining…' : 'Join family →'}
        </button>
        <Link to="/onboarding" className="btn btn-light btn-block">Create a new family instead</Link>
      </form>
    </AuthShell>
  );
}
