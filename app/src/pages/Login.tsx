import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { isNativeApp, serverUrl, setServerUrl } from '../api';
import { useAuth } from '../auth';
import { Icon, TileWord } from '../components/icons';

export function Login() {
  const { login, signup } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState<'login' | 'signup'>('signup');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [server, setServer] = useState(serverUrl());
  const [showServer, setShowServer] = useState(isNativeApp() && !serverUrl());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (showServer) setServerUrl(server);
      await (mode === 'login' ? login : signup)(username.trim(), password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <div className="login-brand">
        <h1>
          <TileWord word="WORDLACE" />
        </h1>
        <p>A new letter grid every day. Thread words together, see how rare your finds were, and take on your friends.</p>
      </div>

      <form className="card login-card" onSubmit={submit}>
        <div className="segmented">
          <button type="button" className={mode === 'signup' ? 'on' : ''} onClick={() => setMode('signup')}>
            New player
          </button>
          <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>
            Log in
          </button>
        </div>
        <label className="field">
          <span>Username</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="username"
            placeholder="letters, numbers, _"
            maxLength={20}
            required
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            placeholder={mode === 'signup' ? 'at least 6 characters' : ''}
            minLength={mode === 'signup' ? 6 : undefined}
            required
          />
        </label>
        {showServer && (
          <label className="field">
            <span>Server</span>
            <input
              value={server}
              onChange={(e) => setServer(e.target.value)}
              autoCapitalize="none"
              autoCorrect="off"
              inputMode="url"
              placeholder="https://your-wordlace-server.com"
            />
          </label>
        )}
        {error && <div className="form-error">{error}</div>}
        <button className="btn big" disabled={busy}>
          {busy ? '…' : mode === 'signup' ? 'Create account' : 'Log in'}
        </button>
        {!showServer && isNativeApp() && (
          <button type="button" className="link-btn" onClick={() => setShowServer(true)}>
            Change server
          </button>
        )}
      </form>

      <div className="login-random">
        <button type="button" className="btn ghost wide" onClick={() => nav('/random')}>
          <Icon name="dice" size={20} /> Play random boards
        </button>
        <p className="muted small center">No account or internet needed</p>
      </div>
    </div>
  );
}
