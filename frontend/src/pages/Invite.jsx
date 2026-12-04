import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Copy } from 'lucide-react';
import { Topbar } from '../components/Layout';
import { ErrorBox, Field, useToast } from '../components/ui';
import { useAuth } from '../lib/auth';
import { post } from '../lib/api';
import { firstName, longDate } from '../lib/format';

export function InviteMember() {
  const { user, family, refreshFamily } = useAuth();
  const navigate = useNavigate();
  const [toast, showToast] = useToast();
  const familyWord = (family?.name || '').replace(/^the\s+/i, '');
  const [form, setForm] = useState({
    email: '',
    name: '',
    role: 'member',
    note: 'Join us — let’s make home feel a little lighter.',
  });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const link = `${window.location.origin}/join/${family?.inviteCode}`;

  if (user.familyRole !== 'admin') return <Navigate to="/app/family" replace />;

  const copy = async (text, what) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${what} copied`);
    } catch {
      showToast('Copy didn’t work — select and copy it manually');
    }
  };

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await post('/family/invitations', form);
      refreshFamily();
      navigate('/app/family/invited', { state: res });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <>
      <Topbar crumb="Family" />
      <Link to="/app/family" className="btn btn-white" style={{ marginBottom: 24 }}>
        <ArrowLeft size={14} /> Back to family
      </Link>
      <div className="grid-2">
        <form className="card form" onSubmit={submit} style={{ padding: 32 }}>
          <div>
            <h1 className="h2">A personal invitation.</h1>
            <p className="small muted" style={{ marginTop: 8 }}>We’ll send them a link to join the {familyWord}.</p>
          </div>
          <ErrorBox error={error} />
          <Field label="Email address *">
            <input className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="alex.miller@email.com" />
          </Field>
          <Field label="Name (optional)">
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Alex Miller" />
          </Field>
          <Field label="Role">
            <select className="select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value="member">Family member</option>
              <option value="admin">Family admin</option>
            </select>
          </Field>
          <Field label="Add a note (optional)">
            <textarea className="textarea" rows={2} maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </Field>
          <button className="btn btn-dark btn-block" disabled={busy}>{busy ? 'Sending…' : 'Send invitation →'}</button>
          <p className="tiny muted">Invitations expire after 7 days. You can resend them at any time.</p>
        </form>

        <section className="card tone-mist stack" style={{ boxShadow: 'none', padding: 32 }}>
          <h2 className="h2">Or share your space.</h2>
          <Field label="Invitation link" hint="Share this link privately with your family.">
            <div className="row">
              <input className="input" readOnly value={link} style={{ background: '#fff' }} onFocus={(e) => e.target.select()} />
              <button type="button" className="btn btn-white" onClick={() => copy(link, 'Link')} aria-label="Copy link"><Copy size={15} /></button>
            </div>
          </Field>
          <Field label="Family invitation code" hint="They can choose “I have an invitation code” and enter this code.">
            <div className="row">
              <input className="input code" readOnly value={family?.inviteCode || ''} style={{ background: '#fff', fontWeight: 600 }} />
              <button type="button" className="btn btn-white" onClick={() => copy(family?.inviteCode, 'Code')} aria-label="Copy code"><Copy size={15} /></button>
            </div>
          </Field>
          <div className="stack-sm" style={{ marginTop: 'auto' }}>
            <span className="eyebrow" style={{ color: 'var(--ink)' }}>Private by design</span>
            <span className="small">Only invited people can access your family’s chores, calendar and responsibilities.</span>
          </div>
        </section>
      </div>
      {toast}
    </>
  );
}

export function InvitationSent() {
  const { state } = useLocation();
  if (!state?.invitation) return <Navigate to="/app/family" replace />;
  const { invitation, memberCount } = state;
  const who = invitation.name ? firstName(invitation.name) : invitation.email;

  return (
    <>
      <Topbar crumb="Family" />
      <section className="card stack" style={{ maxWidth: 620, margin: '40px auto 0', padding: 40, alignItems: 'center', textAlign: 'center', gap: 18 }}>
        <div className="big-check"><Check size={26} /></div>
        <h1 className="h1" style={{ fontSize: 32 }}>You’ve opened the door.</h1>
        <p className="semibold">Invitation sent to {invitation.email}</p>
        <p className="small muted" style={{ maxWidth: 440, lineHeight: 1.5 }}>
          {who} will join as a {invitation.role === 'admin' ? 'family admin' : 'family member'} after accepting the invitation.
          Your family still has {memberCount} member{memberCount === 1 ? '' : 's'} until then.
        </p>
        <div className="card tone-mist" style={{ boxShadow: 'none', width: '100%', padding: 18, textAlign: 'left' }}>
          <div className="semibold">{invitation.name || invitation.email}{'  ·  '}Pending</div>
          <div className="tiny muted" style={{ marginTop: 4 }}>
            Sent {longDate(invitation.createdAt).split(', ')[1]} · Expires {longDate(invitation.expiresAt).split(', ')[1]}
          </div>
        </div>
        <Link to="/app/family" className="btn btn-dark btn-block">Back to my family →</Link>
        <Link to="/app/family/invite" className="btn btn-light btn-block">Invite someone else</Link>
      </section>
    </>
  );
}
