/**
 * Presentational building blocks of the research-workspace design
 * (prototype `components/common.tsx`), typed for reuse across screens.
 */
import type { ReactNode } from 'react';

/** Screen title (the screen's own name) with an optional one-line note and action. */
export function PageHeader({
  title,
  description,
  action,
}: {
  readonly title: string;
  readonly description?: ReactNode;
  readonly action?: ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function PanelHeader({
  icon,
  title,
  action,
}: {
  readonly icon: ReactNode;
  readonly title: ReactNode;
  readonly action?: ReactNode;
}) {
  return (
    <div className="panel-header">
      <div className="panel-title">
        <span className="title-icon">{icon}</span>
        <h2>{title}</h2>
      </div>
      {action}
    </div>
  );
}

/** A white card with an optional header; children are padded by `.panel-body`. */
export function Panel({
  icon,
  title,
  action,
  className = '',
  bodyClassName = 'panel-body',
  children,
}: {
  readonly icon?: ReactNode;
  readonly title?: ReactNode;
  readonly action?: ReactNode;
  readonly className?: string;
  readonly bodyClassName?: string;
  readonly children: ReactNode;
}) {
  return (
    <section className={`panel ${className}`}>
      {title !== undefined && (
        <PanelHeader icon={icon} title={title} action={action} />
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export type Tone = 'blue' | 'amber' | 'green' | 'rose';

export function Metric({
  icon,
  label,
  value,
  note,
  tone,
}: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly value: ReactNode;
  readonly note?: ReactNode;
  readonly tone: Tone;
}) {
  return (
    <div className="metric-card">
      <div className={`metric-icon ${tone}`}>{icon}</div>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      {note && <span className="metric-trend">{note}</span>}
    </div>
  );
}

export function NavItem({
  icon,
  label,
  active = false,
  badge,
  onClick,
}: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly active?: boolean;
  readonly badge?: ReactNode;
  readonly onClick?: () => void;
}) {
  return (
    <button
      type="button"
      className={`nav-item ${active ? 'active' : ''}`}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
    >
      <span className="nav-icon">{icon}</span>
      <span>{label}</span>
      {badge !== undefined && badge !== null && badge !== '' && (
        <em>{badge}</em>
      )}
    </button>
  );
}

/** Underlined tab strip (prototype `.review-tabs`). */
export function TabStrip<K extends string>({
  tabs,
  value,
  onChange,
}: {
  readonly tabs: ReadonlyArray<{ key: K; label: ReactNode; icon?: ReactNode }>;
  readonly value: K;
  readonly onChange: (key: K) => void;
}) {
  return (
    <div className="review-tabs" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={value === t.key}
          className={value === t.key ? 'active' : ''}
          onClick={() => onChange(t.key)}
        >
          {t.icon}
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** Empty-state block used inside panels. */
export function EmptyState({
  icon,
  title,
  children,
}: {
  readonly icon?: ReactNode;
  readonly title: string;
  readonly children?: ReactNode;
}) {
  return (
    <div className="empty-state">
      {icon && <div className="empty-state-icon">{icon}</div>}
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}

/** Host part of a URL and the rest (prototype site cell). */
export function splitUrl(url: string): { host: string; path: string } {
  try {
    const u = new URL(url);
    return {
      host: u.hostname.replace(/^www\./, ''),
      path: `${u.pathname}${u.search}`.replace(/^\/$/, ''),
    };
  } catch {
    const [host, ...rest] = url.split('/');
    return { host, path: rest.join('/') };
  }
}
