import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import { useAuth } from '../../../context/AuthContext.jsx';
import { API_URL, FALLBACK_IMAGE, resolveImageUrl } from '../../../utils/constants.js';
import './Hero.css';

const FALLBACK_SLIDES = [
  {
    url: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=1200&q=80',
    caption_en: 'Hossana Central Bus Station',
    caption_am: 'ሆሳና ዋና አውቶቡስ ጣቢያ',
  },
  {
    url: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?auto=format&fit=crop&w=1200&q=80',
    caption_en: 'Safe Intercity Travel',
    caption_am: 'አስተማማኝ የከተማ ለከተማ ጉዞ',
  },
  {
    url: 'https://images.unsplash.com/photo-1464219789935-c2d9d9aba644?auto=format&fit=crop&w=1200&q=80',
    caption_en: 'Punctual Departures',
    caption_am: 'ወቅታዊ የጉዞ መነሻዎች',
  },
];

export default function Hero() {
  const navigate = useNavigate();
  const { t, lang } = useLanguage();
  const { user } = useAuth();

  const [allSchedules, setAllSchedules] = useState([]);
  const [siteContent, setSiteContent] = useState(null);
  const [stats, setStats] = useState({
    tripsCompleted: 0,
    happyPassengers: 0,
    yearsOfService: 15,
    activeRoutes: 0,
  });

  const [trip, setTrip] = useState({
    from: '',
    to: '',
    date: new Date().toISOString().slice(0, 10),
  });

  const [currentSlide, setCurrentSlide] = useState(0);

  useEffect(() => {
    fetch(`${API_URL}/site-content`)
      .then((res) => res.json())
      .then((data) => {
        if (data?.content) setSiteContent(data.content);
        if (data?.stats) setStats(data.stats);
      })
      .catch(() => {});

    fetch(`${API_URL}/schedules`)
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data) ? data : [];
        setAllSchedules(list);
        if (list.length > 0) {
          setTrip((prev) => ({
            ...prev,
            from: list[0].from || 'Hossana',
            to: list[0].to,
          }));
        }
      })
      .catch((err) => console.error('Failed to load schedules:', err));
  }, []);

  const slides = useMemo(() => {
    const custom = siteContent?.heroSlides;
    return Array.isArray(custom) && custom.length > 0 ? custom : FALLBACK_SLIDES;
  }, [siteContent]);

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % slides.length);
    }, 3500);
    return () => clearInterval(timer);
  }, [slides.length]);

  useEffect(() => {
    if (currentSlide >= slides.length) setCurrentSlide(0);
  }, [slides.length, currentSlide]);

  const availableStations = useMemo(
    () => [...new Set(allSchedules.map((s) => s.from || 'Hossana'))],
    [allSchedules]
  );

  const availableDestinations = useMemo(
    () => [
      ...new Set(
        allSchedules
          .filter((s) => (s.from || 'Hossana') === trip.from)
          .map((s) => s.to)
      ),
    ],
    [allSchedules, trip.from]
  );

  useEffect(() => {
    if (availableDestinations.length > 0 && !availableDestinations.includes(trip.to)) {
      setTrip((prev) => ({ ...prev, to: availableDestinations[0] }));
    }
  }, [trip.from, availableDestinations, trip.to]);

  const handleSearch = (e) => {
    e.preventDefault();
    if (!user?.token) {
      navigate(trip.to ? `/routes?q=${encodeURIComponent(trip.to)}` : '/routes');
      return;
    }
    if (!trip.from || !trip.to) {
      navigate('/booking');
      return;
    }
    navigate(
      `/booking?from=${encodeURIComponent(trip.from)}&to=${encodeURIComponent(trip.to)}&date=${encodeURIComponent(trip.date)}`
    );
  };

  const scrollToHow = () => {
    document.querySelector('.how')?.scrollIntoView({ behavior: 'smooth' });
  };

  const nextSlide = () => setCurrentSlide((prev) => (prev + 1) % slides.length);
  const prevSlide = () => setCurrentSlide((prev) => (prev - 1 + slides.length) % slides.length);

  const badge =
    lang === 'am'
      ? siteContent?.heroBadge_am || t('heroBadge')
      : siteContent?.heroBadge_en || t('heroBadge');
  const title1 =
    lang === 'am'
      ? siteContent?.heroTitle1_am || t('heroTitle1')
      : siteContent?.heroTitle1_en || t('heroTitle1');
  const title2 =
    lang === 'am'
      ? siteContent?.heroTitle2_am || t('heroTitle2')
      : siteContent?.heroTitle2_en || t('heroTitle2');
  const titleHighlight =
    lang === 'am'
      ? siteContent?.heroTitleHighlight_am || t('heroTitleHighlight')
      : siteContent?.heroTitleHighlight_en || t('heroTitleHighlight');
  const subtext =
    lang === 'am'
      ? siteContent?.heroSub_am || t('heroSub')
      : siteContent?.heroSub_en || t('heroSub');

  return (
    <section className="hero-section">
      <div className="hero-container">
        <div className="hero-left">
          <div className="hero-badge">
            <span className="dot"></span> {badge}
          </div>
          <h1 className="hero-title">
            {title1}
            <br />
            {title2} <span className="highlight">{titleHighlight}</span>
          </h1>
          <p className="hero-subtext">{subtext}</p>
          <div className="hero-buttons">
            <button type="button" className="btn-primary-pill" onClick={() => navigate('/schedules')}>
              {t('btnExplore')} <span>→</span>
            </button>
            <button type="button" className="btn-outline-pill" onClick={scrollToHow}>
              <div className="play-icon">▶</div> {t('btnHow')}
            </button>
          </div>
          <div className="hero-stats">
            <div className="stat-item">
              <span className="stat-icon">🚌</span>
              <div>
                <b>{stats.tripsCompleted}</b>
                <small>{t('statTrips')}</small>
              </div>
            </div>
            <div className="stat-item">
              <span className="stat-icon">👥</span>
              <div>
                <b>{stats.happyPassengers}</b>
                <small>{t('statPassengers')}</small>
              </div>
            </div>
            <div className="stat-item">
              <span className="stat-icon">🗺️</span>
              <div>
                <b>{stats.activeRoutes || stats.yearsOfService}</b>
                <small>{stats.activeRoutes ? t('statRoutes') : t('statYears')}</small>
              </div>
            </div>
          </div>
        </div>

        <div className="hero-right">
          <div className="slider-container">
            {slides.map((slide, index) => {
              const caption = lang === 'am' ? (slide.caption_am || slide.caption_en) : slide.caption_en;
              const imgSrc = resolveImageUrl(slide.url) || FALLBACK_IMAGE;
              return (
                <div
                  key={`${slide.url}-${index}`}
                  className={`hero-slide ${index === currentSlide ? 'active' : ''}`}
                >
                  <img
                    src={imgSrc}
                    alt={caption || `Slide ${index + 1}`}
                    className="hero-img active"
                    onError={(e) => { e.currentTarget.src = FALLBACK_IMAGE; }}
                  />
                  {caption && <div className="slider-caption">{caption}</div>}
                </div>
              );
            })}

            <button type="button" className="slider-arrow left" onClick={prevSlide} aria-label="Previous slide">
              ‹
            </button>
            <button type="button" className="slider-arrow right" onClick={nextSlide} aria-label="Next slide">
              ›
            </button>

            <div className="slider-dots">
              {slides.map((_, index) => (
                <span
                  key={index}
                  className={`dot ${index === currentSlide ? 'active' : ''}`}
                  onClick={() => setCurrentSlide(index)}
                ></span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="finder-wrapper">
        <form className="finder" onSubmit={handleSearch}>
          <div>
            <label>{t('from')}</label>
            <select
              className="field"
              value={trip.from}
              onChange={(e) => setTrip({ ...trip, from: e.target.value })}
            >
              {availableStations.length > 0 ? (
                availableStations.map((station) => (
                  <option key={station} value={station}>
                    {station}
                  </option>
                ))
              ) : (
                <option value="Hossana">Hossana</option>
              )}
            </select>
          </div>

          <div>
            <label>{t('to')}</label>
            <select
              className="field"
              value={trip.to}
              onChange={(e) => setTrip({ ...trip, to: e.target.value })}
            >
              {availableDestinations.length > 0 ? (
                availableDestinations.map((dest) => (
                  <option key={dest} value={dest}>
                    {dest}
                  </option>
                ))
              ) : (
                <option value="">{t('noRoutes')}</option>
              )}
            </select>
          </div>

          <div>
            <label>{t('date')}</label>
            <input
              className="field"
              type="date"
              value={trip.date}
              onChange={(e) => setTrip({ ...trip, date: e.target.value })}
            />
          </div>

          <button className="btn-primary-pill finder-btn" type="submit">
            {t('finderSearchBtn')}
          </button>
        </form>
      </div>
    </section>
  );
}
