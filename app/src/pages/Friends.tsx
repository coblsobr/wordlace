import { useEffect, useState, type FormEvent } from 'react';
import type { FriendsList, UserSummary } from '../../../shared/api';
import { localDay } from '../../../shared/game';
import { del, get, post } from '../api';
import { Icon } from '../components/icons';
import { Avatar, Empty, ErrorBox, PageHeader, Spinner, useToast } from '../components/ui';
import { useApi } from '../hooks';

/** A player's #tag (their id): names can repeat, tags can't. */
function Tag({ id }: { id: number }) {
  return <span className="name-tag">#{id}</span>;
}

export function Friends() {
  const res = useApi<FriendsList>(`/friends?day=${localDay()}`, 60_000);
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [suggest, setSuggest] = useState<UserSummary[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setSuggest([]);
      return;
    }
    const t = setTimeout(() => {
      get<{ users: UserSummary[] }>(`/users/search?q=${encodeURIComponent(q)}`)
        .then((r) => setSuggest(r.users))
        .catch(() => setSuggest([]));
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  const act = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await fn();
      if (done) toast(done);
      await res.reload();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // Names aren't unique, so tapping a search result sends the request to that exact player.
  // Typing works too ("amy", or "amy#42" when several players share the name).
  const add = (target: UserSummary | string) =>
    act(async () => {
      const r = await post<{ status: string; user: UserSummary }>(
        '/friends/request',
        typeof target === 'string' ? { username: target } : { userId: target.id },
      );
      const name = r.user.username;
      toast(r.status === 'accepted' ? `You and ${name} are now friends` : `Request sent to ${name}`);
      setQuery('');
      setSuggest([]);
    });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (query.trim()) add(query.trim());
  };

  const data = res.data;
  const known = new Set([...(data?.friends ?? []), ...(data?.incoming ?? []), ...(data?.outgoing ?? [])].map((u) => u.id));

  return (
    <div>
      <PageHeader title="Friends" />

      <form className="card add-friend" onSubmit={submit}>
        <label className="field">
          <span>Add a friend by username</span>
          <div className="input-row">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="their username, or name#tag"
              autoCapitalize="none"
              autoCorrect="off"
            />
            <button className="btn" disabled={busy || !query.trim()}>
              Add
            </button>
          </div>
        </label>
        {suggest.length > 0 && (
          <div className="suggest">
            {suggest.map((u) => (
              <button type="button" key={u.id} className="list-row" onClick={() => add(u)} disabled={known.has(u.id)}>
                <Avatar user={u} size={28} />
                <span className="grow row-title">
                  {u.username} <Tag id={u.id} />
                </span>
                <span className="muted small">{known.has(u.id) ? 'Added' : 'Tap to add'}</span>
              </button>
            ))}
          </div>
        )}
      </form>

      {res.error && <ErrorBox message={res.error} onRetry={res.reload} />}
      {!data && !res.error && <Spinner />}

      {data && data.incoming.length > 0 && (
        <section>
          <h3 className="section-title">Requests</h3>
          <div className="list">
            {data.incoming.map((u) => (
              <div key={u.id} className="list-row">
                <Avatar user={u} size={34} />
                <span className="grow row-title">
                  {u.username} <Tag id={u.id} />
                </span>
                <button className="btn small" disabled={busy} onClick={() => act(() => post(`/friends/${u.id}/accept`), `Added ${u.username}`)}>
                  Accept
                </button>
                <button className="icon-btn" aria-label="Decline" disabled={busy} onClick={() => act(() => del(`/friends/${u.id}`))}>
                  <Icon name="close" size={18} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {data && (
        <section>
          <h3 className="section-title">Your friends</h3>
          {data.friends.length === 0 ? (
            <Empty icon="friends" title="No friends yet">
              Add friends by username to compare daily scores and start group matches.
            </Empty>
          ) : (
            <div className="list">
              {data.friends.map((f) => (
                <div key={f.id} className="list-row">
                  <Avatar user={f} size={34} />
                  <div className="grow">
                    <div className="row-title">{f.username}</div>
                    <div className="row-sub">{f.today ? `Today: ${f.today.score} pts · ${f.today.wordCount} words` : "Hasn't played today"}</div>
                  </div>
                  <button
                    className="icon-btn subtle"
                    aria-label={`Remove ${f.username}`}
                    disabled={busy}
                    onClick={() => confirm(`Remove ${f.username} from your friends?`) && act(() => del(`/friends/${f.id}`))}
                  >
                    <Icon name="close" size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {data && data.outgoing.length > 0 && (
        <section>
          <h3 className="section-title">Waiting for them to accept</h3>
          <div className="list">
            {data.outgoing.map((u) => (
              <div key={u.id} className="list-row">
                <Avatar user={u} size={30} />
                <span className="grow row-title">
                  {u.username} <Tag id={u.id} />
                </span>
                <button className="btn small ghost" disabled={busy} onClick={() => act(() => del(`/friends/${u.id}`))}>
                  Cancel
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
