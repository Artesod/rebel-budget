import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import Bunny from '../components/pet/Bunny';
import SoloDevice from '../components/pet/SoloDevice';
import PixelIcon from '../components/pet/PixelIcon';
import { usePetUI } from '../components/pet/PetUIContext';

type Mode = 'signin' | 'setup';
type Field = 'email' | 'password' | 'confirm' | 'form';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const Login: React.FC = () => {
  const { login, register } = useAuth();
  const { setBooting } = usePetUI();
  const [mode, setMode] = useState<Mode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<{ field: Field; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const firstRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    firstRef.current?.focus();
  }, [mode]);

  const switchMode = () => {
    setMode(mode === 'signin' ? 'setup' : 'signin');
    setError(null);
    setPassword('');
    setConfirm('');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) return setError({ field: 'email', text: 'Enter your email address, like sam@example.com.' });
    if (!password) return setError({ field: 'password', text: 'Enter your password.' });
    if (mode === 'setup') {
      if (password.length < 8) return setError({ field: 'password', text: 'Use at least 8 characters for your password.' });
      if (password !== confirm) return setError({ field: 'confirm', text: "The two passwords don't match. Type it again." });
    }
    setBusy(true);
    // The boot plays only for a sign-in made in this tab, never on a reload.
    setBooting(true);
    try {
      if (mode === 'signin') await login(email.trim(), password);
      else await register(email.trim(), password, name.trim() || undefined);
    } catch (err) {
      setBooting(false);
      setBusy(false);
      const message = err instanceof Error ? err.message : '';
      setError({
        field: 'form',
        text:
          mode === 'signin'
            ? message && !/request failed/i.test(message)
              ? `${message.replace(/\.$/, '')}. Try again, or press New here to set up an account.`
              : "Couldn't sign in. Check your email and password and try again."
            : message && !/request failed/i.test(message)
              ? `${message}.`
              : "Couldn't set up the account. Check your connection and try again.",
      });
    }
  };

  const invalid = (field: Field) => error?.field === field;
  const signin = mode === 'signin';

  const screen = (
    <div className={`pet-screen${signin ? '' : ' pet-screen--setup'}`}>
      <div className="pet-stage pet-stage--asleep" aria-hidden="true">
        <Bunny className="pet-bunny pet-bunny--asleep" mood="sleepy" />
        <span className="pet-zzz">
          <PixelIcon name="zed" pixel={3} />
          <PixelIcon name="zed" pixel={4} />
          <PixelIcon name="zed" pixel={5} />
        </span>
      </div>
      <h1 className="pet-verdict">{signin ? 'Sign in to wake me up.' : "Hi! Let's set me up."}</h1>

      <form id="pet-auth-form" className="pet-form" onSubmit={submit} noValidate aria-describedby="pet-auth-feedback">
        {!signin && (
          <div className="pet-field">
            <label htmlFor="pet-name">Your name (optional)</label>
            <input
              ref={firstRef}
              id="pet-name"
              className="pet-input"
              autoComplete="name"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
        )}
        <div className="pet-field">
          <label htmlFor="pet-email">Email</label>
          <input
            ref={signin ? firstRef : undefined}
            id="pet-email"
            type="email"
            className="pet-input"
            autoComplete="email"
            inputMode="email"
            enterKeyHint="next"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
            }}
            aria-invalid={invalid('email')}
          />
        </div>
        <div className="pet-field">
          <label htmlFor="pet-password">Password{signin ? '' : ' (8 or more characters)'}</label>
          <input
            id="pet-password"
            type="password"
            className="pet-input"
            autoComplete={signin ? 'current-password' : 'new-password'}
            enterKeyHint={signin ? 'go' : 'next'}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
            aria-invalid={invalid('password')}
          />
        </div>
        {!signin && (
          <div className="pet-field">
            <label htmlFor="pet-confirm">Password again</label>
            <input
              id="pet-confirm"
              type="password"
              className="pet-input"
              autoComplete="new-password"
              enterKeyHint="go"
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                setError(null);
              }}
              aria-invalid={invalid('confirm')}
            />
          </div>
        )}
        <div id="pet-auth-feedback" aria-live="polite">
          {error && (
            <p className="pet-error" role="alert">
              <PixelIcon name="alert" pixel={3} />
              {error.text}
            </p>
          )}
        </div>
      </form>
    </div>
  );

  // The brass key submits the form on the glass; the chrome key switches modes.
  const keys = (
    <>
      <button type="button" className="pet-hw" onClick={switchMode} disabled={busy}>
        <span className="pet-hw__cap">
          <PixelIcon name={signin ? 'plus' : 'back'} pixel={3} />
        </span>
        {signin ? 'New here' : 'Sign in'}
      </button>
      <button type="submit" form="pet-auth-form" className="pet-hw pet-hw--primary" disabled={busy}>
        <span className="pet-hw__cap">
          <PixelIcon name="arrow" pixel={4} />
        </span>
        {busy ? 'Waking…' : signin ? 'Sign in' : 'Set up'}
      </button>
    </>
  );

  return <SoloDevice asleep label={signin ? 'Sign in' : 'Set up an account'} screen={screen} keys={keys} />;
};

export default Login;
