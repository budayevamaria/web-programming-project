import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Topbar } from '../components/Layout';
import { ErrorBox, useToast } from '../components/ui';
import Select from '../components/Select';
import { useAuth } from '../lib/auth';
import { patch, post } from '../lib/api';
import { firstName, longDate } from '../lib/format';
import { t } from '../lib/i18n';
import '../styles/family.css';

function CopyIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6A2 2 0 0 0 14 4H6A2 2 0 0 0 4 6V14A2 2 0 0 0 6 16H8" />
    </svg>
  );
}

export function InviteMember() {
  const { user, family, refreshFamily, setMembership } = useAuth();
  const navigate = useNavigate();
  const [toast, showToast] = useToast();
  const [form, setForm] = useState({
    email: '',
    name: '',
    role: 'member',
    note: t('Join us — let’s make home feel a little lighter.'),
  });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const link = `${window.location.origin}/join/${family?.inviteCode}`;
  // Changing the family code (admins only): the old code and link stop working
  const [codeEdit, setCodeEdit] = useState(null);
  const [codeError, setCodeError] = useState(null);
  const [codeBusy, setCodeBusy] = useState(false);

  if (user.familyRole !== 'admin') return <Navigate to="/app/family" replace />;

  const copy = async (text, what) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(what === 'Link' ? t('Link copied') : t('Code copied'));
    } catch {
      showToast(t('Copy didn’t work — select and copy it manually'));
    }
  };

  async function saveCode(body) {
    setCodeBusy(true);
    setCodeError(null);
    try {
      // the answer already holds the updated family: no second request
      const r = await patch('/family/invite-code', body);
      setMembership({ family: r.family });
      setCodeEdit(null);
      showToast(t('New code saved. The old code and link no longer work.'));
    } catch (err) {
      setCodeError(err);
    }
    setCodeBusy(false);
  }

  function submitCode(e) {
    e.preventDefault();
    saveCode({ code: codeEdit });
  }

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

      <div className="family-back">
        <Link to="/app/family" className="dash-button dash-button-white">{t('← Back to family')}</Link>
      </div>

      <div className="family-invite-grid">
        {/* PERSONAL INVITATION */}
        <form className="family-form" onSubmit={submit}>
          <h2>{t('A personal invitation.')}</h2>
          <p className="family-muted">{t('Invite someone to join {family}.', { family: family?.name || t('your family') })}</p>

          <div className="family-field">
            <label htmlFor="invite-email">{t('Email address *')}</label>
            <input id="invite-email" type="email" placeholder={t('example@gmail.com')} required
              value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>

          <div className="family-field">
            <label htmlFor="invite-name">{t('Name (optional)')}</label>
            <input id="invite-name" placeholder={t('Alex Miller')}
              value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>

          <div className="family-field">
            <label htmlFor="invite-role">{t('Role')}</label>
            <Select id="invite-role" value={form.role} onChange={(v) => setForm((f) => ({ ...f, role: v }))}
              options={[
                { value: 'member', label: t('Family member'), hint: t('Creates and does tasks, events and responsibilities') },
                { value: 'admin', label: t('Family admin'), hint: t('Also invites and removes people, gives roles, manages the plan') },
              ]} />
          </div>

          <div className="family-field">
            <label htmlFor="invite-note">{t('Add a note (optional)')}</label>
            <textarea id="invite-note" rows={2} maxLength={500} placeholder={t('Write a personal invitation')}
              value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>

          {error && <p className="family-error" role="alert">{error.message}</p>}

          <button type="submit" className="dash-button" disabled={busy}>{busy ? t('Sending…') : t('Send invitation →')}</button>
          <p className="family-muted family-small-text">{t('Invitations expire after 7 days. They can also join with the link or the code.')}</p>
        </form>

        {/* SHARE FAMILY SPACE */}
        <aside className="family-share-panel">
          <h2>{t('Or share your space.')}</h2>

          <div className="family-field">
            <label htmlFor="invitation-link">{t('Invitation link')}</label>
            <div className="family-copy-field">
              <input id="invitation-link" value={link} readOnly onFocus={(e) => e.target.select()} />
              <button type="button" className="family-copy-button" title={t('Copy invitation link')} aria-label={t('Copy invitation link')}
                onClick={() => copy(link, 'Link')}>
                <CopyIcon />
              </button>
            </div>
          </div>
          <p className="family-muted family-small-text">{t('Share this link privately with your family.')}</p>

          {codeEdit === null ? (
            <>
              <div className="family-field">
                <label htmlFor="family-code">{t('Family invitation code')}</label>
                <div className="family-copy-field">
                  <input id="family-code" className="family-code" value={family?.inviteCode || ''} readOnly />
                  <button type="button" className="family-copy-button" title={t('Copy invitation code')} aria-label={t('Copy invitation code')}
                    onClick={() => copy(family?.inviteCode, 'Code')}>
                    <CopyIcon />
                  </button>
                </div>
              </div>
              <p className="family-muted family-small-text">{t('They can choose “I have an invitation code” and enter it.')}</p>
              <button type="button" className="family-code-change" onClick={() => { setCodeEdit(family?.inviteCode || ''); setCodeError(null); }}>
                {t('Change code')}
              </button>
            </>
          ) : (
            <form className="family-code-form" onSubmit={submitCode}>
              <div className="family-field">
                <label htmlFor="family-code-new">{t('New invitation code')}</label>
                {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
                <input id="family-code-new" className="family-code family-code-input" autoFocus autoComplete="off" spellCheck={false} maxLength={20}
                  value={codeEdit} onChange={(e) => setCodeEdit(e.target.value.toUpperCase().replace(/[^A-Za-z0-9]/g, ''))} />
              </div>
              <p className="family-muted family-small-text">{t('4–20 Latin letters and digits. The old code and link will stop working, so share the new one.')}</p>
              <ErrorBox error={codeError} />
              <div className="family-code-actions">
                <button type="button" className="family-code-random" disabled={codeBusy} onClick={() => saveCode({})}>{t('Make a random code')}</button>
                <button type="button" className="family-code-cancel" disabled={codeBusy} onClick={() => { setCodeEdit(null); setCodeError(null); }}>{t('Cancel')}</button>
                <button type="submit" className="dash-button" disabled={codeBusy || codeEdit.length < 4 || codeEdit === family?.inviteCode}>
                  {codeBusy ? t('Saving…') : t('Save')}
                </button>
              </div>
            </form>
          )}

          <span className="family-small-label">{t('PRIVATE BY DESIGN')}</span>
          <p>{t('Only invited people can access your family’s chores, calendar and responsibilities.')}</p>
        </aside>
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
      <section className="family-form family-sent">
        <div className="family-sent-check" aria-hidden="true">✓</div>
        <h2>{t('You’ve opened the door.')}</h2>
        <strong>{t('Invitation sent to {email}', { email: invitation.email })}</strong>
        <p className="family-muted">
          {invitation.role === 'admin'
            ? t('{who} will join as a family admin after accepting the invitation.', { who })
            : t('{who} will join as a family member after accepting the invitation.', { who })}{' '}
          {t('Until then your family has {n} members.', { n: memberCount })}</p>
        <div className="family-invitation-row family-sent-row">
          <div>
            <strong>{invitation.name || invitation.email} · {t('Pending')}</strong>
            <p>{t('Sent {split} · Expires {split2}', { split: longDate(invitation.createdAt).split(', ')[1], split2: longDate(invitation.expiresAt).split(', ')[1] })}
            </p>
          </div>
        </div>
        <Link to="/app/family" className="dash-button">{t('Back to my family →')}</Link>
        <Link to="/app/family/invite" className="dash-button dash-button-light">{t('Invite someone else')}</Link>
      </section>
    </>
  );
}
