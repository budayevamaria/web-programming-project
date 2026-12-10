import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { MessageCircle, Send, Trash2 } from 'lucide-react';
import { Avatar, ErrorBox, useApi } from './ui';
import { del, post } from '../lib/api';
import { firstName, timeAgo } from '../lib/format';
import { t } from '../lib/i18n';

const MAX = 500;

/** Short messages on a task ("Out of washing powder, can you buy some?"). */
export default function TaskComments({ taskId }) {
  const { data, error, setData } = useApi(`/tasks/${taskId}/comments`);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(null);
  const sectionRef = useRef(null);
  const location = useLocation();

  // Opened from a notification: scroll to the conversation
  useEffect(() => {
    if (location.hash === '#comments' && data) sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [location.hash, data]);

  async function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setActionError(null);
    try {
      const { comment } = await post(`/tasks/${taskId}/comments`, { text });
      setData((d) => ({ comments: [...(d?.comments || []), comment] }));
      setText('');
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(false);
    }
  }

  async function remove(c) {
    setActionError(null);
    try {
      await del(`/tasks/${taskId}/comments/${c.id}`);
      setData((d) => ({ comments: d.comments.filter((x) => x.id !== c.id) }));
    } catch (err) {
      setActionError(err);
    }
  }

  const comments = data?.comments || [];
  return (
    <section className="card task-comments" id="comments" ref={sectionRef} aria-labelledby="comments-title">
      <h2 className="h3" id="comments-title">
        <MessageCircle size={18} />{' '}{t('Comments')}{' '}{comments.length > 0 && <span className="task-comments-count">{comments.length}</span>}
      </h2>

      <ErrorBox error={error || actionError} />
      {data && comments.length === 0 && (
        <p className="muted small">{t('No comments yet. Ask a question or leave a note for whoever does this chore.')}</p>
      )}

      <ul className="task-comment-list">
        {comments.map((c) => (
          <li key={c.id} className={`task-comment ${c.mine ? 'mine' : ''}`}>
            <Avatar name={c.author?.name} color={c.author?.avatarColor} src={c.author?.avatarUrl} size={32} />
            <div className="task-comment-body">
              <div className="task-comment-meta">
                <strong>{c.mine ? t('You') : firstName(c.author?.name || t('Someone'))}</strong>
                <span>{timeAgo(c.createdAt)}</span>
                {c.mine && (
                  <button type="button" className="task-comment-delete" onClick={() => remove(c)} aria-label={t('Delete comment')} title={t('Delete comment')}>
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
              <p>{c.text}</p>
            </div>
          </li>
        ))}
      </ul>

      <form className="task-comment-form" onSubmit={send}>
        <div className="task-field">
          <label htmlFor="comment-text" className="hs-visually-hidden">{t('Write a comment')}</label>
          <textarea id="comment-text" rows={2} maxLength={MAX} placeholder={t('Write a comment…')} value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send(e);
            }} />
        </div>
        <div className="task-comment-actions">
          <span className="tiny muted">{text.length > MAX - 80 ? `${text.length}/${MAX}` : t('Ctrl + Enter to send')}</span>
          <button type="submit" className="dash-button" disabled={busy || !text.trim()}>
            <Send size={14} /> {busy ? t('Sending…') : t('Send')}
          </button>
        </div>
      </form>
    </section>
  );
}
