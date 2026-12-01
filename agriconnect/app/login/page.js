'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../lib/AuthContext';
import { USERS } from '../lib/auth';
import BRAND_CONFIG from '../config/branding';

const ROLE_INFO = {
  system_admin:  { icon: 'bi-shield-fill-check', color: '#1565C0', bg: '#E3F2FD', label: 'System Admin', desc: 'Full platform access — farmers, FPOs, content & broadcasts' },
  fpo_admin:     { icon: 'bi-building-fill',       color: '#2E7D32', bg: '#E8F5E9', label: 'FPO Admin',    desc: 'Manage your FPO farmers, produce uploads & broadcasts'  },
  fpo:           { icon: 'bi-building',            color: '#6A1B9A', bg: '#F3E5F5', label: 'Only FPO',     desc: 'Only FPO level views and dashboards'                     },
  aadhatiya:     { icon: 'bi-shop-window',          color: '#E65100', bg: '#FBE9E7', label: 'Aadhatiya / Dalal', desc: 'Read-only produce marketplace — no farmer PII'       },
  agronomist:    { icon: 'bi-journal-richtext',     color: '#00695C', bg: '#E0F2F1', label: 'Agronomist / R&D', desc: 'Author advisories, POP content & education library'   },
  farmer:        { icon: 'bi-person-lines-fill',    color: '#558B2F', bg: '#F1F8E9', label: 'Farmer',      desc: 'Your profile, crops, produce, weather & advisories'       },
};

// Build demo accounts list from USERS for the quick-fill UI
const DEMO_ACCOUNTS = Object.values(USERS).map(u => ({
  username: u.username,
  password: u.password,
  role: u.role,
  name: u.name,
}));

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [showPw, setShowPw]     = useState(false);
  const [selected, setSelected] = useState(null); // role preview

  const handleQuickFill = (account) => {
    setUsername(account.username);
    setPassword(account.password);
    setSelected(account.role);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    await new Promise(r => setTimeout(r, 600)); // tiny UX delay
    const user = login(username.trim(), password);
    setLoading(false);
    if (!user) {
      setError('Invalid username or password. Try one of the demo accounts below.');
      return;
    }
    router.push('/');
  };

  const roleInfo = selected ? ROLE_INFO[selected] : null;

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #0d2b14 0%, #1a4a28 40%, #0f3320 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
      fontFamily: "'Inter', 'Segoe UI', sans-serif",
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Background decorative circles */}
      <div style={{ position: 'absolute', top: '-80px', right: '-80px', width: '350px', height: '350px', borderRadius: '50%', background: 'rgba(255,255,255,0.03)', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', bottom: '-120px', left: '-60px', width: '400px', height: '400px', borderRadius: '50%', background: 'rgba(255,255,255,0.02)', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', top: '30%', left: '-100px', width: '200px', height: '200px', borderRadius: '50%', background: 'rgba(76,175,80,0.08)', pointerEvents: 'none' }} />

      <div style={{ width: '100%', maxWidth: '900px', display: 'flex', gap: '32px', alignItems: 'stretch', flexWrap: 'wrap' }}>

        {/* Left panel — branding */}
        <div style={{ flex: '1 1 280px', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '16px 8px' }}>
          {/* Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '32px' }}>
            <div style={{
              width: '56px', height: '56px', borderRadius: '16px',
              background: 'linear-gradient(135deg, #4CAF50, #81C784)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '28px', boxShadow: '0 8px 24px rgba(76,175,80,0.4)',
            }}>{BRAND_CONFIG.logoIcon}</div>
            <div>
              <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#fff', letterSpacing: '-0.5px', lineHeight: 1 }}>{BRAND_CONFIG.name}</div>
              <div style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.55)', marginTop: '4px' }}>{BRAND_CONFIG.subtitle}</div>
            </div>
          </div>

          <h1 style={{ fontSize: '1.9rem', fontWeight: 700, color: '#fff', lineHeight: 1.3, marginBottom: '16px' }}>
            Empowering farmers<br />
            <span style={{ color: '#81C784' }}>across {BRAND_CONFIG.coverage}</span>
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.6)', lineHeight: 1.7, fontSize: '0.9rem', marginBottom: '32px' }}>
            A single farmer profile — identity, crop history, produce data, climate intelligence, and agronomic advisory — all in one place.
          </p>

          {/* Feature pills */}
          {['📍 Location-aware weather alerts', '🌱 Crop season tracking', '📦 FPO produce aggregation', '🤖 AI advisory in 3 languages'].map(f => (
            <div key={f} style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
              <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#81C784', flexShrink: 0 }} />
              <span style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.7)' }}>{f}</span>
            </div>
          ))}

          <div style={{ marginTop: '40px', padding: '14px', borderRadius: '10px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <div style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.35)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>Coverage</div>
            <div style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.75)' }}>{BRAND_CONFIG.coverage} · {BRAND_CONFIG.version}</div>
          </div>
        </div>

        {/* Right panel — login card */}
        <div style={{
          flex: '1 1 340px',
          background: 'rgba(255,255,255,0.97)',
          borderRadius: '20px',
          padding: '36px',
          boxShadow: '0 32px 64px rgba(0,0,0,0.4)',
          backdropFilter: 'blur(10px)',
        }}>
          <h2 style={{ fontSize: '1.3rem', fontWeight: 700, color: '#1a2e1a', marginBottom: '4px' }}>Sign in</h2>
          <p style={{ fontSize: '0.85rem', color: '#666', marginBottom: '28px' }}>Select a demo role below or enter credentials</p>

          {/* Error */}
          {error && (
            <div style={{ background: '#FFEBEE', border: '1px solid #FFCDD2', borderRadius: '8px', padding: '10px 14px', marginBottom: '20px', fontSize: '0.82rem', color: '#C62828', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <i className="bi bi-exclamation-circle-fill" />
              {error}
            </div>
          )}

          {/* Login form */}
          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: '16px' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: '#444', display: 'block', marginBottom: '6px' }}>Username</label>
              <input
                id="login-username"
                type="text"
                value={username}
                onChange={e => { setUsername(e.target.value); setError(''); }}
                placeholder="e.g. admin"
                autoComplete="username"
                style={{
                  width: '100%', padding: '10px 14px', borderRadius: '10px',
                  border: '1.5px solid #ddd', fontSize: '0.9rem', outline: 'none',
                  transition: 'border-color 0.2s',
                  boxSizing: 'border-box',
                }}
                onFocus={e => e.target.style.borderColor = '#4CAF50'}
                onBlur={e => e.target.style.borderColor = '#ddd'}
                required
              />
            </div>

            <div style={{ marginBottom: '24px' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: '#444', display: 'block', marginBottom: '6px' }}>Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="login-password"
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={e => { setPassword(e.target.value); setError(''); }}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  style={{
                    width: '100%', padding: '10px 40px 10px 14px', borderRadius: '10px',
                    border: '1.5px solid #ddd', fontSize: '0.9rem', outline: 'none',
                    transition: 'border-color 0.2s', boxSizing: 'border-box',
                  }}
                  onFocus={e => e.target.style.borderColor = '#4CAF50'}
                  onBlur={e => e.target.style.borderColor = '#ddd'}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPw(v => !v)}
                  style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#888', padding: '2px' }}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  <i className={`bi ${showPw ? 'bi-eye-slash' : 'bi-eye'}`} style={{ fontSize: '1rem' }} />
                </button>
              </div>
            </div>

            {/* Role preview */}
            {roleInfo && (
              <div style={{ marginBottom: '20px', padding: '12px', borderRadius: '10px', background: roleInfo.bg, border: `1.5px solid ${roleInfo.color}22`, display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: roleInfo.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <i className={`bi ${roleInfo.icon}`} style={{ color: '#fff', fontSize: '0.95rem' }} />
                </div>
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: roleInfo.color }}>{roleInfo.label}</div>
                  <div style={{ fontSize: '0.75rem', color: '#555', lineHeight: 1.4, marginTop: '2px' }}>{roleInfo.desc}</div>
                </div>
              </div>
            )}

            <button
              id="login-submit"
              type="submit"
              disabled={loading}
              style={{
                width: '100%', padding: '12px', borderRadius: '12px',
                background: loading ? '#A5D6A7' : 'linear-gradient(135deg, #2E7D32, #4CAF50)',
                color: '#fff', border: 'none', fontSize: '0.95rem', fontWeight: 700,
                cursor: loading ? 'not-allowed' : 'pointer',
                transition: 'all 0.2s', letterSpacing: '0.3px',
                boxShadow: loading ? 'none' : '0 4px 16px rgba(76,175,80,0.4)',
              }}
            >
              {loading ? (
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                  <span style={{ width: '16px', height: '16px', border: '2px solid rgba(255,255,255,0.4)', borderTopColor: '#fff', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.7s linear infinite' }} />
                  Signing in…
                </span>
              ) : (
                <span><i className="bi bi-box-arrow-in-right me-2" />Sign In</span>
              )}
            </button>
          </form>

          {/* Divider */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '24px 0 16px' }}>
            <div style={{ flex: 1, height: '1px', background: '#eee' }} />
            <span style={{ fontSize: '0.75rem', color: '#aaa', whiteSpace: 'nowrap' }}>MVP Demo Accounts</span>
            <div style={{ flex: 1, height: '1px', background: '#eee' }} />
          </div>

          {/* Quick-fill demo cards */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            {DEMO_ACCOUNTS.map(acc => {
              const ri = ROLE_INFO[acc.role];
              const isActive = acc.role === selected;
              return (
                <button
                  key={acc.username}
                  id={`demo-${acc.username}`}
                  type="button"
                  onClick={() => handleQuickFill(acc)}
                  style={{
                    padding: '10px 10px',
                    borderRadius: '10px',
                    border: isActive ? `2px solid ${ri.color}` : '1.5px solid #eee',
                    background: isActive ? ri.bg : '#fafafa',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s',
                    outline: 'none',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
                    <i className={`bi ${ri.icon}`} style={{ color: ri.color, fontSize: '0.85rem' }} />
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: ri.color }}>{ri.label}</span>
                  </div>
                  <div style={{ fontSize: '0.68rem', color: '#888', fontFamily: 'monospace' }}>
                    {acc.username} / {acc.password}
                  </div>
                </button>
              );
            })}
          </div>

          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      </div>
    </div>
  );
}
