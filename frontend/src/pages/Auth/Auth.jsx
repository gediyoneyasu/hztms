import { useState, useCallback, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { Mail, Lock, LogIn, UserPlus, KeyRound, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { API_URL, getDashboardPathByRole } from '../../utils/constants.js';
import { isValidLettersName, isValidPhone } from '../../utils/validators.js';
import PasswordInput from '../../components/ui/PasswordInput/PasswordInput.jsx';
import GoogleSignInButton from '../../components/auth/GoogleSignInButton.jsx';
import './Auth.css';

export default function Auth() {
  const [isLogin, setIsLogin] = useState(true);
  const [formData, setFormData] = useState({ name: '', email: '', phone: '', password: '' });
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const { lang } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get('redirect');

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const finishAuthSuccess = useCallback((data) => {
    login(data);
    const roleDest = getDashboardPathByRole(data.role);
    if (redirectParam && data.role === 'Passenger') {
      navigate(redirectParam, { replace: true });
    } else {
      navigate(roleDest, { replace: true });
    }
  }, [login, navigate, redirectParam]);

  const handleResendVerification = async () => {
    if (!pendingVerifyEmail || resendCooldown > 0) return;
    setError('');
    setInfoMsg('');
    try {
      const res = await fetch(`${API_URL}/auth/resend-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: pendingVerifyEmail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not resend verification.');
      setInfoMsg(data.message);
      setResendCooldown(60);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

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
      if (!res.ok) {
        if (data.requiresVerification) {
          setPendingVerifyEmail(data.email || formData.email);
        }
        throw new Error(data.message || 'Something went wrong');
      }
      if (data.requiresVerification) {
        setPendingVerifyEmail(data.email || formData.email);
        setInfoMsg(data.message);
        setResendCooldown(60);
        return;
      }
      finishAuthSuccess(data);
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
        {infoMsg && (
          <div style={{ padding: '12px 14px', borderRadius: 10, background: '#f0fdf4', border: '1px solid #86efac', color: '#166534', fontSize: 13, marginBottom: 14 }}>
            {infoMsg}
          </div>
        )}
        {pendingVerifyEmail && (
          <div style={{ marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', padding: '10px 12px', borderRadius: 10, background: '#eff6ff', border: '1px solid #bfdbfe', fontSize: 12.5 }}>
            <span>Unverified: <b>{pendingVerifyEmail}</b></span>
            <button
              type="button"
              className="btn btn-outline"
              style={{ padding: '5px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              disabled={resendCooldown > 0}
              onClick={handleResendVerification}
            >
              <RefreshCw size={13} />
              {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Verification'}
            </button>
          </div>
        )}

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
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Mail size={14} />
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
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Lock size={14} /> {lang === 'am' ? 'የይለፍ ቃል' : 'Password'}
            </label>
            <PasswordInput
              value={formData.password}
              required
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            />
            {isLogin && (
              <div style={{ textAlign: 'right', marginTop: 6 }}>
                <Link to="/forgot-password" style={{ fontSize: 12.5, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <KeyRound size={13} /> {lang === 'am' ? 'የይለፍ ቃል ረስተዋል?' : 'Forgot Password?'}
                </Link>
              </div>
            )}
          </div>

          <button type="submit" className="btn btn-primary auth-btn" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }} disabled={loading}>
            {isLogin ? <LogIn size={17} /> : <UserPlus size={17} />}
            {loading ? '...' : isLogin ? (lang === 'am' ? 'ግባ' : 'Sign In') : (lang === 'am' ? 'ተመዝገብ' : 'Create Account')}
          </button>
        </form>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '14px 0', fontSize: 12, color: 'var(--mfg)' }}>
          <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
          <span>{lang === 'am' ? 'ወይም' : 'OR'}</span>
          <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
        </div>

        <GoogleSignInButton
          onSuccess={finishAuthSuccess}
          onError={(msg) => setError(msg)}
          label={lang === 'am' ? 'በGoogle ይቀጥሉ' : 'Continue with Google'}
        />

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
