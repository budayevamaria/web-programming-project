import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Topbar } from '../components/Layout';
import { Avatar, useApi, useToast } from '../components/ui';
import { PasswordInput } from '../components/Public';
import DatePicker from '../components/DatePicker';
import { LangPicker, ThemePicker } from '../components/ThemeSwitch';
import { useAuth } from '../lib/auth';
import { api, del, patch, post, tokenStore } from '../lib/api';
import { ROLE_LABEL, birthdayLabel, firstName, ownershipText } from '../lib/format';
import { t, locale } from '../lib/i18n';
import '../styles/profile.css';

const put = (path, body) => api(path, { method: 'PUT', body });

/** Crop the middle square of a photo and shrink it to 256×256 JPEG (about 20–40 KB). */
function squarePhoto(file, size = 256) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; // transparent PNGs get a white background
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(t('This photo can’t be opened here. Try a JPEG or PNG.')));
    };
    img.src = url;
  });
}

// Same colours the server picks from for new accounts
const COLORS = ['#E0E3ED', '#C9DA99', '#B9B5DF', '#F3D6B8', '#BFDCE5', '#F2C4CE'];

/** Pop-up for choosing the avatar: one of the coloured initials, or your own photo. */
function AvatarPicker({ user, members = [], busy, error, onColor, onTaskColor, onUpload, onRemovePhoto, onClose }) {
  const fileRef = useRef(null);
  const current = (user.avatarColor || '').toUpperCase();
  // Colours other people already have: your tasks would look like theirs
  const takenBy = Object.fromEntries(
    members.filter((m) => m.id !== user.id).map((m) => [String(m.avatarColor).toUpperCase(), firstName(m.name)])
  );
  const allTaken = COLORS.every((c) => takenBy[c] && c !== current);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="avatar-picker-overlay" onClick={onClose}>
      <div className="avatar-picker" role="dialog" aria-modal="true" aria-labelledby="avatar-picker-title" onClick={(e) => e.stopPropagation()}>
        <div className="avatar-picker-header">
          <h2 id="avatar-picker-title">{t('Choose your avatar')}</h2>
          <button type="button" className="avatar-picker-close" aria-label={t('Close')} onClick={onClose}>×</button>
        </div>

        <p className="avatar-picker-note">
          <i style={{ background: user.avatarColor }} />{' '}{t('Your tasks are shown in your avatar colour, so everyone can tell them apart. Tasks for the whole family are')}{' '}<b className="avatar-picker-everyone">{t('yellow')}</b>.
        </p>

        <span className="profile-label">{t('INITIALS')}</span>
        <div className="profile-colors" role="radiogroup" aria-label={t('Avatar colour')}>
          {COLORS.map((c) => {
            const selected = !user.avatarUrl && current === c;
            const taken = !allTaken && takenBy[c] && c !== current;
            return (
              <button key={c} type="button" role="radio" aria-checked={selected}
                aria-label={taken ? t('Initials on {color}, used by {name}', { color: c, name: takenBy[c] }) : t('Initials on {color}', { color: c })}
                title={taken ? t('{name} already uses this colour', { name: takenBy[c] }) : undefined}
                className={`profile-color ${selected ? 'selected' : ''} ${taken ? 'taken' : ''}`} disabled={busy || taken} onClick={() => onColor(c)}>
                <Avatar name={user.name} color={c} size={52} />
                {taken && <small>{takenBy[c]}</small>}
              </button>
            );
          })}
        </div>

        <span className="profile-label">{t('YOUR PHOTO')}</span>
        <div className="avatar-picker-photo">
          {user.avatarUrl && (
            <span className={`profile-color selected`} aria-label={t('Your current photo')}>
              <Avatar name={user.name} color={user.avatarColor} src={user.avatarUrl} size={52} />
            </span>
          )}
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) onUpload(file);
            }} />
          <button type="button" className="dash-button" disabled={busy} onClick={() => fileRef.current?.click()}>
            {busy ? t('Saving…') : user.avatarUrl ? t('Upload another photo') : t('Upload your photo')}
          </button>
          {user.avatarUrl && (
            <button type="button" className="profile-photo-remove" disabled={busy} onClick={onRemovePhoto}>{t('Remove photo')}</button>
          )}
        </div>
        <p className="profile-hint">{t('JPEG, PNG or WebP. We’ll crop it to a square for you.')}</p>

        {user.avatarUrl && (
          <>
            <span className="profile-label">{t('COLOUR OF YOUR TASKS')}</span>
            <div className="avatar-picker-task-colors" role="radiogroup" aria-label={t('Colour of your tasks')}>
              {COLORS.map((c) => {
                const taken = !allTaken && takenBy[c] && c !== current;
                return (
                  <button key={c} type="button" role="radio" aria-checked={current === c}
                    aria-label={taken ? t('{color}, used by {name}', { color: c, name: takenBy[c] }) : c}
                    title={taken ? t('{name} already uses this colour', { name: takenBy[c] }) : t('Keep your photo, use this colour for tasks')}
                    className={`${current === c ? 'selected' : ''} ${taken ? 'taken' : ''}`}
                    style={{ background: c }} disabled={busy || taken} onClick={() => onTaskColor(c)} />
                );
              })}
            </div>
          </>
        )}

        {error && <p className="auth-error" role="alert">{error.message}</p>}
      </div>
    </div>
  );
}

export default function Profile() {
  const { user, family, logout, setMembership, refreshFamily } = useAuth();
  const fam = useApi('/family');
  const me = fam.data?.family.members.find((m) => m.isYou);
  const [toast, showToast] = useToast();

  const saved = { name: user.name, phone: user.phone || '', birthday: user.birthday || '', bio: user.bio || '' };
  const [details, setDetails] = useState(saved);
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState(null);
  const setField = (key) => (value) => setDetails((d) => ({ ...d, [key]: value }));
  const changed = Object.keys(saved).some((k) => details[k].trim() !== saved[k]);

  const emptyPw = { currentPassword: '', newPassword: '', confirm: '' };
  const [pw, setPw] = useState(emptyPw);
  const [savingPw, setSavingPw] = useState(false);
  const [pwError, setPwError] = useState(null);

  const [picker, setPicker] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState(null);

  /** Store the updated user everywhere it shows (sidebar, top bar, family). */
  function applyUser(u) {
    setMembership({ user: u });
    refreshFamily();
    fam.reload();
  }

  async function runAvatar(action, message) {
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      applyUser(await action());
      showToast(t(message));
      setPicker(false);
    } catch (err) {
      setAvatarError(err);
    } finally {
      setAvatarBusy(false);
    }
  }

  const pickColor = (color) =>
    runAvatar(async () => {
      // Choosing initials replaces the photo
      if (user.avatarUrl) await del('/auth/me/avatar');
      return (await patch('/auth/me', { avatarColor: color })).user;
    }, 'Avatar updated');

  const uploadPhoto = (file) => {
    if (!file.type.startsWith('image/')) return setAvatarError(new Error(t('Choose an image file.')));
    if (file.size > 15 * 1024 * 1024) return setAvatarError(new Error(t('That photo is larger than 15 MB.')));
    return runAvatar(async () => (await put('/auth/me/avatar', { image: await squarePhoto(file) })).user, 'Photo updated');
  };

  // Keeps the photo, only changes the colour your tasks wear
  const pickTaskColor = (color) =>
    runAvatar(async () => (await patch('/auth/me', { avatarColor: color })).user, 'Task colour updated');

  const removePhoto = () => runAvatar(async () => (await del('/auth/me/avatar')).user, 'Photo removed');

  async function saveDetails(e) {
    e.preventDefault();
    setSavingDetails(true);
    setDetailsError(null);
    try {
      const body = Object.fromEntries(Object.entries(details).map(([k, v]) => [k, v.trim()]));
      const u = (await patch('/auth/me', body)).user;
      applyUser(u);
      setDetails({ name: u.name, phone: u.phone, birthday: u.birthday, bio: u.bio });
      showToast(t('Profile saved'));
    } catch (err) {
      setDetailsError(err);
    } finally {
      setSavingDetails(false);
    }
  }

  async function savePassword(e) {
    e.preventDefault();
    setPwError(null);
    if (pw.newPassword.length < 8 || !/\d/.test(pw.newPassword)) {
      return setPwError(new Error(t('Your new password needs at least 8 characters, with a number.')));
    }
    if (pw.newPassword !== pw.confirm) return setPwError(new Error(t('The new passwords don’t match.')));
    setSavingPw(true);
    try {
      const r = await post('/auth/password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      if (r.token) tokenStore.replace(r.token); // other devices are signed out, this one stays in
      setPw(emptyPw);
      showToast(t('Password changed. Other devices have been signed out.'));
    } catch (err) {
      setPwError(err);
    } finally {
      setSavingPw(false);
    }
    return undefined;
  }

  const since = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString(locale(), locale() === 'ru-RU' ? { day: 'numeric', month: 'long', year: 'numeric' } : { month: 'long', year: 'numeric' }).replace(/ г\.$/, '')
    : null;

  return (
    <>
      <Topbar crumb="Profile" />

      {/* WHO YOU ARE */}
      <section className="profile-hero">
        <div className="profile-photo">
          <button type="button" className="profile-avatar-button" onClick={() => { setAvatarError(null); setPicker(true); }}
            aria-label={t('Change avatar')} title={t('Change avatar')}>
            <Avatar name={user.name} color={user.avatarColor} src={user.avatarUrl} size={96} />
          </button>
          <button type="button" className="profile-photo-button" onClick={() => { setAvatarError(null); setPicker(true); }}>{t('Change avatar')}</button>
        </div>
        <div className="profile-hero-text">
          <span className="profile-label">{t('YOUR PROFILE')}</span>
          <h1>{user.name}</h1>
          <p>{user.email}{user.phone ? ` · ${user.phone}` : ''}</p>
          {user.bio && <p className="profile-bio">“{user.bio}”</p>}
          <div className="profile-tags">
            {user.householdRole && <span>{t(user.householdRole)}</span>}
            <span>{ROLE_LABEL[user.familyRole]}</span>
            {family && <span>{family.name}</span>}
            {family?.plan?.isPremium && <span className="profile-tag-premium">{t('Premium')}</span>}
            {user.birthday && <span>{birthdayLabel(user.birthday)}</span>}
            {since && <span>{t('Member since {since}', { since })}</span>}
          </div>
        </div>
        <button type="button" className="dash-button dash-button-white profile-logout" onClick={logout}>{t('Log out')}</button>
      </section>

      {/* WHAT YOU CARRY */}
      <section className="dash-stat-grid profile-stats">
        <Link to="/app/tasks?view=mine" className="dash-stat dash-color-green">
          <strong>{me ? me.activeChores : '–'}</strong>
          <span>{t('Your active chores')}</span>
        </Link>
        <Link to={`/app/mental-load?owner=${user.id}`} className="dash-stat dash-color-purple">
          <strong>{me ? me.responsibilities : '–'}</strong>
          <span>{t('Your responsibilities')}</span>
        </Link>
        <Link to="/app/mental-load" className="dash-stat dash-color-lavender">
          <strong className="profile-stat-text">{ownershipText(me?.ownership) || '–'}</strong>
          <span>{t('Mental-load ownership')}</span>
        </Link>
        <Link to="/app/family" className="dash-stat dash-color-beige">
          <strong>{fam.data ? fam.data.family.members.length : '–'}</strong>
          <span>{t('People in your family')}</span>
        </Link>
      </section>

      <section className="profile-grid">
        {/* DETAILS */}
        <form className="dash-panel profile-form" onSubmit={saveDetails}>
          <h2>{t('Your details')}</h2>

          <div className="task-field">
            <label htmlFor="profile-name">{t('Full name')}</label>
            <input id="profile-name" required maxLength={60} autoComplete="name"
              value={details.name} onChange={(e) => setField('name')(e.target.value)} />
          </div>

          <div className="task-field">
            <label htmlFor="profile-email">{t('Email address')}</label>
            <input id="profile-email" value={user.email} readOnly disabled />
            <span className="profile-hint">{t('Your email is how you log in, so it can’t be changed here.')}</span>
          </div>

          <div className="profile-field-row">
            <div className="task-field">
              <label htmlFor="profile-phone">{t('Phone number')}{' '}<em>{t('optional')}</em></label>
              <input id="profile-phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={25}
                placeholder="+7 701 555 0142" value={details.phone} onChange={(e) => setField('phone')(e.target.value)} />
            </div>

            <div className="task-field">
              <label htmlFor="profile-birthday">{t('Birthday')}{' '}<em>{t('optional')}</em></label>
              <DatePicker id="profile-birthday" value={details.birthday} onChange={setField('birthday')}
                maxDate={new Date()} minDate={new Date(1900, 0, 1)} openToDate={details.birthday ? undefined : new Date(2000, 0, 1)}
                showYearDropdown showMonthDropdown dropdownMode="select" todayButton={null} placeholderText={t("Select your birthday")} />
            </div>
          </div>

          <div className="task-field">
            <label htmlFor="profile-bio">{t('About me')}{' '}<em>{t('optional')}</em></label>
            <textarea id="profile-bio" rows={3} maxLength={160}
              placeholder={t('What you usually take care of, how to reach you best…')}
              value={details.bio} onChange={(e) => setField('bio')(e.target.value)} />
            <span className="profile-hint">{t('{length}/160 · Your family sees your phone, birthday and this note.', { length: details.bio.length })}</span>
          </div>

          {detailsError && <p className="auth-error" role="alert">{detailsError.message}</p>}

          <button type="submit" className="dash-button" disabled={savingDetails || !details.name.trim() || !changed}>
            {savingDetails ? t('Saving…') : t('Save changes')}
          </button>
        </form>

        {/* PASSWORD */}
        <form className="dash-panel profile-form auth-form" onSubmit={savePassword}>
          <h2>{t('Password')}</h2>

          <div className="auth-field">
            <label htmlFor="profile-current">{t('Current password')}</label>
            <PasswordInput id="profile-current" autoComplete="current-password" required
              value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
          </div>

          <div className="auth-field">
            <label htmlFor="profile-new">{t('New password')}</label>
            <PasswordInput id="profile-new" autoComplete="new-password" required
              value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />
          </div>

          <div className="auth-field">
            <label htmlFor="profile-confirm">{t('Repeat new password')}</label>
            <PasswordInput id="profile-confirm" autoComplete="new-password" required
              value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
          </div>

          <p className="auth-note">{t('At least 8 characters, with a number.')}</p>
          {pwError && <p className="auth-error" role="alert">{pwError.message}</p>}

          <button type="submit" className="dash-button" disabled={savingPw}>
            {savingPw ? t('Saving…') : t('Change password')}
          </button>
        </form>

        {/* APPEARANCE */}
        <section className="dash-panel profile-form profile-appearance" aria-labelledby="appearance-title">
          <h2 id="appearance-title">{t('Appearance')}</h2>
          <p className="profile-hint">{t('Saved to your account, so every device you use opens the same way.')}</p>
          <ThemePicker />
          <h3 className="profile-subtitle" id="language-title">{t('Language')}</h3>
          <LangPicker />
        </section>
      </section>

      {picker && (
        <AvatarPicker user={user} members={fam.data?.family.members} busy={avatarBusy} error={avatarError}
          onColor={pickColor} onTaskColor={pickTaskColor} onUpload={uploadPhoto} onRemovePhoto={removePhoto} onClose={() => setPicker(false)} />
      )}
      {toast}
    </>
  );
}
