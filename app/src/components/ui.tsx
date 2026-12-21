import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import type { UserSummary } from '../../../shared/api';
import { Emblem, hasEmblem } from '../cards/art';
import { Icon } from './icons';

/** A player's round counter in their colour, with their card's emblem on it (or their initial). */
export function Avatar({ user, size = 36, ring }: { user: UserSummary; size?: number; ring?: boolean }) {
  const emblem = hasEmblem(user);
  return (
    <span
      className={`avatar ${ring ? 'ring' : ''} ${emblem ? 'with-emblem' : ''}`}
      style={{ width: size, height: size, ['--c' as string]: user.color, fontSize: size * 0.42 }}
      title={user.username}
      aria-hidden
    >
      {emblem ? <Emblem id={user.card!.emblem} user={user} /> : user.username.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function AvatarStack({ users, max = 5, size = 28 }: { users: UserSummary[]; max?: number; size?: number }) {
  return (
    <span className="avatar-stack">
      {users.slice(0, max).map((u) => (
        <Avatar key={u.id} user={u} size={size} ring />
      ))}
      {users.length > max && (
        <span className="avatar more" style={{ width: size, height: size, fontSize: size * 0.38 }}>
          +{users.length - max}
        </span>
      )}
    </span>
  );
}

export function PageHeader({ title, back, right, sub }: { title: ReactNode; back?: boolean | string; right?: ReactNode; sub?: ReactNode }) {
  const nav = useNavigate();
  return (
    <header className="page-header">
      {back && (
        <button
          className="icon-btn"
          aria-label="Back"
          onClick={() => (typeof back === 'string' ? nav(back) : window.history.length > 1 ? nav(-1) : nav('/'))}
        >
          <Icon name="back" />
        </button>
      )}
      <div className="page-title">
        <h1>{title}</h1>
        {sub && <div className="page-sub">{sub}</div>}
      </div>
      {right && <div className="page-right">{right}</div>}
    </header>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="spinner-wrap" role="status">
      <span className="spinner" />
      {label && <span>{label}</span>}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-box" role="alert">
      <span>{message}</span>
      {onRetry && (
        <button className="btn small ghost" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Segmented<T extends string | number>({
  value, options, onChange, label,
}: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          role="radio"
          aria-checked={o.value === value}
          className={o.value === value ? 'on' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ icon, title, children }: { icon?: string; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      {icon && (
        <div className="empty-icon">
          <Icon name={icon} size={28} />
        </div>
      )}
      <div className="empty-title">{title}</div>
      {children && <div className="empty-body">{children}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Toasts

const ToastContext = createContext<(msg: string) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ msg: string; key: number } | null>(null);
  const show = useCallback((msg: string) => {
    const key = Date.now();
    setToast({ msg, key });
    setTimeout(() => setToast((t) => (t?.key === key ? null : t)), 2600);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div className="toast" key={toast.key} role="status">
          {toast.msg}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

/** A burst of falling confetti for wins and personal bests. */
export function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: 42 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.9,
        dur: 2.2 + Math.random() * 1.6,
        color: ['#d8452a', '#2b8a7e', '#f2b133', '#7a49aa', '#3567b0', '#2f8f57'][i % 6],
        rot: Math.random() * 360,
      })),
    [],
  );
  return (
    <div className="confetti" aria-hidden>
      {bits.map((b, i) => (
        <span key={i} style={{ left: `${b.left}%`, background: b.color, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s`, transform: `rotate(${b.rot}deg)` }} />
      ))}
    </div>
  );
}
