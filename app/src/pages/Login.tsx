import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { onlineAvailable } from '../api';
import { useAuth } from '../auth';
import { Credits } from '../components/Credits';
import { Icon, TileWord } from '../components/icons';

/** First launch: pick a username and play. No account or password; it lives on this phone. */
export function Login() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [username, setUsername] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Daily boards, friends and groups need the game server; until it's online the app is random boards only.
  const online = onlineAvailable();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await register(username.trim());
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
          <TileWord word="WORD HOARD" accent={4} />
        </h1>
        <p>A new letter grid every day. Build your hoard of words, see how rare your finds were, and take on your friends.</p>
      </div>

      {online && (
        <form className="card login-card" onSubmit={submit}>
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
          <p className="muted small">Any name you like. Friends find you by it.</p>
          {error && <div className="form-error">{error}</div>}
          <button className="btn big" disabled={busy}>
            {busy ? '…' : "Let's play"}
          </button>
        </form>
      )}

      <div className="login-random">
        <button type="button" className={online ? 'btn ghost wide' : 'btn big'} onClick={() => nav('/random')}>
          <Icon name="dice" size={20} /> Play random boards
        </button>
        <p className="muted small center">{online ? 'Works offline, no username needed' : 'Daily boards, friends and private matches are coming soon.'}</p>
      </div>
      <Credits />
    </div>
  );
}
