export default function ChatBubble({ from, text }) {
  const parts = String(text || '').split('\n');
  return (
    <div className={`bub ${from === 'me' ? 'me' : ''}`}>
      {parts.map((line, i) => {
        const segments = line.split(/(\*\*[^*]+\*\*)/g);
        return (
          <div key={i} className="bub-line">
            {segments.map((seg, j) =>
              seg.startsWith('**') && seg.endsWith('**') ? (
                <strong key={j}>{seg.slice(2, -2)}</strong>
              ) : (
                <span key={j}>{seg}</span>
              )
            )}
          </div>
        );
      })}
    </div>
  );
}
