import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { API_URL, getDashboardPathByRole } from '../../utils/constants.js';
import { isValidLettersName, isValidPhone } from '../../utils/validators.js';
import './Auth.css';

export default function Auth() {
  const [isLogin, setIsLogin] = useState(true);
  const [formData, setFormData] = useState({ name: '', email: '', phone: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const { lang } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get('redirect');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!isLogin) {
      if (!isValidLettersName(formData.name)) {
        setError(lang === 'am' ? 'ሙሉ ስም ፊደላትን ብቻ መያዝ አለበት።' : 'Full Name must contain letters only (no numbers).');
        return;
      }
      if (formData.phone && !isValidPhone(formData.phone)) {
        setError(lang === 'am' ? 'ትክክለኛ የቁጥር ስልክ ቁጥር ያስገቡ።' : 'Please enter a valid numeric phone number.');
        return;
      }
      if (formData.password.length < 6) {
        setError(lang === 'am' ? 'የይለፍ ቃል ቢያንስ 6 ፊደላት/ቁጥሮች መሆን አለበት።' : 'Password must be at least 6 characters.');
        return;
      }
    }

    const endpoint = isLogin ? '/auth/login' : '/auth/register';
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Something went wrong');
      login(data);

      const roleDest = getDashboardPathByRole(data.role);
      if (redirectParam && data.role === 'Passenger') {
        navigate(redirectParam, { replace: true });
      } else {
        navigate(roleDest, { replace: true });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="wrap s auth-wrap">
      <div className="card auth-card">
        <h2>
          {isLogin
            ? (lang === 'am' ? 'እንኳን በደህና ተመለሱ' : 'Sign In to HZTMS')
            : (lang === 'am' ? 'የተሳፋሪ መለያ ይፍጠሩ' : 'Create Passenger Account')}
        </h2>
        <p className="muted" style={{ fontSize: 13, marginTop: 4 }}>
          {isLogin
            ? (lang === 'am'
              ? 'በተመዘገበ ኢሜይል ወይም የተጠቃሚ ስም እና የይለፍ ቃል ይግቡ።'
              : 'Sign in with your registered email or username and password.')
            : (lang === 'am'
              ? 'የተሳፋሪ ምዝገባ ብቻ — ቲኬት ለማስያዝ እና አገልግሎቶችን ለመጠቀም ይመዝገቡ።'
              : 'Passenger registration only — sign up to book tickets and use station services.')}
        </p>

        {error && <div className="auth-error">{error}</div>}

        <form onSubmit={handleSubmit} className="auth-form">
          {!isLogin && (
            <div>
              <label>{lang === 'am' ? 'ሙሉ ስም (ፊደላት ብቻ)' : 'Full Name (Letters only)'}</label>
              <input
                type="text"
                className="field"
                value={formData.name}
                required
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </div>
          )}
          <div>
            <label>
              {isLogin
                ? (lang === 'am' ? 'ኢሜይል ወይም የተጠቃሚ ስም' : 'Email or Username')
                : (lang === 'am' ? 'ኢሜይል' : 'Email Address')}
            </label>
            <input
              type={isLogin ? 'text' : 'email'}
              className="field"
              placeholder={isLogin ? 'Enter email or username' : 'name@example.com'}
              value={formData.email}
              required
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            />
          </div>
          {!isLogin && (
            <div>
              <label>{lang === 'am' ? 'ስልክ ቁጥር' : 'Phone Number'}</label>
              <input
                type="tel"
                className="field"
                placeholder="09xxxxxxxx"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              />
            </div>
          )}
          <div>
            <label>{lang === 'am' ? 'የይለፍ ቃል' : 'Password'}</label>
            <input
              type="password"
              className="field"
              value={formData.password}
              required
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            />
          </div>

          <button type="submit" className="btn btn-primary auth-btn" disabled={loading}>
            {loading ? '...' : isLogin ? (lang === 'am' ? 'ግባ' : 'Sign In') : (lang === 'am' ? 'ተመዝገብ' : 'Create Account')}
          </button>
        </form>

        <p className="auth-toggle">
          {isLogin
            ? (lang === 'am' ? 'መለያ የለዎትም? ' : "Don't have a passenger account? ")
            : (lang === 'am' ? 'መለያ አለዎት? ' : 'Already have an account? ')}
          <button type="button" onClick={() => { setIsLogin(!isLogin); setError(''); }}>
            {isLogin ? (lang === 'am' ? 'ይመዝገቡ' : 'Sign Up') : (lang === 'am' ? 'ይግቡ' : 'Sign In')}
          </button>
        </p>
      </div>
    </div>
  );
}
