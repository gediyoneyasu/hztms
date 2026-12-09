import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import { useAuth } from '../../../context/AuthContext.jsx';
import { API_URL, FALLBACK_IMAGE, resolveImageUrl } from '../../../utils/constants.js';
import './PopularRoutes.css';

export default function PopularRoutes() {
  const { t, lang } = useLanguage();
  const { user } = useAuth();
  const [routes, setRoutes] = useState([]);

  useEffect(() => {
    fetch(`${API_URL}/routes`)
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data) ? data : [];
        const popular = list.filter((r) => r.isPopular !== false);
        setRoutes((popular.length > 0 ? popular : list).slice(0, 6));
      })
      .catch(() => setRoutes([]));
  }, []);

  return (
    <section className="popular-section">
      <div className="popular-wrap">
        <div className="popular-header">
          <div className="eyebrow">{t('popEyebrow')}</div>
          <h2>{t('popTitle')}</h2>
          <Link to="/routes" className="btn btn-outline view-all-btn">
            {t('popViewAll')} →
          </Link>
        </div>

        <div className="popular-grid">
          {routes.map((r) => {
            const fromText = lang === 'am' && r.from_am ? r.from_am : r.from || 'Hossana';
            const toText = lang === 'am' && r.to_am ? r.to_am : r.to;
            const freqText = lang === 'am' && r.frequency_am ? r.frequency_am : r.frequency;
            const descText = lang === 'am' ? (r.description_am || r.description_en) : r.description_en;

            return (
              <article key={r._id || r.to} className="card rc lift">
                <Link
                  to={user?.token
                    ? `/booking?from=${encodeURIComponent(r.from || 'Hossana')}&to=${encodeURIComponent(r.to)}`
                    : `/auth?redirect=${encodeURIComponent(`/booking?from=${r.from || 'Hossana'}&to=${r.to}`)}`}
                  className="im"
                >
                  <span className="tag">{freqText || t('popDaily')}</span>
                  <img
                    src={resolveImageUrl(r.image) || FALLBACK_IMAGE}
                    alt={toText}
                    onError={(e) => { e.currentTarget.src = FALLBACK_IMAGE; }}
                  />
                </Link>
                <div className="bd">
                  <h3>
                    {fromText} → {toText}
                  </h3>
                  {descText && (
                    <p className="muted" style={{ fontSize: '13px', marginBottom: '10px', lineHeight: 1.5 }}>
                      {descText}
                    </p>
                  )}
                  <div className="meta">
                    <span>🕒 {r.duration}</span>
                    {r.distance && <span>📍 {r.distance}</span>}
                    <span>🚌 {freqText}</span>
                  </div>
                  <div className="rc-foot">
                    <span className="price">ETB {r.price}</span>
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
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
