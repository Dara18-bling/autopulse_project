import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { extractApiError, SESSION_EXPIRED_STORAGE_KEY } from '../api/client';
import { AuthLayout } from '../components/auth/AuthLayout';
import { getRoleHomePath } from '../components/ProtectedRoute';
import { useAuth } from '../context/AuthContext';

export const LoginPage: React.FC = () => {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [sessionExpired, setSessionExpired] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const showSessionExpiredNotice = () => {
      if (sessionStorage.getItem(SESSION_EXPIRED_STORAGE_KEY) !== 'true') return;
      sessionStorage.removeItem(SESSION_EXPIRED_STORAGE_KEY);
      setSessionExpired(true);
    };
    showSessionExpiredNotice();
    window.addEventListener('autopulse:unauthorized', showSessionExpiredNotice);
    return () => window.removeEventListener('autopulse:unauthorized', showSessionExpiredNotice);
  }, []);

  if (!loading && user) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  if (loading) {
    return (
      <AuthLayout
        variant="login"
        eyebrow="Secure account access"
        title="Welcome Back"
        description="Checking your AutoPulse session..."
        footer={null}
      >
        <p className="auth-session-loading" role="status">
          <LoaderCircle size={18} aria-hidden="true" /> Restoring your session
        </p>
      </AuthLayout>
    );
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    setError('');
    setSubmitting(true);
    const normalizedEmail = email.trim().toLowerCase();
    setEmail(normalizedEmail);

    try {
      const account = await login(normalizedEmail, password);
      navigate(getRoleHomePath(account.role), { replace: true });
    } catch (submitError) {
      setError(extractApiError(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      variant="login"
      eyebrow="AutoPulse account"
      title="Welcome Back"
      description="Sign in to manage your vehicle services and appointments."
      footer={
        <>
          New to AutoPulse? <Link to="/register">Create an Account</Link>
        </>
      }
    >
      {sessionExpired && (
        <p className="auth-form__alert" role="status" aria-live="polite">
          Your session expired. Please sign in again.
        </p>
      )}
      <form className="auth-form" onSubmit={handleSubmit}>
        {error && (
          <p className="auth-form__alert" role="alert" aria-live="assertive">
            {error}
          </p>
        )}

        <div className="auth-form__field">
          <label className="auth-form__label" htmlFor="login-email">
            Email Address
          </label>
          <input
            className="auth-form__input"
            id="login-email"
            name="email"
            type="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={150}
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            onBlur={(event) =>
              setEmail(event.currentTarget.value.trim().toLowerCase())
            }
            placeholder="you@example.com"
          />
        </div>

        <div className="auth-form__field">
          <label className="auth-form__label" htmlFor="login-password">
            Password
          </label>
          <div className="auth-form__input-wrap">
            <input
              className="auth-form__input"
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
            />
            <button
              className="auth-form__toggle"
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((visible) => !visible)}
            >
              {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
        </div>

        <button
          className="auth-form__submit"
          type="submit"
          disabled={submitting}
        >
          {submitting ? (
            <>
              <LoaderCircle className="auth-spinner" size={18} aria-hidden="true" />
              Signing in...
            </>
          ) : (
            'Sign In'
          )}
        </button>
      </form>
    </AuthLayout>
  );
};
