import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import './Login.css';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="lf-login-root">
      <div className="lf-bg-canvas">
        <div className="lf-blob lf-blob-rust" />
        <div className="lf-blob lf-blob-forest" />

        <div className="lf-float-card lf-fc1">
          <div className="lf-card-lines">
            <div className="lf-card-img" />
            <div className="lf-card-line" />
            <div className="lf-card-line lf-short" />
            <div className="lf-card-line lf-xshort" />
          </div>
        </div>
        <div className="lf-float-card lf-fc2">
          <div className="lf-card-lines">
            <div className="lf-card-img" />
            <div className="lf-card-line lf-short" />
            <div className="lf-card-line lf-xshort" />
          </div>
        </div>
        <div className="lf-float-card lf-fc3">
          <div className="lf-card-lines">
            <div className="lf-card-img" />
            <div className="lf-card-line" />
            <div className="lf-card-line lf-short" />
            <div className="lf-card-line lf-xshort" />
          </div>
        </div>
        <div className="lf-float-card lf-fc4">
          <div className="lf-card-lines">
            <div className="lf-card-img" />
            <div className="lf-card-line lf-short" />
            <div className="lf-card-line" />
          </div>
        </div>
      </div>

      <div className="lf-page">
        <div className="lf-left-panel">
          <div className="lf-eyebrow">For Instructional Designers</div>
          <h2>
            Where great <em>learning</em> stories begin.
          </h2>
          <p>
            Build storyboards, design learning flows, and craft immersive experiences - all in one intelligent
            workspace.
          </p>
          <div className="lf-feature-pills">
            <div className="lf-pill">
              <span className="lf-pill-dot lf-rust" /> AI-powered storyboarding
            </div>
            <div className="lf-pill">
              <span className="lf-pill-dot lf-forest" /> Collaborative course design
            </div>
            <div className="lf-pill">
              <span className="lf-pill-dot lf-sand" /> Rapid prototyping tools
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className={`lf-login-card ${error ? 'lf-shake' : ''}`}
        >
          <div className="lf-logo">
            <div className="lf-logo-mark" />
            <div className="lf-logo-text">
              <span className="lf-logo-learn">Learn</span>
              <span className="lf-logo-forge">Forge</span>
            </div>
          </div>

          <div className="lf-card-title">Welcome back</div>
          <div className="lf-card-subtitle">Sign in to your instructional workspace</div>

          {error && (
            <div className="lf-error-banner">
              {error}
            </div>
          )}

          <div className="lf-form-group">
            <label htmlFor="email">Email Address</label>
            <div className="lf-input-wrap">
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@organization.com"
                required
              />
            </div>
          </div>

          <div className="lf-form-group">
            <label htmlFor="password">Password</label>
            <div className="lf-input-wrap">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••"
                required
              />
              <button
                type="button"
                className="lf-input-icon"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
                  <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`lf-btn-signin ${loading ? 'lf-loading' : ''}`}
          >
            <span className="lf-btn-text">{loading ? 'Signing in...' : 'Sign in'}</span>
            <span className="lf-btn-loader">
              <span className="lf-spinner" />
            </span>
          </button>
        </form>

        <div className="lf-right-panel">
          <div className="lf-storyboard-preview">
            <div className="lf-sb-card">
              <div className="lf-sb-thumb lf-sb-thumb-1" />
              <div className="lf-sb-label" />
              <div className="lf-sb-label lf-short" />
              <div className="lf-sb-label lf-accent" />
            </div>
            <div className="lf-sb-card">
              <div className="lf-sb-thumb lf-sb-thumb-2" />
              <div className="lf-sb-label lf-short" />
              <div className="lf-sb-label" />
              <div className="lf-sb-label lf-accent" />
            </div>
            <div className="lf-sb-card">
              <div className="lf-sb-thumb lf-sb-thumb-3" />
              <div className="lf-sb-label" />
              <div className="lf-sb-label lf-accent" />
              <div className="lf-sb-label lf-short" />
            </div>
            <div className="lf-sb-card">
              <div className="lf-sb-thumb lf-sb-thumb-4" />
              <div className="lf-sb-label lf-short" />
              <div className="lf-sb-label" />
              <div className="lf-sb-label lf-accent" />
            </div>
          </div>
          <div className="lf-preview-caption">Your storyboards, live</div>
        </div>
      </div>
    </div>
  );
}
