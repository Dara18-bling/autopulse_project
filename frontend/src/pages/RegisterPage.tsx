import React, { useState } from 'react';
import { CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { extractApiError } from '../api/client';
import { AuthLayout } from '../components/auth/AuthLayout';
import { getRoleHomePath } from '../components/ProtectedRoute';
import { useAuth } from '../context/AuthContext';

const PASSWORD_RULES = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,100}$/;

export const RegisterPage: React.FC = () => {
  const { user, loading, register } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successPath, setSuccessPath] = useState('');

  if (!loading && user && !successPath && !submitting) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  if (loading) {
    return (
      <AuthLayout
        variant="login"
        eyebrow="Secure account access"
        title="Create your account"
        description="Checking your AutoPulse session..."
        footer={null}
      >
        <p className="auth-session-loading" role="status">
          Restoring your session
        </p>
      </AuthLayout>
    );
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    setError('');
    if (password !== confirmPassword) {
      setError('The passwords do not match. Check both fields and try again.');
      return;
    }
    if (!PASSWORD_RULES.test(password)) {
      setError(
        'Use 8–100 characters with at least one uppercase letter, one lowercase letter, and one number.',
      );
      return;
    }

    setSubmitting(true);
    const normalizedEmail = email.trim().toLowerCase();
    setEmail(normalizedEmail);

    try {
      const account = await register({
        fullName: fullName.trim(),
        email: normalizedEmail,
        phoneNumber: phoneNumber.trim(),
        password,
      });
      setSuccessPath(getRoleHomePath(account.role));
    } catch (submitError) {
      setError(extractApiError(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  if (successPath) {
    return (
      <AuthLayout
        variant="login"
        eyebrow="Registration complete"
        title="You’re all set"
        description="Your AutoPulse customer account has been created. You are signed in and ready to continue."
        footer={
          <>
            Need another account? <Link to="/login">Return to sign in</Link>
          </>
        }
      >
        <div className="auth-success" role="status">
          <h3>
            <CheckCircle2 size={20} aria-hidden="true" /> Account created
          </h3>
          <p>Your customer account is active. Continue to your dashboard.</p>
          <button
            className="auth-success__button"
            type="button"
            onClick={() => navigate(successPath, { replace: true })}
          >
            Continue to AutoPulse
          </button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      variant="login"
      eyebrow="Customer registration"
      title="Create an Account"
      description="Set up your customer account to manage vehicles and service appointments."
      footer={
        <>
          Already have an account? <Link to="/login">Sign In</Link>
        </>
      }
    >
      <form className="auth-form auth-form--registration" onSubmit={handleSubmit}>
        {error && (
          <p className="auth-form__alert" role="alert" aria-live="assertive">
            {error}
          </p>
        )}

        <div className="auth-form__field">
          <label className="auth-form__label" htmlFor="register-full-name">
            Full Name
          </label>
          <input
            className="auth-form__input"
            id="register-full-name"
            name="name"
            type="text"
            autoComplete="name"
            maxLength={100}
            required
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            placeholder="Your full name"
          />
        </div>

        <div className="auth-form__field">
          <label className="auth-form__label" htmlFor="register-email">
            Email Address
          </label>
          <input
            className="auth-form__input"
            id="register-email"
            name="email"
            type="email"
            autoComplete="email"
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
          <label className="auth-form__label" htmlFor="register-phone">
            Phone Number
          </label>
          <input
            className="auth-form__input"
            id="register-phone"
            name="tel"
            type="tel"
            autoComplete="tel"
            maxLength={20}
            required
            value={phoneNumber}
            onChange={(event) => setPhoneNumber(event.target.value)}
            placeholder="Your contact number"
          />
        </div>

        <div className="auth-form__field">
          <label className="auth-form__label" htmlFor="register-password">
            Password
          </label>
          <div className="auth-form__input-wrap">
            <input
              className="auth-form__input"
              id="register-password"
              name="new-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={8}
              maxLength={100}
              required
              aria-describedby="register-password-help"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Create a password"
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
          <p className="auth-form__help" id="register-password-help">
            Use 8–100 characters, including uppercase and lowercase letters and a number.
          </p>
        </div>

        <div className="auth-form__field">
          <label className="auth-form__label" htmlFor="register-confirm-password">
            Confirm Password
          </label>
          <div className="auth-form__input-wrap">
            <input
              className="auth-form__input"
              id="register-confirm-password"
              name="new-password-confirmation"
              type={showConfirmation ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Enter your password again"
            />
            <button
              className="auth-form__toggle"
              type="button"
              aria-label={showConfirmation ? 'Hide confirmation' : 'Show confirmation'}
              aria-pressed={showConfirmation}
              onClick={() => setShowConfirmation((visible) => !visible)}
            >
              {showConfirmation ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
        </div>

        <button
          className="auth-form__submit"
          type="submit"
          disabled={submitting}
        >
          {submitting ? 'Creating account...' : 'Create Customer Account'}
        </button>
      </form>
    </AuthLayout>
  );
};
