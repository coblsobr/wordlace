import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { onlineAvailable } from '../api';
import { useAuth } from '../auth';
import { Icon, TileWord } from '../components/icons';

/** First launch: pick a username and play. No password; this phone remembers you. */
export function Login() {
  const { register, recover } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState<'new' | 'transfer'>('new');
  const [username, setUsername] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Daily boards, friends and groups need the game server; until it's online the app is random boards only.
  const online = onlineAvailable();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'new') await register(username.trim());
      else await recover(code.trim());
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

      {online && (
        <form className="card login-card" onSubmit={submit}>
          {mode === 'new' ? (
            <>
              <label className="field">
                <span>Pick a username</span>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="nickname"
                  placeholder="letters, numbers, _"
                  maxLength={20}
                  required
                  autoFocus
                />
              </label>
              <p className="muted small">Friends add you by this name. No password: this phone remembers you.</p>
            </>
          ) : (
            <>
              <label className="field">
                <span>Transfer code</span>
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  placeholder="XXXX-XXXX-XXXX-XXXX"
                  className="code-input"
                  maxLength={24}
                  required
                  autoFocus
                />
              </label>
              <p className="muted small">On your old phone, tap your token at the top of Today, then Move to a new phone.</p>
            </>
          )}
          {error && <div className="form-error">{error}</div>}
          <button className="btn big" disabled={busy}>
            {busy ? '…' : mode === 'new' ? "Let's play" : 'Bring my account over'}
          </button>
          <div className="login-links">
            <button type="button" className="link-btn" onClick={() => { setMode(mode === 'new' ? 'transfer' : 'new'); setError(null); }}>
              {mode === 'new' ? 'Played on another phone?' : 'New here? Pick a username'}
            </button>
          </div>
        </form>
      )}

      <div className="login-random">
        <button type="button" className={online ? 'btn ghost wide' : 'btn big'} onClick={() => nav('/random')}>
          <Icon name="dice" size={20} /> Play random boards
        </button>
        <p className="muted small center">{online ? 'Works offline, no username needed' : 'Daily boards, friends and groups are coming soon.'}</p>
      </div>
    </div>
  );
}
