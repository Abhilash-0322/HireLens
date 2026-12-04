import React from 'react';
import { AudioLines } from 'lucide-react';

export function AuthLoading() {
  return <div className="auth-screen"><div className="auth-card"><span className="brand-icon"><AudioLines size={22} /></span><p>Connecting to your interview workspace…</p></div></div>;
}

export function AuthScreen({ authMode, authError, onSwitchMode, onSubmit }) {
  return <div className="auth-screen"><section className="auth-card">
    <div className="auth-brand"><span className="brand-icon"><AudioLines size={22} /></span><span>Hire<span className="brand-accent">Lens</span></span></div>
    <p className="auth-eyebrow">PRIVATE INTERVIEW WORKSPACE</p>
    <h1>{authMode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
    <p className="auth-subtitle">{authMode === 'login' ? 'Sign in to access your interview scorecards.' : 'Your transcripts and scorecards are saved to your account.'}</p>
    <form onSubmit={onSubmit}>
      {authMode === 'register' && <label>Your name<input name="name" autoComplete="name" maxLength="80" required autoFocus /></label>}
      <label>Email address<input name="email" type="email" autoComplete="email" maxLength="254" required autoFocus={authMode === 'login'} /></label>
      <label>Password<input name="password" type="password" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} minLength="10" maxLength="256" required /></label>
      {authError && <p className="error-note" role="alert">{authError}</p>}
      <button className="button primary auth-submit">{authMode === 'login' ? 'Sign in' : 'Create account'}</button>
    </form>
    <button type="button" className="auth-switch" onClick={onSwitchMode}>
      {authMode === 'login' ? 'New to HireLens? Create an account' : 'Already have an account? Sign in'}
    </button>
    <a className="auth-home text-button" href="/">← Back to home</a>
  </section><p className="auth-storage"><span /> MongoDB storage enabled</p></div>;
}