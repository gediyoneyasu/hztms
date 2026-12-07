import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { API_URL, FALLBACK_IMAGE, resolveImageUrl } from '../../utils/constants.js';
import './About.css';

export default function About() {
  const { t, lang } = useLanguage();
  const [content, setContent] = useState(null);
  const [stats, setStats] = useState(null);

  useEffect(() => {
    fetch(`${API_URL}/site-content`)
      .then((res) => res.json())
      .then((data) => {
        if (data?.content) setContent(data.content);
        if (data?.stats) setStats(data.stats);
      })
      .catch(() => {});
  }, []);

  const title = lang === 'am' ? (content?.aboutTitle_am || t('aboutTitle')) : (content?.aboutTitle_en || t('aboutTitle'));
  const sub = lang === 'am' ? (content?.aboutSub_am || t('aboutSub')) : (content?.aboutSub_en || t('aboutSub'));
  const body1 = lang === 'am' ? (content?.aboutBody1_am || t('aboutBody1')) : (content?.aboutBody1_en || t('aboutBody1'));
  const body2 = lang === 'am' ? (content?.aboutBody2_am || t('aboutBody2')) : (content?.aboutBody2_en || t('aboutBody2'));
  const mission = lang === 'am' ? content?.aboutMission_am : content?.aboutMission_en;
  const vision = lang === 'am' ? content?.aboutVision_am : content?.aboutVision_en;
  const address = lang === 'am' ? content?.terminalAddress_am : content?.terminalAddress_en;
  const hours = lang === 'am' ? content?.operatingHours_am : content?.operatingHours_en;
  const highlights = Array.isArray(content?.aboutHighlights) ? content.aboutHighlights : [];

  return (
    <>
      <div className="banner">
        <div className="wrap">
          <h1>{title}</h1>
          <p>{sub}</p>
        </div>
      </div>

      <section className="s wrap about-enhanced">
        {/* Story + Terminal Photo */}
        <div className="card about-hero-card">
          <div className="about-hero-text">
            <div className="eyebrow">{lang === 'am' ? 'ስለ ተቋማችን' : 'WHO WE ARE'}</div>
            <h2>{title}</h2>
            <p>{body1}</p>
            <p>{body2}</p>
            <div className="about-cta-row">
              <Link to="/routes" className="btn btn-primary">{t('routes')} →</Link>
              <Link to="/contact" className="btn btn-outline">{t('contact')}</Link>
            </div>
          </div>
          {content?.aboutImage && (
            <div className="about-hero-media">
              <img
                src={resolveImageUrl(content.aboutImage) || FALLBACK_IMAGE}
                alt={title}
                onError={(e) => { e.currentTarget.src = FALLBACK_IMAGE; }}
              />
            </div>
          )}
        </div>

        {/* Live DB Stats Strip */}
        {stats && (
          <div className="about-stats-strip">
            <div className="card about-stat">
              <b>{stats.tripsCompleted}</b>
              <span>{t('statTrips')}</span>
            </div>
            <div className="card about-stat">
              <b>{stats.happyPassengers}</b>
              <span>{t('statPassengers')}</span>
            </div>
            <div className="card about-stat">
              <b>{stats.activeRoutes}</b>
              <span>{t('statRoutes')}</span>
            </div>
            <div className="card about-stat">
              <b>{stats.yearsOfService}+</b>
              <span>{t('statYears')}</span>
            </div>
          </div>
        )}

        {/* Mission & Vision */}
        {(mission || vision) && (
          <div className="about-mv-grid">
            {mission && (
              <div className="card about-mv-card">
                <div className="about-icon">🎯</div>
                <h3>{lang === 'am' ? 'ተልዕኳችን' : 'Our Mission'}</h3>
                <p className="muted">{mission}</p>
              </div>
            )}
            {vision && (
              <div className="card about-mv-card">
                <div className="about-icon">🌟</div>
                <h3>{lang === 'am' ? 'ራዕያችን' : 'Our Vision'}</h3>
                <p className="muted">{vision}</p>
              </div>
            )}
          </div>
        )}

        {/* Admin-Managed Highlights */}
        {highlights.length > 0 && (
          <div className="about-grid">
            {highlights.map((h, idx) => (
              <div key={idx} className="card lift about-card">
                <div className="about-icon">{h.icon || '🚌'}</div>
                <h3>{lang === 'am' ? (h.title_am || h.title_en) : h.title_en}</h3>
                <p>{lang === 'am' ? (h.desc_am || h.desc_en) : h.desc_en}</p>
              </div>
            ))}
          </div>
        )}

        {/* Terminal Info */}
        <div className="about-benefits">
          <h2>{lang === 'am' ? 'የጣቢያው መረጃ እና የስራ ሰዓት' : 'Terminal Information & Hours'}</h2>
          <div className="benefits-list">
            <div className="benefit-item">
              <span>📍</span>
              <div>
                <b>{lang === 'am' ? 'አድራሻ' : 'Terminal Location'}</b>
                <p>{address || 'Hossana Central Bus Station, Hadiya Zone'}</p>
              </div>
            </div>
            <div className="benefit-item">
              <span>⏰</span>
              <div>
                <b>{lang === 'am' ? 'የስራ ሰዓት' : 'Operating Hours'}</b>
                <p>{hours || 'Daily 05:30 AM – 08:00 PM'}</p>
              </div>
            </div>
            <div className="benefit-item">
              <span>📞</span>
              <div>
                <b>{lang === 'am' ? 'የድጋፍ ስልክ' : 'Support Phone'}</b>
                <p>{content?.terminalPhone || '+251 46 000 0000'}</p>
              </div>
            </div>
            <div className="benefit-item">
              <span>✉️</span>
              <div>
                <b>{lang === 'am' ? 'ኢሜይል' : 'Official Email'}</b>
                <p>{content?.terminalEmail || 'info@hztms.et'}</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
