import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Baby, Heart, House, KeyRound, MailCheck } from 'lucide-react';
import { AuthLayout, AuthError, PasswordInput } from '../components/Public';
import { useAuth } from '../lib/auth';
import { get, post } from '../lib/api';
import Select from '../components/Select';
import { t as tr } from '../lib/i18n';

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
    <AuthLayout>
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-field">
          <label htmlFor="login-email">{tr('Email address')}</label>
          <input id="login-email" type="email" placeholder={tr('example@gmail.com')} autoComplete="email" required
            value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </div>

        <div className="auth-field">
          <label htmlFor="login-password">{tr('Password')}</label>
          <PasswordInput id="login-password" placeholder={tr('Enter your password')} autoComplete="current-password" required
            value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </div>

        <div className="auth-row-between">
          <label className="auth-checkbox">
            <input type="checkbox" checked={form.remember} onChange={(e) => setForm({ ...form, remember: e.target.checked })} />
            <span>{tr('Remember me')}</span>
          </label>
          <Link to="/forgot-password" state={{ email: form.email }} className="auth-link">{tr('Forgot password?')}</Link>
        </div>

        <AuthError error={error} />

        <button type="submit" className="auth-button" disabled={busy}>{busy ? tr('Logging in…') : tr('Log in →')}</button>
        <Link to="/register" className="auth-button auth-button-purple">{tr('New here? Create an account')}</Link>
        <p className="auth-note">{tr('Your family’s information stays private.')}</p>
      </form>
    </AuthLayout>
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
    if (!pwOk) return setError(new Error(tr('Your password needs at least 8 characters, with a number.')));
    if (!form.agree) return setError(new Error(tr('Please agree to the Terms and Privacy Policy.')));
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
    <AuthLayout>
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-field">
          <label htmlFor="register-name">{tr('Full name')}</label>
          <input id="register-name" type="text" placeholder={tr('Enter your full name')} autoComplete="name" required
            value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>

        <div className="auth-field">
          <label htmlFor="register-email">{tr('Email address')}</label>
          <input id="register-email" type="email" placeholder={tr('example@gmail.com')} autoComplete="email" required
            value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </div>

        <div className="auth-field">
          <label htmlFor="register-password">{tr('Password')}</label>
          <PasswordInput id="register-password" placeholder={tr('Create a password')} autoComplete="new-password" required
            value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </div>

        <p className="auth-note">{tr('At least 8 characters, with a number.')}</p>

        <label className="auth-checkbox">
          <input type="checkbox" checked={form.agree} onChange={(e) => setForm({ ...form, agree: e.target.checked })} />
          <span>{tr('I agree to the Terms and Privacy Policy.')}</span>
        </label>

        <AuthError error={error} />

        <button type="submit" className="auth-button" disabled={busy}>{busy ? tr('Creating account…') : tr('Create account →')}</button>
        <Link to="/login" className="auth-button auth-button-light">{tr('Already a member? Log in')}</Link>
      </form>
    </AuthLayout>
  );
}

export function CreateFamily() {
  const { user, setMembership } = useAuth();
  const navigate = useNavigate();
  const surname = user?.name.split(' ').slice(1).join(' ');
  const [name, setName] = useState(surname ? tr('The {surname} family', { surname }) : '');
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
      navigate('/welcome', { replace: true }); // next: a few chores to start with
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <form className="auth-form" onSubmit={submit}>
        <span className="auth-step">{tr('01 / 02 · YOUR FAMILY')}</span>

        <div className="auth-info auth-info-green">
          <h2>{tr('Create a family')}</h2>
          <p>{tr('A fresh start for your household.')}</p>
        </div>

        <div className="auth-field">
          <label htmlFor="family-name">{tr('Family name')}</label>
          <input id="family-name" type="text" placeholder={tr('The Miller family')} required
            value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div className="auth-field">
          <label htmlFor="family-role">{tr('Your role')}</label>
          <Select id="family-role" value="admin" disabled onChange={() => {}} options={[{ value: 'admin', label: tr('Family admin') }]} />
        </div>
        <p className="auth-note">{tr('The person who creates the family is its admin. You can add more admins later.')}</p>

        <AuthError error={error} />

        <button type="submit" className="auth-button" disabled={busy}>{busy ? tr('Creating…') : tr('Create family →')}</button>
        <Link to="/join" className="auth-button auth-button-purple">{tr('I have an invitation code')}</Link>
        <p className="auth-note">{tr('Invite everyone once you\'re settled in.')}</p>
      </form>
    </AuthLayout>
  );
}

// ---- Forgot password ------------------------------------------------------------------
export function ForgotPassword() {
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email || '');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await post('/auth/forgot-password', { email });
      setSent(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      {sent ? (
        <div className="auth-form">
          <div className="auth-info auth-info-green">
            <h2><MailCheck size={20} />{' '}{tr('Check your email')}</h2>
            <p>{tr('If')}{' '}<strong>{email}</strong>{' '}{tr('has a HomeSync account, we have sent it a link to choose a new password. The link works for 30 minutes.')}</p>
          </div>
          <p className="auth-note">{tr('No email? Check the spam folder, or try again in a minute.')}</p>
          <button type="button" className="auth-button auth-button-light" onClick={() => setSent(false)}>{tr('Send it again')}</button>
          <Link to="/login" className="auth-button">{tr('Back to log in')}</Link>
        </div>
      ) : (
        <form className="auth-form" onSubmit={submit}>
          <div className="auth-info auth-info-purple">
            <h2><KeyRound size={20} />{' '}{tr('Forgot your password?')}</h2>
            <p>{tr('It happens. Enter the email you signed up with and we’ll send you a link to choose a new one.')}</p>
          </div>
          <div className="auth-field">
            <label htmlFor="forgot-email">{tr('Email address')}</label>
            <input id="forgot-email" type="email" placeholder={tr('example@gmail.com')} autoComplete="email" required autoFocus
              value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <AuthError error={error} />
          <button type="submit" className="auth-button" disabled={busy}>{busy ? tr('Sending…') : tr('Send reset link →')}</button>
          <Link to="/login" className="auth-button auth-button-light">{tr('Back to log in')}</Link>
        </form>
      )}
    </AuthLayout>
  );
}

export function ResetPassword() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const pwOk = form.password.length >= 8 && /\d/.test(form.password);

  async function submit(e) {
    e.preventDefault();
    if (!pwOk) return setError(new Error(tr('Your password needs at least 8 characters, with a number.')));
    if (form.password !== form.confirm) return setError(new Error(tr('The passwords don’t match.')));
    setBusy(true);
    setError(null);
    try {
      const u = await signIn(await post('/auth/reset-password', { token, password: form.password }));
      navigate(u.family ? '/app' : '/onboarding', { replace: true });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
    return undefined;
  }

  if (!/^[a-f0-9]{64}$/.test(token)) {
    return (
      <AuthLayout>
        <div className="auth-form">
          <div className="auth-info auth-info-purple">
            <h2>{tr('This link doesn’t work')}</h2>
            <p>{tr('It may be incomplete. Open the link from the email again, or ask for a new one.')}</p>
          </div>
          <Link to="/forgot-password" className="auth-button">{tr('Get a new link')}</Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-info auth-info-green">
          <h2><KeyRound size={20} />{' '}{tr('Choose a new password')}</h2>
          <p>{tr('You’ll be signed in straight away. Any other devices will be signed out.')}</p>
        </div>
        <div className="auth-field">
          <label htmlFor="reset-password">{tr('New password')}</label>
          <PasswordInput id="reset-password" placeholder={tr('Create a password')} autoComplete="new-password" required autoFocus
            value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </div>
        <div className="auth-field">
          <label htmlFor="reset-confirm">{tr('Repeat the new password')}</label>
          <PasswordInput id="reset-confirm" placeholder={tr('Type it once more')} autoComplete="new-password" required
            value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
        </div>
        <p className="auth-note">{tr('At least 8 characters, with a number.')}</p>
        <AuthError error={error} />
        <button type="submit" className="auth-button" disabled={busy}>{busy ? tr('Saving…') : tr('Save and log in →')}</button>
        <Link to="/forgot-password" className="auth-button auth-button-light">{tr('Get a new link')}</Link>
      </form>
    </AuthLayout>
  );
}

// ---- A new family's first chores -------------------------------------------------------
const PACKS = [
  { key: 'kids', icon: Baby, title: 'Family with kids', text: 'School bags, dinner, laundry, tidying up…' },
  { key: 'couple', icon: Heart, title: 'Living as a couple', text: 'Groceries, dinner, cleaning, paying the bills…' },
  { key: 'flatmates', icon: House, title: 'Flatmates', text: 'Kitchen, bathroom, shared supplies, rent…' },
];

export function StarterChores() {
  const navigate = useNavigate();
  const [pack, setPack] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!pack) return navigate('/app', { replace: true });
    setBusy(true);
    setError(null);
    try {
      await post('/tasks/starter', { pack });
      navigate('/app', { replace: true, state: { starter: true } });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
    return undefined;
  }

  return (
    <AuthLayout>
      <form className="auth-form" onSubmit={submit}>
        <span className="auth-step">{tr('02 / 02 · FIRST CHORES')}</span>
        <div className="auth-info auth-info-green">
          <h2>{tr('Start with a few chores?')}</h2>
          <p>{tr('Pick what sounds like your home and we’ll add the usual chores for everyone. Change or delete any of them later.')}</p>
        </div>

        <div className="starter-packs" role="radiogroup" aria-label={tr('Starter chores')}>
          {PACKS.map(({ key, icon: Icon, title, text }) => (
            <label key={key} className={`starter-pack ${pack === key ? 'selected' : ''}`}>
              <input type="radio" name="starter-pack" value={key} className="hs-visually-hidden"
                checked={pack === key} onChange={() => setPack(key)} />
              <span className="starter-pack-icon"><Icon size={20} /></span>
              <span className="starter-pack-text">
                <strong>{tr(title)}</strong>
                <span>{tr(text)}</span>
              </span>
            </label>
          ))}
        </div>

        <AuthError error={error} />
        <button type="submit" className="auth-button" disabled={busy || !pack}>{busy ? tr('Adding chores…') : tr('Add these chores →')}</button>
        <button type="button" className="auth-button auth-button-light" onClick={() => navigate('/app', { replace: true })}>{tr('Skip, I’ll add my own')}</button>
      </form>
    </AuthLayout>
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
    <AuthLayout>
      <form className="auth-form" onSubmit={submit}>
        <span className="auth-step">{tr('02 / 02 · FIND YOUR PEOPLE')}</span>

        <div className="auth-field">
          <label htmlFor="invitation-code">{tr('Invitation code')}</label>
          <input id="invitation-code" className="auth-code" type="text" placeholder={tr('SUNNY42')} maxLength={12} autoFocus required
            value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
        </div>

        {preview && !preview.notFound && (
          <div className="auth-info auth-info-purple">
            <h2>{preview.name}</h2>
            <p>
              {preview.invitedBy ? `${tr('Invited by {name}', { name: preview.invitedBy })} · ` : ''}
              {tr('{n} members', { n: preview.memberCount })}
            </p>
            <p className="auth-info-description">{tr('You\'ll join as a family member. Only your family can see your shared space.')}</p>
          </div>
        )}
        {preview?.notFound && <p className="auth-error" role="alert">{tr('We couldn’t find a family with that code.')}</p>}
        <AuthError error={error} />

        <button type="submit" className="auth-button" disabled={busy || !preview || preview.notFound}>
          {busy ? tr('Joining…') : tr('Join family →')}
        </button>
        <Link to="/onboarding" className="auth-button auth-button-light">{tr('Create a new family instead')}</Link>
      </form>
    </AuthLayout>
  );
}
