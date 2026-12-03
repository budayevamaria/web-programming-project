
import { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api } from '../api.js';

const suggestions = [
  'What work are we not seeing?',
  'How is our workload shared?',
  'What could we try this week?',
];

const welcomeMessage = {
  role: 'assistant',
  type: 'welcome',
  title: 'Hi Nika, what’s on your mind?',
  text: 'I can help you see the work behind the work — and find a way to share it that feels right for your family.',
};

function AIResponse({ children }) {
  return (
    <div className="hs-markdown">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>
        {String(children || '')}
      </ReactMarkdown>
    </div>
  );
}

export default function AIAssistant({
  onSpecialistResults,
  onNewConversation,
}) {
  const bottomRef = useRef(null);

  const [messages, setMessages] = useState([welcomeMessage]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadHistory() {
      const analysisId = localStorage.getItem('homesyncAnalysisId');

      if (!analysisId) {
        setLoadingHistory(false);
        return;
      }

      try {
        const data = await api(
          `/ai/${encodeURIComponent(analysisId)}`
        );

        if (cancelled) return;

        const restoredMessages = [];

        for (const item of data.history || []) {
          if (item.message) {
            restoredMessages.push({
              role: 'user',
              text: item.message,
            });
          }

          if (item.reply) {
            restoredMessages.push({
              role: 'assistant',
              type: 'normal',
              text: item.reply,
            });
          }
        }

        if (restoredMessages.length) {
          setMessages([welcomeMessage, ...restoredMessages]);
        }

        if (data.specialistResults && onSpecialistResults) {
          onSpecialistResults(data.specialistResults);
        }
      } catch (err) {
        if (!cancelled) {
          setError('Could not restore conversation history.');
          console.error('History loading failed:', err);
        }
      } finally {
        if (!cancelled) setLoadingHistory(false);
      }
    }

    loadHistory();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, loadingHistory]);

  async function sendMessage(text = input) {
    const message = text.trim();

    if (!message || loading || loadingHistory) return;

    setInput('');
    setError('');

    setMessages((previous) => [
      ...previous,
      { role: 'user', text: message },
    ]);

    setLoading(true);

    try {
      const analysisId = localStorage.getItem('homesyncAnalysisId');

      const data = await api('/ai', {
        method: 'POST',
        body: {
          message,
          ...(analysisId ? { analysisId } : {}),
        },
      });

      if (!data.success) {
        throw new Error(data.error || 'AI request failed');
      }

      if (data.analysisId) {
        localStorage.setItem(
          'homesyncAnalysisId',
          data.analysisId
        );
      }

      if (data.specialistResults && onSpecialistResults) {
        onSpecialistResults(data.specialistResults);
      }

      setMessages((previous) => [
        ...previous,
        {
          role: 'assistant',
          type: 'normal',
          text: data.reply,
        },
      ]);
    } catch (err) {
      setError(err.message || 'Could not connect to AI');
    } finally {
      setLoading(false);
    }
  }

  function newConversation() {
    localStorage.removeItem('homesyncAnalysisId');

    setMessages([welcomeMessage]);
    setInput('');
    setError('');

    onNewConversation?.();
  }

  return (
    <div className="hs-assistant-page">
      <div className="hs-assistant-grid">
        <section className="hs-chat-panel">
          <div className="hs-chat-brand">
            <span className="hs-chat-brand-icon">♧</span>
            <strong>HomeSync AI</strong>
          </div>

          <div className="hs-chat-caption">
            YOUR HOUSEHOLD · CONVERSATION
          </div>

          <div className="hs-conversation">
            {loadingHistory && (
              <div className="hs-thinking">
                Loading conversation...
              </div>
            )}

            {!loadingHistory && messages.map((msg, index) => (
              <div
                key={index}
                className={`hs-chat-message ${msg.role} ${msg.type || ''}`}
              >
                {msg.role === 'assistant' && msg.type === 'welcome' && (
                  <div className="hs-message-card welcome-card">
                    <strong>{msg.title}</strong>
                    <p>{msg.text}</p>
                  </div>
                )}

                {msg.role === 'assistant' && msg.type === 'normal' && (
                  <div className="hs-message-card normal-card">
                    <small>HOMESYNC AI</small>
                    <AIResponse>{msg.text}</AIResponse>
                  </div>
                )}

                {msg.role === 'user' && (
                  <>
                    <small className="hs-you-label">YOU</small>
                    <div className="hs-user-message">
                      {msg.text}
                    </div>
                  </>
                )}
              </div>
            ))}

            {loading && (
              <div className="hs-thinking">
                HomeSync AI is thinking...
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {error && (
            <div className="hs-ai-error">{error}</div>
          )}

          <form
            className="hs-chat-input"
            onSubmit={(event) => {
              event.preventDefault();
              sendMessage();
            }}
          >
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask about tasks, planning or sharing the load..."
              disabled={loading || loadingHistory}
            />

            <button
              type="submit"
              disabled={loading || loadingHistory || !input.trim()}
              aria-label="Send message"
            >
              {loading ? '...' : '↑'}
            </button>
          </form>

          <p className="hs-chat-footnote">
            AI suggestions are a starting point. Your family decides what changes.
          </p>
        </section>

        <aside className="hs-context-column">
          <section className="hs-context-card">
            <h2>Your home in context</h2>
            <strong className="hs-family-name">Your household</strong>
            <p className="hs-family-members">
              Household information is provided during your conversation.
            </p>
            <button
              type="button"
              onClick={newConversation}
              disabled={loading}
            >
              + New conversation
            </button>
          </section>

          <section className="hs-question-card">
            <h2>Start with a question</h2>

            {suggestions.map((question, index) => (
              <button
                type="button"
                key={question}
                className={`hs-question hs-question-${index + 1}`}
                onClick={() => sendMessage(question)}
                disabled={loading || loadingHistory}
              >
                {question}
              </button>
            ))}

            <p>
              Ask HomeSync to analyze tasks, workload or household responsibilities.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
