
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import BrandMark from '../components/BrandMark';
import EmailNotConfirmedModal from '../components/EmailNotConfirmedModal';
import { Button } from '../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabaseClient';
import { fetchAdminRole } from '../services/adminService';
import './Login.css';

type LoginErrors = Partial<Record<'email' | 'password', string>>;
type ForgotErrors = Partial<Record<'email', string>>;

type LoginAttemptState = {
  failedAttempts: number;
  lockedUntil: number | null;
};

const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION = 5 * 60 * 1000;
const PASSWORD_RESET_COOLDOWN = 60 * 1000;

/** Supabase blocks sign-in until the signup link is confirmed. */
function isEmailNotConfirmedError(message: string): boolean {
  const m = message.toLowerCase();
  return m.includes('email not confirmed') || m.includes('email_not_confirmed');
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Identifies incorrect email/password errors. */
function isInvalidCredentialsError(message: string): boolean {
  const normalized = message.toLowerCase();

  return (
    normalized.includes('invalid login credentials') ||
    normalized.includes('invalid email or password')
  );
}

/** Creates a separate attempt counter for each email address. */
function getAttemptKey(email: string): string {
  return `thriftfinder_login_attempts:${email}`;
}

/** Reads saved login attempts from browser storage. */
function readLoginAttempts(email: string): LoginAttemptState {
  if (!email) {
    return { failedAttempts: 0, lockedUntil: null };
  }

  try {
    const saved = localStorage.getItem(getAttemptKey(email));

    if (!saved) {
      return { failedAttempts: 0, lockedUntil: null };
    }

    const parsed = JSON.parse(saved);

    if (
      typeof parsed.failedAttempts !== 'number' ||
      !Number.isFinite(parsed.failedAttempts) ||
      (parsed.lockedUntil !== null &&
        (typeof parsed.lockedUntil !== 'number' ||
          !Number.isFinite(parsed.lockedUntil)))
    ) {
      return { failedAttempts: 0, lockedUntil: null };
    }

    return {
      failedAttempts: parsed.failedAttempts,
      lockedUntil: parsed.lockedUntil,
    };
  } catch {
    return { failedAttempts: 0, lockedUntil: null };
  }
}

/** Saves login attempts to browser storage. */
function saveLoginAttempts(
  email: string,
  state: LoginAttemptState
): void {
  try {
    localStorage.setItem(getAttemptKey(email), JSON.stringify(state));
  } catch {
    // Login remains usable if browser storage is unavailable.
  }
}

/** Creates a separate password reset cooldown for each email. */
function getPasswordResetKey(email: string): string {
  return `thriftfinder_password_reset:${email.trim().toLowerCase()}`;
}

/** Reads the saved password reset cooldown. */
function readPasswordResetCooldown(email: string): number | null {
  if (!email.trim()) return null;

  try {
    const saved = localStorage.getItem(getPasswordResetKey(email));

    if (!saved) return null;

    const cooldownUntil = Number(saved);

    if (!Number.isFinite(cooldownUntil) || cooldownUntil <= Date.now()) {
      localStorage.removeItem(getPasswordResetKey(email));
      return null;
    }

    return cooldownUntil;
  } catch {
    return null;
  }
}

/** Saves the password reset cooldown. */
function savePasswordResetCooldown(
  email: string,
  cooldownUntil: number
): void {
  try {
    localStorage.setItem(
      getPasswordResetKey(email),
      String(cooldownUntil)
    );
  } catch {
    // Password recovery remains usable if browser storage is unavailable.
  }
}

const Login: React.FC = () => {
  const navigate = useNavigate();

  const {
    signIn,
    signOut,
    sendPasswordReset,
    resendConfirmation,
    displayName,
    user,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [errors, setErrors] = useState<LoginErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [signedInUserId, setSignedInUserId] = useState<string | null>(null);
  const [adminRedirect, setAdminRedirect] = useState(false);

  // Login attempt tracking.
  const normalizedEmail = email.trim().toLowerCase();

  const [attemptEmail, setAttemptEmail] = useState('');
  const [attemptState, setAttemptState] = useState<LoginAttemptState>({
    failedAttempts: 0,
    lockedUntil: null,
  });

  const [currentTime, setCurrentTime] = useState(Date.now());

  // Load the attempt counter whenever the email address changes.
  useEffect(() => {
    setAttemptEmail(normalizedEmail);
    setAttemptState(readLoginAttempts(normalizedEmail));
  }, [normalizedEmail]);

  // Update countdowns every second.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  // Calculate the remaining login cooldown.
  const lockoutRemainingSeconds =
    attemptEmail === normalizedEmail && attemptState.lockedUntil
      ? Math.max(
          0,
          Math.ceil((attemptState.lockedUntil - currentTime) / 1000)
        )
      : 0;

  const minutes = Math.floor(lockoutRemainingSeconds / 60);
  const seconds = lockoutRemainingSeconds % 60;
  const countdown = `${minutes}:${String(seconds).padStart(2, '0')}`;

  // Automatically reset login attempts when the cooldown expires.
  useEffect(() => {
    if (
      attemptEmail === normalizedEmail &&
      attemptState.lockedUntil !== null &&
      attemptState.lockedUntil <= currentTime
    ) {
      localStorage.removeItem(getAttemptKey(normalizedEmail));

      setAttemptState({
        failedAttempts: 0,
        lockedUntil: null,
      });
    }
  }, [
    currentTime,
    attemptEmail,
    normalizedEmail,
    attemptState.lockedUntil,
  ]);

  // Forgot password state.
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotErrors, setForgotErrors] = useState<ForgotErrors>({});
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  // Password reset cooldown state.
  const normalizedForgotEmail = forgotEmail.trim().toLowerCase();

  const [resetCooldownEmail, setResetCooldownEmail] = useState('');
  const [resetCooldownUntil, setResetCooldownUntil] = useState<number | null>(
    null
  );

  // Load the saved cooldown whenever the recovery email changes.
  useEffect(() => {
    setResetCooldownEmail(normalizedForgotEmail);
    setResetCooldownUntil(
      readPasswordResetCooldown(normalizedForgotEmail)
    );
  }, [normalizedForgotEmail]);

  // Calculate the remaining password reset cooldown.
  const resetCooldownRemainingSeconds =
    resetCooldownEmail === normalizedForgotEmail && resetCooldownUntil
      ? Math.max(
          0,
          Math.ceil((resetCooldownUntil - currentTime) / 1000)
        )
      : 0;

  const resetCooldownMinutes = Math.floor(
    resetCooldownRemainingSeconds / 60
  );

  const resetCooldownSeconds = resetCooldownRemainingSeconds % 60;

  const resetCountdown = `${resetCooldownMinutes}:${String(
    resetCooldownSeconds
  ).padStart(2, '0')}`;

  // Automatically clear expired password reset cooldowns.
  useEffect(() => {
    if (
      resetCooldownEmail === normalizedForgotEmail &&
      resetCooldownUntil !== null &&
      resetCooldownUntil <= currentTime
    ) {
      localStorage.removeItem(
        getPasswordResetKey(normalizedForgotEmail)
      );

      setResetCooldownUntil(null);
    }
  }, [
    currentTime,
    resetCooldownEmail,
    normalizedForgotEmail,
    resetCooldownUntil,
  ]);

  const [emailConfirmOpen, setEmailConfirmOpen] = useState(false);
  const [emailConfirmAddress, setEmailConfirmAddress] = useState('');
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [resendError, setResendError] = useState<string | null>(null);

  const errorSummaryId = useMemo(() => 'login-error-summary', []);

  const welcomeTitle =
    user && user.id === signedInUserId && displayName
      ? `Welcome back, ${displayName}!`
      : 'Welcome back!';

  // Redirect administrators to their dashboard.
  useEffect(() => {
    if (adminRedirect && user) {
      navigate('/admin-dashboard', { replace: true });
    }
  }, [adminRedirect, user, navigate]);

  const validate = (): LoginErrors => {
    const next: LoginErrors = {};
    const e = email.trim();

    if (!e) {
      next.email = 'Email is required.';
    } else if (!isValidEmail(e)) {
      next.email = 'Please enter a valid email address.';
    }

    if (!password) {
      next.password = 'Password is required.';
    }

    return next;
  };

  // Login submission with five-attempt lockout.
  const handleSubmit = async (
    e: React.SyntheticEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    if (submitting || lockoutRemainingSeconds > 0) return;

    const nextErrors = validate();
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) return;

    // Check saved cooldown before contacting Supabase.
    const savedAttempts = readLoginAttempts(normalizedEmail);

    if (
      savedAttempts.lockedUntil !== null &&
      savedAttempts.lockedUntil > Date.now()
    ) {
      setAttemptEmail(normalizedEmail);
      setAttemptState(savedAttempts);
      return;
    }

    setSubmitting(true);

    try {
      const { error } = await signIn(email, password);

      if (error) {
        setSubmitting(false);

        // Preserve the existing email confirmation modal.
        if (isEmailNotConfirmedError(error)) {
          setEmailConfirmAddress(email.trim());
          setResent(false);
          setResendError(null);
          setResending(false);
          setEmailConfirmOpen(true);
          return;
        }

        // Only incorrect credentials count as failed attempts.
        if (isInvalidCredentialsError(error)) {
          const currentAttempts = readLoginAttempts(normalizedEmail);
          const failedAttempts = currentAttempts.failedAttempts + 1;

          const lockedUntil =
            failedAttempts >= MAX_LOGIN_ATTEMPTS
              ? Date.now() + LOCKOUT_DURATION
              : null;

          const nextState: LoginAttemptState = {
            failedAttempts,
            lockedUntil,
          };

          saveLoginAttempts(normalizedEmail, nextState);

          setAttemptEmail(normalizedEmail);
          setAttemptState(nextState);

          setErrors({
            password:
              failedAttempts >= MAX_LOGIN_ATTEMPTS
                ? 'You have reached the maximum number of login attempts.'
                : `Incorrect email or password. Attempt ${failedAttempts} of ${MAX_LOGIN_ATTEMPTS}.`,
          });

          return;
        }

        // Other errors do not count toward the attempt limit.
        setErrors({ password: error });
        return;
      }

      // Successful login resets the failed-attempt counter.
      localStorage.removeItem(getAttemptKey(normalizedEmail));

      setAttemptEmail(normalizedEmail);
      setAttemptState({
        failedAttempts: 0,
        lockedUntil: null,
      });

      // Check whether the signed-in account is an administrator.
      let isAdmin = false;
      let signedInId: string | null = null;

      try {
        const { data } = await supabase.auth.getUser();

        signedInId = data.user?.id ?? null;

        isAdmin = data.user
          ? (await fetchAdminRole(data.user.id)) !== null
          : false;
      } catch {
        isAdmin = false;
      }

      if (isAdmin) {
        setAdminRedirect(true);
        return;
      }

      setSubmitting(false);
      setSignedInUserId(signedInId);
      setSuccess(true);
    } catch {
      setSubmitting(false);
      setErrors({
        password: 'Unable to connect. Please try again.',
      });
    }
  };

  const handleResendConfirmation = async () => {
    if (resending) return;

    setResending(true);
    setResendError(null);

    const { error } = await resendConfirmation(
      emailConfirmAddress || email
    );

    setResending(false);

    if (error) {
      setResendError(error);
      return;
    }

    setResent(true);
  };

  const resetForgotDialog = () => {
    setForgotEmail('');
    setForgotErrors({});
    setForgotSent(false);
    setForgotSending(false);
  };

  const openForgot = () => {
    resetForgotDialog();
    setForgotOpen(true);
  };

  const validateForgot = (): ForgotErrors => {
    const next: ForgotErrors = {};
    const e = forgotEmail.trim();

    if (!e) {
      next.email = 'Email is required.';
    } else if (!isValidEmail(e)) {
      next.email = 'Please enter a valid email address.';
    }

    return next;
  };

  // Send password recovery email with a 60-second cooldown.
  const handleForgotSend = async () => {
    if (forgotSending || resetCooldownRemainingSeconds > 0) return;

    const nextErrors = validateForgot();
    setForgotErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) return;

    // Check saved cooldown before contacting Supabase.
    const savedCooldown = readPasswordResetCooldown(
      normalizedForgotEmail
    );

    if (savedCooldown !== null) {
      setResetCooldownEmail(normalizedForgotEmail);
      setResetCooldownUntil(savedCooldown);
      return;
    }

    setForgotSending(true);
    setForgotErrors({});

    try {
      const { error } = await sendPasswordReset(normalizedForgotEmail);

      if (error) {
        setForgotErrors({ email: error });
        return;
      }

      // Start the cooldown after a successful request.
      const cooldownUntil = Date.now() + PASSWORD_RESET_COOLDOWN;

      savePasswordResetCooldown(
        normalizedForgotEmail,
        cooldownUntil
      );

      setResetCooldownEmail(normalizedForgotEmail);
      setResetCooldownUntil(cooldownUntil);
      setForgotSent(true);
    } catch {
      setForgotErrors({
        email: 'Unable to send the recovery email. Please try again.',
      });
    } finally {
      setForgotSending(false);
    }
  };

  const handleDemoSignOut = async () => {
    await signOut();

    setSuccess(false);
    setSignedInUserId(null);
    setEmail('');
    setPassword('');
  };

  return (
    <div className="login-page">
      <div className="login-auth-shell">
        <div className="login-auth-grid">
          <aside className="login-auth-aside" aria-hidden="true">
            <div className="login-auth-aside-inner">
              <div className="login-auth-brand">
                <BrandMark size={44} />
                <div className="login-auth-brand-text">
                  <span className="login-auth-brand-name">Thrift</span>
                  <span className="login-auth-brand-accent">Finder</span>
                </div>
              </div>

              <div className="login-auth-aside-copy">
                <h2 className="login-auth-aside-title">
                  Secondhand, sorted—near you.
                </h2>
                <p className="login-auth-aside-desc">
                  Sign in to keep track of listings and save deals for later.
                </p>
              </div>
            </div>
          </aside>

          <main className="login-auth-main">
            <div className="login-card" role="region" aria-label="Login">
              <div className="login-card-header">
                <Link to="/browse" className="login-back-link">
                  <ArrowLeft size={18} />
                  <span>Back to Browse</span>
                </Link>
              </div>

              {!success ? (
                <form
                  className="login-form"
                  onSubmit={handleSubmit}
                  aria-describedby={errorSummaryId}
                >
                  <div
                    id={errorSummaryId}
                    className="sr-only"
                    aria-live="polite"
                  >
                    {errors.email || errors.password
                      ? 'Please fix the errors below.'
                      : ''}
                  </div>

                  <h1 className="login-title">Sign in</h1>

                  <p className="login-subtitle">
                    Pick up where you left off and find quality secondhand items.
                  </p>

                  <div className="login-field">
                    <Label htmlFor="login-email">Email</Label>

                    <Input
                      id="login-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      aria-invalid={errors.email ? true : undefined}
                      aria-describedby={
                        errors.email ? 'login-email-error' : undefined
                      }
                      className={
                        errors.email ? 'login-input-error' : undefined
                      }
                    />

                    {errors.email ? (
                      <div
                        id="login-email-error"
                        className="login-error"
                        role="alert"
                      >
                        {errors.email}
                      </div>
                    ) : null}
                  </div>

                  <div className="login-field">
                    <Label htmlFor="login-password">Password</Label>

                    <div className="login-password-wrap">
                      <Input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        aria-invalid={
                          errors.password || lockoutRemainingSeconds > 0
                            ? true
                            : undefined
                        }
                        aria-describedby={
                          errors.password || lockoutRemainingSeconds > 0
                            ? 'login-password-error'
                            : undefined
                        }
                        className={
                          errors.password ? 'login-input-error' : undefined
                        }
                      />

                      <button
                        type="button"
                        className="login-password-toggle"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={
                          showPassword ? 'Hide password' : 'Show password'
                        }
                      >
                        {showPassword ? (
                          <EyeOff size={18} />
                        ) : (
                          <Eye size={18} />
                        )}
                      </button>
                    </div>

                    {errors.password ? (
                      <div
                        id="login-password-error"
                        className="login-error"
                        role="alert"
                      >
                        {errors.password}
                      </div>
                    ) : null}

                    {lockoutRemainingSeconds > 0 && (
                      <div
                        className="login-error"
                        role="alert"
                        aria-live="polite"
                      >
                        Too many failed login attempts. Please try again in{' '}
                        <strong>{countdown}</strong>.
                      </div>
                    )}
                  </div>

                  <div className="login-row">
                    <label className="login-remember">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="login-checkbox"
                      />
                      <span>Remember me</span>
                    </label>
                  </div>

                  <div className="login-forgot-row">
                    <button
                      type="button"
                      className="login-link"
                      onClick={openForgot}
                    >
                      Forgot password?
                    </button>
                  </div>

                  <div className="login-submit-row">
                    <Button
                      type="submit"
                      className="login-submit-btn"
                      disabled={submitting || lockoutRemainingSeconds > 0}
                    >
                      {lockoutRemainingSeconds > 0
                        ? `Try again in ${countdown}`
                        : submitting
                          ? 'Logging in...'
                          : 'Log In'}
                    </Button>
                  </div>

                  <div className="login-signup">
                    <span>Don’t have an account? </span>
                    <Link to="/signup" className="login-signup-link">
                      Sign up
                    </Link>
                  </div>
                </form>
              ) : (
                <div
                  className="login-success"
                  role="status"
                  aria-live="polite"
                >
                  <div className="login-success-icon" aria-hidden="true">
                    ✓
                  </div>

                  <h2 className="login-success-title">
                    {welcomeTitle || 'Welcome back!'}
                  </h2>

                  <p className="login-success-desc">
                    Continue to your dashboard to manage listings and track activity.
                  </p>

                  <div className="login-success-actions">
                    <Button
                      type="button"
                      className="login-submit-btn"
                      onClick={() => navigate('/dashboard')}
                    >
                      Continue
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      className="login-secondary-btn"
                      onClick={handleDemoSignOut}
                    >
                      Sign out
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </main>
        </div>
      </div>

      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent>
          {!forgotSent ? (
            <>
              <DialogHeader>
                <DialogTitle>Recover your password</DialogTitle>
                <DialogDescription>
                  Enter your email address and we’ll send password recovery
                  instructions if an account exists.
                </DialogDescription>
              </DialogHeader>

              <div className="dialog-field">
                <Label htmlFor="forgot-email">Email</Label>

                <Input
                  id="forgot-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  aria-invalid={forgotErrors.email ? true : undefined}
                  aria-describedby={
                    forgotErrors.email ? 'forgot-email-error' : undefined
                  }
                  className={
                    forgotErrors.email ? 'login-input-error' : undefined
                  }
                />

                {forgotErrors.email ? (
                  <div
                    id="forgot-email-error"
                    className="login-error"
                    role="alert"
                  >
                    {forgotErrors.email}
                  </div>
                ) : null}

                {resetCooldownRemainingSeconds > 0 && (
                  <div
                    className="login-error"
                    role="status"
                    aria-live="polite"
                  >
                    Please wait before requesting another recovery email.
                    You can try again in <strong>{resetCountdown}</strong>.
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setForgotOpen(false)}
                >
                  Cancel
                </Button>

                <Button
                  type="button"
                  className="login-submit-btn"
                  onClick={handleForgotSend}
                  disabled={
                    forgotSending || resetCooldownRemainingSeconds > 0
                  }
                >
                  {forgotSending
                    ? 'Sending...'
                    : resetCooldownRemainingSeconds > 0
                      ? `Try again in ${resetCountdown}`
                      : 'Send recovery email'}
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <div
                className="forgot-success"
                role="status"
                aria-live="polite"
              >
                <div className="login-success-icon" aria-hidden="true">
                  ✓
                </div>

                <DialogHeader>
                  <DialogTitle>Check your inbox</DialogTitle>
                  <DialogDescription>
                    If an account exists with that email address, password
                    recovery instructions will be sent. Please also check your
                    spam folder. You can request another email after 60
                    seconds.
                  </DialogDescription>
                </DialogHeader>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  className="login-submit-btn"
                  onClick={() => {
                    setForgotOpen(false);
                    resetForgotDialog();
                  }}
                >
                  Done
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <EmailNotConfirmedModal
        open={emailConfirmOpen}
        onOpenChange={setEmailConfirmOpen}
        email={emailConfirmAddress}
        resending={resending}
        resent={resent}
        resendError={resendError}
        onResend={handleResendConfirmation}
      />
    </div>
  );
};

export default Login;
