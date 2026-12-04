import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext.jsx';
import './Services.css';

export default function Services() {
  const { t, lang } = useLanguage();

  const services = [
    {
      icon: '🎫',
      title: t('svcSeatTitle'),
      body: t('svcSeatBody'),
      to: '/booking',
    },
    {
      icon: '🚶',
      title: t('svcWalkTitle'),
      body: t('svcWalkBody'),
      to: '/walk-in',
    },
    {
      icon: '🔍',
      title: t('svcLostTitle'),
      body: t('svcLostBody'),
      to: '/lost-found',
      extraLinks: [
        { label: t('lfTabLost'), to: '/lost-found?tab=lost' },
        { label: t('lfTabFound'), to: '/lost-found?tab=found' },
        { label: t('lfTabView'), to: '/lost-found?tab=view' },
      ],
    },
    {
      icon: '📝',
      title: t('svcCompTitle'),
      body: t('svcCompBody'),
      to: '/complaints',
    },
  ];

  return (
    <>
      <div className="banner">
        <div className="wrap">
          <h1>{t('svcTitle')}</h1>
          <p>{t('svcSub')}</p>
        </div>
      </div>

      <section className="s wrap">
        <div className="grid">
          {services.map((s) => (
            <article key={s.to} className="card lift svc-card">
              <div className="svc-icon">{s.icon}</div>
              <h3>{s.title}</h3>
              <p className="muted" style={{ flex: 1, marginBottom: 16 }}>{s.body}</p>
              {s.extraLinks && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginBottom: 14 }}>
                  {s.extraLinks.map((lnk) => (
                    <Link
                      key={lnk.to}
                      to={lnk.to}
                      className="btn btn-outline"
                      style={{ padding: '6px 12px', fontSize: 12 }}
                    >
                      {lnk.label}
                    </Link>
                  ))}
                </div>
              )}
              <Link to={s.to} className="btn btn-primary">
                {t('svcOpenBtn')} →
              </Link>
            </article>
          ))}
        </div>

        <div className="card svc-walkin-callout" style={{ marginTop: 36, padding: 28, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 18 }}>
          <div>
            <div className="eyebrow">{lang === 'am' ? 'በጣቢያው አገልግሎት' : 'STATION COUNTER SERVICE'}</div>
            <h2 style={{ margin: '6px 0' }}>{t('walkTitle')}</h2>
            <p className="muted" style={{ maxWidth: 660 }}>{t('walkSub')}</p>
          </div>
          <Link to="/walk-in" className="btn btn-primary">
            🚶 {t('walkIn')} →
          </Link>
        </div>
      </section>
    </>
  );
}
