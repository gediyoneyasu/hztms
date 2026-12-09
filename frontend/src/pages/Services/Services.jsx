import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import './Services.css';

export default function Services() {
  const { t, lang } = useLanguage();
  const { user } = useAuth();
  const isLoggedIn = Boolean(user?.token);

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
        {!isLoggedIn && (
          <div className="card" style={{ padding: '16px 20px', marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, background: '#fffbeb', borderColor: '#fde68a' }}>
            <div style={{ fontSize: 14, color: '#92400e', fontWeight: 600 }}>
              🔒 {lang === 'am'
                ? 'አገልግሎቶችን በመመልከት ላይ ነዎት — ቲኬት ለማስያዝ ወይም ከአገልግሎቶች ጋር ለመገናኘት እባክዎ በቅድሚያ ይግቡ ወይም እንደ ተሳፋሪ ይመዝገቡ።'
                : 'You can browse our services below. Please sign in or create a passenger account to book tickets or interact with services.'}
            </div>
            <Link to="/auth?redirect=/services" className="btn btn-primary" style={{ padding: '8px 16px', fontSize: 13 }}>
              {lang === 'am' ? 'ይግቡ / ይመዝገቡ' : 'Sign In / Register'}
            </Link>
          </div>
        )}

        <div className="grid">
          {services.map((s) => (
            <article key={s.to} className="card lift svc-card">
              <div className="svc-icon">{s.icon}</div>
              <h3>{s.title}</h3>
              <p className="muted" style={{ flex: 1, marginBottom: 16 }}>{s.body}</p>
              {s.extraLinks && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginBottom: 14 }}>
                  {s.extraLinks.map((lnk) => {
                    const isReadOnlyView = lnk.to.includes('tab=view');
                    const dest = isLoggedIn || isReadOnlyView ? lnk.to : `/auth?redirect=${encodeURIComponent(lnk.to)}`;
                    return (
                      <Link
                        key={lnk.to}
                        to={dest}
                        className="btn btn-outline"
                        style={{ padding: '6px 12px', fontSize: 12 }}
                      >
                        {!isLoggedIn && !isReadOnlyView ? `🔒 ${lnk.label}` : lnk.label}
                      </Link>
                    );
                  })}
                </div>
              )}
              <Link
                to={isLoggedIn ? s.to : s.to === '/lost-found' ? '/lost-found?tab=view' : `/auth?redirect=${encodeURIComponent(s.to)}`}
                className="btn btn-primary"
              >
                {isLoggedIn || s.to === '/lost-found'
                  ? `${t('svcOpenBtn')} →`
                  : `🔒 ${lang === 'am' ? 'ለመጠቀም ይግቡ' : 'Sign In to Access'} →`}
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
          <Link to={isLoggedIn ? '/walk-in' : '/auth?redirect=/walk-in'} className="btn btn-primary">
            {isLoggedIn ? `🚶 ${t('walkIn')} →` : `🔒 ${lang === 'am' ? 'ለመጠቀም ይግቡ' : 'Sign In to Access'} →`}
          </Link>
        </div>
      </section>
    </>
  );
}
