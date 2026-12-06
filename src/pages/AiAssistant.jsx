import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { sendAiMessage } from '../lib/ai';
import { getCurrentUser, logout } from '../lib/auth';

function AiAssistant() {
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Hi, I am your NIRBHAYARAKSHA safety assistant. Ask me about safety tips, planning, or what to do in uncomfortable situations. For immediate danger in India, call 112.',
    },
  ]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    let active = true;

    getCurrentUser()
      .then((user) => {
        if (!active) return;

        if (!user) {
          navigate('/login');
          return;
        }

        setCheckingAuth(false);
      })
      .catch((err) => {
        if (!active) return;

        if (err?.status === 401) {
          logout();
          navigate('/login');
          return;
        }

        setError(
          err.message || 'Could not verify your session. Please try again later.'
        );
        setCheckingAuth(false);
      });

    return () => {
      active = false;
    };
  }, [navigate]);

  async function handleSend(e) {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    setError('');
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text }]);
    setLoading(true);

    try {
      const history = messages.slice(-10).map((m) => ({ role: m.role, text: m.text }));
      const result = await sendAiMessage(text, history);
      const reply = result?.reply || 'Sorry, I could not generate a reply.';
      setMessages((prev) => [...prev, { role: 'assistant', text: reply }]);
    } catch (err) {
      if (err?.status === 401) {
        logout();
        navigate('/login');
        return;
      }

      setError(err.message || 'Unable to reach the AI assistant.');
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: 'I could not answer right now. Please try again. If you are in danger, contact local emergency services (112 in India).',
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  if (checkingAuth) {
    return (
      <div className="sos-page">
        <nav className="sos-navbar">
          <h2>NIRBHAYARAKSHA</h2>
          <button onClick={() => navigate('/dashboard')}>← Dashboard</button>
        </nav>

        <main className="sos-container">
          <div className="sos-heading">
            <span className="sos-tag">SAFETY ASSISTANT</span>
            <h1>AI Safety Assistant</h1>
            <p className="sos-description">Checking your session…</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="sos-page">
      <nav className="sos-navbar">
        <h2>NIRBHAYARAKSHA</h2>
        <button onClick={() => navigate('/dashboard')}>← Dashboard</button>
      </nav>

      <main className="sos-container">
        <div className="sos-heading">
          <span className="sos-tag">SAFETY ASSISTANT</span>
          <h1>AI Safety Assistant</h1>
          <p className="sos-description">
            Ask for general safety guidance. This is not a replacement for emergency services.
          </p>
          <p style={{ marginTop: 8 }}>
            <button type="button" className="sos-cancel-button" onClick={() => navigate('/emergency-sos')}>
              Go to Emergency SOS
            </button>
          </p>
        </div>

        <section className="sos-info" style={{ maxWidth: 720, margin: '0 auto' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
            {messages.map((m, i) => (
              <div
                key={i}
                style={{
                  alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                  background: m.role === 'user' ? '#f3e8ff' : '#fff',
                  border: '1px solid #e5e7eb',
                  borderRadius: 12,
                  padding: '10px 14px',
                  maxWidth: '85%',
                  whiteSpace: 'pre-wrap',
                }}
              >
                <strong style={{ display: 'block', fontSize: 12, color: '#6b7280' }}>
                  {m.role === 'user' ? 'You' : 'Assistant'}
                </strong>
                {m.text}
              </div>
            ))}
          </div>

          {error && <p className="timer-note">{error}</p>}

          <form onSubmit={handleSend} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={1000}
              placeholder="Type your safety question…"
              style={{ flex: '1 1 240px', padding: 10, borderRadius: 8, border: '1px solid #d1d5db' }}
              disabled={loading}
            />
            <button type="submit" className="timer-start" disabled={loading || !input.trim()}>
              {loading ? 'Sending…' : 'Send'}
            </button>
          </form>

          <p className="sos-note" style={{ marginTop: 12 }}>
            If the backend has no Gemini API key configured, the assistant may return a service-unavailable message.
          </p>
        </section>
      </main>
    </div>
  );
}

export default AiAssistant;
