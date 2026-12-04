import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Gem, Plus } from 'lucide-react';
import { Topbar } from '../components/Layout';
import { Avatar, ErrorBox, Loader, useApi, useToast } from '../components/ui';
import { useAuth } from '../lib/auth';
import { del, patch } from '../lib/api';
import { firstName, ROLE_LABEL, shortDate } from '../lib/format';

const CHORE_TONES = ['tone-mist', 'tone-olive', 'tone-lavender', 'tone-sand'];

export default function Family() {
  const { user, refreshFamily } = useAuth();
  const { data, error, loading, reload } = useApi('/family');
  const [toast, showToast] = useToast();
  const family = data?.family;
  const isAdmin = user.familyRole === 'admin';

  useEffect(() => {
    if (data) refreshFamily();
    // keep the shared family state in sync with what this page shows
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  async function setRole(member, role) {
    try {
      await patch(`/family/members/${member.id}`, { familyRole: role });
      showToast(`${firstName(member.name)} is now a ${ROLE_LABEL[role].toLowerCase()}`);
      reload();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function cancelInvite(inv) {
    await del(`/family/invitations/${inv.id}`);
    showToast('Invitation cancelled');
    reload();
  }

  return (
    <>
      <Topbar crumb="Family" />
      <div className="row-between" style={{ marginBottom: 24, flexWrap: 'wrap' }}>
        <div>
          <h1 className="h2" style={{ fontSize: 28 }}>{family?.name || 'Family'}</h1>
          {family && (
            <p className="small muted" style={{ marginTop: 6 }}>
              Invitation code <span className="semibold" style={{ letterSpacing: '0.2em', color: 'var(--ink)' }}>{family.inviteCode}</span>
            </p>
          )}
        </div>
        {isAdmin && (
          <Link to="/app/family/invite" className="btn btn-dark" style={{ minWidth: 184 }}>
            <Plus size={16} /> Invite member
          </Link>
        )}
      </div>

      <ErrorBox error={error} />
      {loading && !family && <Loader />}
      {family && (
        <div className="stack-lg">
          <section className="grid-3">
            {family.members.map((m, i) => (
              <article key={m.id} className="card stack" style={{ gap: 14 }}>
                <Avatar name={m.name} color={m.avatarColor} size={56} />
                <div>
                  <div className="h3" style={{ fontSize: 22 }}>{m.name}</div>
                  <div className="tiny muted" style={{ marginTop: 6 }}>
                    {m.isYou ? 'You · ' : ''}{ROLE_LABEL[m.familyRole]}
                  </div>
                </div>
                <div className={`card ${CHORE_TONES[i % CHORE_TONES.length]}`} style={{ boxShadow: 'none', padding: '14px 16px', borderRadius: 18 }}>
                  <div className="semibold" style={{ fontSize: 16 }}>{m.activeChores} active chore{m.activeChores === 1 ? '' : 's'}</div>
                  <div className="tiny" style={{ marginTop: 4 }}>Assigned, not assumed.</div>
                </div>
                <div className="stack-sm">
                  <span className="eyebrow" style={{ fontSize: 10 }}>Mental-load ownership</span>
                  <span className="small" style={{ fontWeight: 500 }}>
                    {m.ownership}
                    {m.responsibilities > 0 && <span className="muted"> · {m.responsibilities}</span>}
                  </span>
                </div>
                <Link to={`/app/mental-load?owner=${m.id}`} className="btn btn-light btn-block btn-sm">View responsibilities →</Link>
                {isAdmin && !m.isYou && (
                  <button className="tiny muted" style={{ textDecoration: 'underline' }}
                    onClick={() => setRole(m, m.familyRole === 'admin' ? 'member' : 'admin')}>
                    {m.familyRole === 'admin' ? 'Make family member' : 'Make family admin'}
                  </button>
                )}
              </article>
            ))}
          </section>

          <section className={`card row-between ${family.plan.isPremium ? 'tone-olive' : 'tone-mist'}`} style={{ boxShadow: 'none', flexWrap: 'wrap' }}>
            <div className="stack-sm">
              <span className="eyebrow">Family plan</span>
              <span className="h3 row" style={{ gap: 8 }}>
                {family.plan.isPremium ? <><Gem size={18} /> Premium</> : 'Free'}
              </span>
              <span className="small">
                {family.plan.isPremium
                  ? `Advanced analytics, AI recommendations and report exports for everyone, until ${shortDate(family.plan.premiumUntil)}.`
                  : 'Basic tasks, family groups, reminders and statistics. Premium adds advanced analytics, AI recommendations and report exports.'}
              </span>
            </div>
            <Link to="/app/billing" className="btn btn-white">{family.plan.isPremium || !isAdmin ? 'Plan & billing →' : 'Upgrade to Premium →'}</Link>
          </section>

          {family.pendingInvitations.length > 0 && (
            <section className="card stack">
              <h2 className="h3">Pending invitations</h2>
              {family.pendingInvitations.map((inv) => (
                <div key={inv.id} className="row-between" style={{ flexWrap: 'wrap' }}>
                  <div>
                    <div className="semibold">{inv.name || inv.email}{'  ·  '}Pending</div>
                    <div className="tiny muted">Sent {shortDate(inv.createdAt)} · Expires {shortDate(inv.expiresAt)}</div>
                  </div>
                  {isAdmin && <button className="btn btn-light btn-sm" onClick={() => cancelInvite(inv)}>Cancel</button>}
                </div>
              ))}
            </section>
          )}

          <section className="split" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' }}>
            <div className="card stack">
              <h2 className="h2">Everyone has a place.</h2>
              <div className="stack-sm">
                <span className="semibold small">Family admin</span>
                <span className="small muted">Manages invitations, family settings and the family’s plan. Everyone can create tasks, plan events and share responsibilities.</span>
              </div>
              <div className="stack-sm">
                <span className="semibold small">Family member</span>
                <span className="small muted">Can view the family space, own chores and take responsibility for the invisible work.</span>
              </div>
            </div>
            <div className="card tone-sand stack" style={{ boxShadow: 'none' }}>
              <h2 className="h2">Fair doesn’t have to mean equal.</h2>
              <p className="small" style={{ lineHeight: 1.5 }}>
                Talk about time, energy and capacity. Review the balance together each week — without keeping score.
              </p>
              <Link to="/app/analytics" className="btn btn-white btn-block">See our balance →</Link>
            </div>
          </section>
        </div>
      )}
      {toast}
    </>
  );
}
