import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { API_URL } from '../../utils/constants.js';
import ChatBubble from './ChatBubble.jsx';
import './ChatWidget.css';

const QUICK_PROMPTS = {
  en: [
    'Routes & prices',
    'Today schedules',
    'Booking workflow',
    'Our services',
    'About company',
  ],
  am: [
    'መስመሮች እና ዋጋ',
    'የዛሬ መርሃ ግብር',
    'እንዴት ቦታ ማስያዝ',
    'አገልግሎቶች',
    'ስለ ድርጅቱ',
  ],
};

export default function ChatWidget() {
  const { lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState([
    {
      from: 'bot',
      text:
        'Hi! Ask me about routes, fares, trip distances, schedules, booking steps, services or company info.\nሰላም! ስለ መስመሮች፣ ታሪፍ፣ ርቀት፣ የጉዞ ሰዓት እና አገልግሎቶች ይጠይቁኝ።',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const msgsRef = useRef(null);

  useEffect(() => {
    if (msgsRef.current) {
      msgsRef.current.scrollTop = msgsRef.current.scrollHeight;
    }
  }, [msgs, open, loading]);

  const sendMessage = async (textToSend) => {
    const text = textToSend.trim();
    if (!text || loading) return;

    setMsgs((prev) => [...prev, { from: 'me', text }]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, lang }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Chat failed');
      setMsgs((prev) => [...prev, { from: 'bot', text: data.reply }]);
    } catch {
      const fallback =
        lang === 'am'
          ? 'ይቅርታ፣ አሁን ከመረጃ ቋቱ ጋር መገናኘት አልተቻለም። እባክዎ +251 46 000 0000 ይደውሉ።'
          : 'Sorry, could not reach the assistant right now. For immediate help, call +251 46 000 0000.';
      setMsgs((prev) => [...prev, { from: 'bot', text: fallback }]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <>
      <button
        type="button"
        className="fab"
        aria-label="Open travel assistant"
        onClick={() => setOpen((v) => !v)}
      >
        💬
      </button>

      {open && (
        <div className="chat">
          <div className="ch">
            <div>
              <b>{lang === 'am' ? 'የHZTMS ጉዞ ረዳት (AI)' : 'HZTMS Smart Assistant'}</b>
              <div className="ch-sub">English · አማርኛ · Live DB</div>
            </div>
            <button type="button" className="ibtn" onClick={() => setOpen(false)}>
              ✕
            </button>
          </div>

          <div className="msgs" ref={msgsRef}>
            {msgs.map((m, i) => (
              <ChatBubble key={i} from={m.from} text={m.text} />
            ))}
            {loading && (
              <div className="bub typing">
                {lang === 'am' ? 'መረጃ በመፈለግ ላይ…' : 'Searching live data…'}
              </div>
            )}
          </div>

          <div className="chat-chips">
            {QUICK_PROMPTS[lang === 'am' ? 'am' : 'en'].map((p) => (
              <button
                key={p}
                type="button"
                className="chat-chip"
                onClick={() => sendMessage(p)}
              >
                {p}
              </button>
            ))}
          </div>

          <form className="chat-form" onSubmit={handleSubmit}>
            <input
              className="field"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={lang === 'am' ? 'ጥያቄዎን ይጻፉ…' : 'Ask in English or አማርኛ…'}
            />
            <button className="btn btn-dark" type="submit" disabled={loading}>
              ➤
            </button>
          </form>
        </div>
      )}
    </>
  );
}
