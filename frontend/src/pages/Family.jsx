import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Topbar } from "../components/Layout";
import { ErrorBox, Loader, useApi, useToast } from "../components/ui";
import { useAuth } from "../lib/auth";
import { del, patch } from "../lib/api";
import {
  firstName,
  ROLE_LABEL,
  shortDate,
  birthdayLabel,
  nextBirthday,
  telHref,
  ownershipText,
} from "../lib/format";
import { t } from "../lib/i18n";
import "../styles/family.css";

const COLORS = ["lavender", "green", "purple", "beige"];
const initials = (name = "") =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0])
    .join("")
    .toUpperCase();

const HOUSEHOLD_ROLES = [
  "Mom",
  "Dad",
  "Parent",
  "Partner",
  "Child",
  "Teen",
  "Grandparent",
  "Roommate",
];

/** Admin-only pop-up: who someone is at home, what they may do in HomeSync, or remove them. */
function MemberManager({ member, isOwner, onSave, onRemove, onClose }) {
  const [householdRole, setHouseholdRole] = useState(member.householdRole || "");
  const [familyRole, setFamilyRole] = useState(member.familyRole);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const name = firstName(member.name);
  const changed =
    householdRole.trim() !== (member.householdRole || "") || familyRole !== member.familyRole;

  useEffect(() => {
    const onKey = e => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function run(action) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <div className="avatar-picker-overlay" onClick={onClose}>
      <form
        className="avatar-picker member-manager"
        role="dialog"
        aria-modal="true"
        aria-labelledby="member-manager-title"
        onClick={e => e.stopPropagation()}
        onSubmit={e => {
          e.preventDefault();
          run(() => onSave(member, { householdRole: householdRole.trim(), familyRole }));
        }}
      >
        <div className="avatar-picker-header">
          <h2 id="member-manager-title">{member.isYou ? t("Your roles") : `Manage ${name}`}</h2>
          <button
            type="button"
            className="avatar-picker-close"
            aria-label={t("Close")}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {!confirming ? (
          <>
            <span className="profile-label">{t("ROLE AT HOME")}</span>
            <div className="member-role-chips">
              {HOUSEHOLD_ROLES.map(r => (
                <button
                  key={r}
                  type="button"
                  className={householdRole === r ? "selected" : ""}
                  aria-pressed={householdRole === r}
                  onClick={() => setHouseholdRole(householdRole === r ? "" : r)}
                >
                  {t(r)}
                </button>
              ))}
            </div>
            <div className="task-field">
              <label htmlFor="member-household-role">{t("Or write your own")}</label>
              <input
                id="member-household-role"
                maxLength={30}
                placeholder={t("e.g. Grandma, Nanny, Big sister")}
                value={householdRole}
                onChange={e => setHouseholdRole(e.target.value)}
              />
            </div>

            <span className="profile-label">{t("ACCESS IN HOMESYNC")}</span>
            <div className="member-access">
              {[
                [
                  "admin",
                  "Family admin",
                  "Invites and removes people, gives roles, manages the plan.",
                ],
                ["member", "Family member", "Creates and does tasks, events and responsibilities."],
              ].map(([value, label, hint]) => (
                <label key={value} className={familyRole === value ? "selected" : ""}>
                  <input
                    type="radio"
                    name="family-role"
                    value={value}
                    checked={familyRole === value}
                    onChange={() => setFamilyRole(value)}
                  />
                  <span>
                    <strong>{t(label)}</strong>
                    <small>{t(hint)}</small>
                  </span>
                </label>
              ))}
            </div>

            {error && (
              <p className="auth-error" role="alert">
                {error.message}
              </p>
            )}

            <button type="submit" className="dash-button" disabled={busy || !changed}>
              {busy ? t("Saving…") : t("Save changes")}
            </button>

            {!member.isYou && !isOwner && (
              <button
                type="button"
                className="member-remove-link"
                onClick={() => setConfirming(true)}
              >
                {t("Remove {name} from the family", { name })}
              </button>
            )}
            {!member.isYou && isOwner && (
              <p className="profile-hint">
                {t("{name} created this family, so they can’t be removed.", { name })}
              </p>
            )}
          </>
        ) : (
          <div className="member-remove-confirm">
            <p>
              <strong>
                {t("Remove {name} from {familyName}?", {
                  name: member.name,
                  familyName: member.familyName,
                })}
              </strong>
            </p>
            <ul>
              <li>
                {member.activeChores
                  ? t("{name}’s open chores ({n}) will become tasks for everyone.", {
                      name,
                      n: member.activeChores,
                    })
                  : t("{name} has no open chores.", { name })}
              </li>
              <li>
                {member.responsibilities
                  ? t("{name}’s responsibilities will move to you, so nothing gets forgotten.", {
                      name,
                    })
                  : t("{name} carries no responsibilities right now.", { name })}
              </li>
              <li>
                {t("{name} keeps their account and can be invited back with the family code.", {
                  name,
                })}
              </li>
            </ul>
            {error && (
              <p className="auth-error" role="alert">
                {error.message}
              </p>
            )}
            <div className="member-remove-actions">
              <button
                type="button"
                className="dash-button member-remove-button"
                disabled={busy}
                onClick={() => run(() => onRemove(member))}
              >
                {busy ? t("Removing…") : `Yes, remove ${name}`}
              </button>
              <button
                type="button"
                className="dash-button dash-button-light"
                disabled={busy}
                onClick={() => setConfirming(false)}
              >
                {t("Cancel")}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}

export default function Family() {
  const { user, refreshFamily, setMembership } = useAuth();
  const { data, error, loading, reload, setData } = useApi("/family");
  const [toast, showToast] = useToast();
  const family = data?.family;
  const isAdmin = user.familyRole === "admin";
  const [managing, setManaging] = useState(null);
  // Renaming the family (admins only)
  const [nameEdit, setNameEdit] = useState(null);
  const [nameBusy, setNameBusy] = useState(false);
  const [nameError, setNameError] = useState(null);

  async function saveName(e) {
    e.preventDefault();
    const name = nameEdit.trim();
    if (!name || name === family?.name) return;
    setNameBusy(true);
    setNameError(null);
    try {
      const { family: updated } = await patch("/family", { name });
      // the answer is the updated family: show it here and in the sidebar at once
      setData((d) => ({ ...d, family: updated }));
      setMembership({ family: updated });
      setNameEdit(null);
      showToast(t("Family name saved"));
    } catch (err) {
      setNameError(err);
    }
    setNameBusy(false);
  }

  useEffect(() => {
    if (data) refreshFamily();
    // keep the shared family state in sync with what this page shows
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  async function saveMember(member, changes) {
    const { member: updated } = await patch(`/family/members/${member.id}`, changes);
    // Your own access may just have changed: update the app (sidebar, buttons) straight away
    if (member.isYou) setMembership({ user: { ...user, ...updated } });
    setManaging(null);
    showToast(
      member.isYou
        ? t("Your roles are saved")
        : t("{name}’s roles are saved", { name: firstName(member.name) })
    );
    reload();
  }

  async function removeMember(member) {
    await del(`/family/members/${member.id}`);
    setManaging(null);
    showToast(t("{name} was removed from the family", { name: firstName(member.name) }));
    reload();
  }

  async function cancelInvite(inv) {
    try {
      await del(`/family/invitations/${inv.id}`);
      showToast(t("Invitation cancelled"));
      reload();
    } catch (err) {
      showToast(err.message);
    }
  }

  return (
    <>
      <Topbar crumb="Family" />

      <div className="family-toolbar">
        <div className="family-title">
          {nameEdit === null ? (
            <div className="family-name-row">
              <h1>{family?.name || t("Family")}</h1>
              {isAdmin && family && (
                <button type="button" className="family-name-edit" title={t("Rename the family")} aria-label={t("Rename the family")}
                  onClick={() => { setNameEdit(family.name); setNameError(null); }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                  </svg>
                </button>
              )}
            </div>
          ) : (
            <form className="family-name-form" onSubmit={saveName}>
              <label htmlFor="family-name" className="hs-visually-hidden">{t("Family name")}</label>
              {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
              <input id="family-name" autoFocus autoComplete="off" maxLength={80} value={nameEdit}
                onChange={(e) => setNameEdit(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Escape") setNameEdit(null); }} />
              <button type="button" className="family-name-cancel" disabled={nameBusy} onClick={() => setNameEdit(null)}>{t("Cancel")}</button>
              <button type="submit" className="dash-button" disabled={nameBusy || !nameEdit.trim() || nameEdit.trim() === family?.name}>
                {nameBusy ? t("Saving…") : t("Save")}
              </button>
            </form>
          )}
          {nameError && <ErrorBox error={nameError} />}
          {family && (
            <p>
              {t("Invitation code")} <span className="family-code">{family.inviteCode}</span>
            </p>
          )}
        </div>
        {isAdmin && (
          <Link to="/app/family/invite" className="dash-button">
            {t("+ Invite member")}
          </Link>
        )}
      </div>

      <ErrorBox error={error} />
      {loading && !family && <Loader />}

      {family && (
        <>
          {/* FAMILY MEMBERS */}
          <section className="family-member-grid">
            {family.members.map((m, i) => {
              const color = COLORS[i % COLORS.length];
              return (
                <article key={m.id} className="family-member-card">
                  <div
                    className={`family-avatar family-color-${color}`}
                    style={m.avatarColor ? { background: m.avatarColor } : undefined}
                  >
                    {m.avatarUrl ? (
                      <img src={m.avatarUrl} alt="" className="family-avatar-photo" />
                    ) : (
                      initials(m.name)
                    )}
                  </div>
                  <h2>{m.name}</h2>
                  <p className="family-role">
                    {m.householdRole && (
                      <span className="family-household-role">{t(m.householdRole)}</span>
                    )}
                    {m.isYou ? t("You · ") : ""}
                    {ROLE_LABEL[m.familyRole]}
                  </p>
                  {m.bio && <p className="family-bio">“{m.bio}”</p>}
                  {(m.phone || m.birthday) && (
                    <div className="family-contact">
                      {m.birthday && (
                        <span
                          className={
                            nextBirthday(m.birthday).days <= 30 ? "family-birthday-soon" : undefined
                          }
                        >
                          🎂 {birthdayLabel(m.birthday)}
                        </span>
                      )}
                      {m.phone && !m.isYou && <a href={telHref(m.phone)}>📞 {m.phone}</a>}
                      {m.phone && m.isYou && <span>📞 {m.phone}</span>}
                    </div>
                  )}

                  <div className={`family-work-card family-color-${color}`}>
                    <strong>{t("{n} active chores", { n: m.activeChores })}</strong>
                    <span>{t("Assigned, not assumed.")}</span>
                  </div>

                  <span className="family-small-label">{t("MENTAL-LOAD OWNERSHIP")}</span>
                  <p className="family-ownership">
                    {ownershipText(m.ownership)}
                    {m.responsibilities > 0 && ` · ${m.responsibilities}`}
                  </p>

                  <Link
                    to={`/app/mental-load?owner=${m.id}`}
                    className="dash-button dash-button-light"
                  >
                    {t("View responsibilities →")}
                  </Link>

                  {isAdmin && (
                    <button
                      type="button"
                      className="family-role-switch"
                      onClick={() => setManaging(m)}
                    >
                      {m.isYou ? t("Set your role") : t("Manage roles · remove")}
                    </button>
                  )}
                </article>
              );
            })}
          </section>

          {/* FAMILY PLAN */}
          {/* <section
            className={`family-plan ${family.plan.isPremium ? "family-color-green" : "family-color-lavender"}`}
          >
            <div>
              <span className="family-small-label">{t("FAMILY PLAN")}</span>
              <h2>{family.plan.isPremium ? t("Premium") : t("Free")}</h2>
              <p>
                {family.plan.isPremium
                  ? t(
                      "Advanced analytics, AI recommendations and report exports for everyone, until {date}.",
                      { date: shortDate(family.plan.premiumUntil) }
                    )
                  : t(
                      "Basic tasks, family groups, reminders and statistics. Premium adds advanced analytics, AI recommendations and report exports."
                    )}
              </p>
            </div>
            <Link to="/app/billing" className="dash-button dash-button-white">
              {family.plan.isPremium || !isAdmin
                ? t("Plan & billing →")
                : t("Upgrade to Premium →")}
            </Link>
          </section> */}

          {/* PENDING INVITATIONS */}
          {family.pendingInvitations.length > 0 && (
            <section className="family-info-panel">
              <h2>{t("Pending invitations")}</h2>
              {family.pendingInvitations.map(inv => (
                <div className="family-invitation-row" key={inv.id}>
                  <div>
                    <strong>{inv.name || inv.email}</strong>
                    <p>
                      {t("Sent {shortDate} · Expires {shortDate2}", {
                        shortDate: shortDate(inv.createdAt),
                        shortDate2: shortDate(inv.expiresAt),
                      })}
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      className="family-cancel-invitation"
                      onClick={() => cancelInvite(inv)}
                    >
                      {t("Cancel")}
                    </button>
                  )}
                </div>
              ))}
            </section>
          )}

          {/* FAMILY INFORMATION */}
          <section className="family-bottom-grid">
            {/* <article className="family-info-panel">
              <h2>{t("Everyone has a place.")}</h2>
              <strong>{t("Family admin")}</strong>
              <p>
                {t(
                  "Manages invitations, family settings and the family’s plan. Everyone can create tasks, plan events and share responsibilities."
                )}
              </p>
              <strong>{t("Family member")}</strong>
              <p>
                {t(
                  "Can view the family space, own chores and take responsibility for the invisible work."
                )}
              </p>
            </article> */}

            {/* <article className="family-balance-panel">
              <h2>{t('Fair doesn\'t have to mean equal.')}</h2>
              <p>{t('Talk about time, energy and capacity. Review the balance together each week, without keeping score.')}</p>
              <Link to="/app/analytics" className="dash-button dash-button-white">{t('See our balance →')}</Link>
            </article> */}
          </section>
        </>
      )}
      {managing && family && (
        <MemberManager
          member={{ ...managing, familyName: family.name }}
          isOwner={managing.id === family.owner}
          onSave={saveMember}
          onRemove={removeMember}
          onClose={() => setManaging(null)}
        />
      )}
      {toast}
    </>
  );
}
