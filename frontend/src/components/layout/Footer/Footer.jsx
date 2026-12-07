import { Link } from 'react-router-dom';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import { LOGO_URL } from '../../../utils/constants.js';
import './Footer.css';

export default function Footer() {
  const { t, lang } = useLanguage();

  return (
    <footer className="site-footer">
      <div className="wrap fg">
        <div>
          <div className="footer-brand">
            <img src={LOGO_URL} alt="HZTMS Logo" className="footer-logo-img" />
            <div className="display">HZTMS</div>
          </div>
          <p className="ftr-note">
            {lang === 'am'
              ? 'የሀዲያ ዞን ሆሳና አውቶቡስ ቦታ ማስያዣ ሲስተም — መቀመጫዎን በቀላሉ እና በአስተማማኝ ሁኔታ ያስይዙ።'
              : 'Hadiyaa Zone Hossana Bus Reservation System — the official way to reserve your seat.'}
          </p>
        </div>

        <div>
          <h4>{lang === 'am' ? 'ያስሱ' : 'Explore'}</h4>
          <ul>
            <li><Link to="/routes">{t('routes')}</Link></li>
            <li><Link to="/schedules">{t('schedules')}</Link></li>
            <li><Link to="/services">{t('services')}</Link></li>
            <li><Link to="/walk-in">{t('walkIn')}</Link></li>
          </ul>
        </div>

        <div>
          <h4>{lang === 'am' ? 'መረጃ' : 'Information'}</h4>
          <ul>
            <li><Link to="/announcements">{t('announcements')}</Link></li>
            <li><Link to="/notifications">{t('notifications')}</Link></li>
            <li><Link to="/about">{t('about')}</Link></li>
            <li><Link to="/contact">{t('contact')}</Link></li>
          </ul>
        </div>

        <div>
          <h4>{t('contact')}</h4>
          <ul>
            <li>📍 {lang === 'am' ? 'ሆሳና አውቶቡስ ጣቢያ' : 'Hossana Bus Station'}</li>
            <li>📞 +251 46 000 0000</li>
            <li>✉️ info@hztms.et</li>
          </ul>
        </div>
      </div>

      <div className="copy">
        © {new Date().getFullYear()}{' '}
        {lang === 'am' ? 'የሀዲያ ዞን ትራንስፖርት ባለስልጣን' : 'Hadiyaa Zone Transport Authority'}
      </div>
    </footer>
  );
}
