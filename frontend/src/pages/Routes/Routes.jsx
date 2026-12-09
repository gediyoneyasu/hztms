import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { API_URL, FALLBACK_IMAGE, resolveImageUrl } from '../../utils/constants.js';
import './Routes.css';

export default function RoutesPage() {
  const { t, lang } = useLanguage();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';
  const [query, setQuery] = useState(initialQ);
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_URL}/routes`)
      .then((res) => res.json())
      .then((data) => setRoutes(Array.isArray(data) ? data : []))
      .catch((err) => console.error('Failed to load routes:', err))
      .finally(() => setLoading(false));
  }, []);

  const filtered = routes.filter((r) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [r.from, r.from_am, r.to, r.to_am, r.description_en, r.description_am]
      .filter(Boolean)
      .some((v) => v.toLowerCase().includes(q));
  });

  return (
    <>
      <div className="banner">
        <div className="wrap">
          <h1>{t('routeTitle')}</h1>
          <p>{t('routeSub')}</p>
        </div>
      </div>

      <section className="s wrap">
        <div style={{ marginBottom: 24, display: 'flex', justifyContent: 'flex-end' }}>
          <input
            className="field"
            style={{ maxWidth: 320, width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border)' }}
            placeholder={lang === 'am' ? 'መንገድ ወይም ከተማ ይፈልጉ...' : 'Search city or route...'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {loading ? (
          <p className="muted">{lang === 'am' ? 'በመጫን ላይ...' : 'Loading...'}</p>
        ) : filtered.length === 0 ? (
          <p className="muted">{t('noRoutes')}</p>
        ) : (
          <div className="grid">
            {filtered.map((r) => {
              const desc = lang === 'am' ? (r.description_am || r.description_en) : r.description_en;
              return (
                <div key={r._id} className="card lift route-card">
                  <img
                    className="route-photo"
                    src={resolveImageUrl(r.image) || FALLBACK_IMAGE}
                    alt={r.to}
                    onError={(e) => { e.currentTarget.src = FALLBACK_IMAGE; }}
                  />
                  <div className="eyebrow">{t('routeLabel')}</div>
                  <h3>
                    {lang === 'am' && r.from_am ? r.from_am : r.from || 'Hossana'} →{' '}
                    {lang === 'am' && r.to_am ? r.to_am : r.to}
                  </h3>
                  {desc && <p className="muted" style={{ fontSize: 13.5, margin: '6px 0' }}>{desc}</p>}
                  <div className="meta">
                    <span>🕒 {r.duration}</span>
                    {r.distance && <span>📍 {r.distance}</span>}
                    <span>🚌 {lang === 'am' && r.frequency_am ? r.frequency_am : r.frequency}</span>
                  </div>
                  <div className="route-foot">
                    <span className="price">{r.price} ETB</span>
                    <Link
                      to={user?.token
                        ? `/booking?from=${encodeURIComponent(r.from || 'Hossana')}&to=${encodeURIComponent(r.to)}`
                        : `/auth?redirect=${encodeURIComponent(`/booking?from=${r.from || 'Hossana'}&to=${r.to}`)}`}
                      className="btn btn-primary"
                    >
                      {user?.token ? t('bookBtn') : `🔒 ${lang === 'am' ? 'ለማስያዝ ይግቡ' : 'Sign In to Book'}`}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
