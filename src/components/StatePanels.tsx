interface LoadingPanelProps {
  rows?: number;
}

const SKELETON_ROWS = [0, 1, 2, 3, 4];

export function LoadingPanel({ rows = SKELETON_ROWS.length }: LoadingPanelProps) {
  return (
    <div className="state state--loading" role="status" aria-live="polite">
      <p className="state__title">Loading orders…</p>
      <div className="skeleton" aria-hidden="true">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="skeleton__row">
            <span className="skeleton__cell skeleton__cell--id" />
            <span className="skeleton__cell skeleton__cell--wide" />
            <span className="skeleton__cell skeleton__cell--badge" />
            <span className="skeleton__cell skeleton__cell--short" />
          </div>
        ))}
      </div>
    </div>
  );
}

interface EmptyPanelProps {
  onClearFilters: () => void;
  hasFilters: boolean;
}

export function EmptyPanel({ onClearFilters, hasFilters }: EmptyPanelProps) {
  return (
    <div className="state state--empty">
      <h3 className="state__heading">No orders found</h3>
      <p className="state__body">
        {hasFilters
          ? 'No orders match the current search and status filter.'
          : 'There are no orders in this view yet.'}
      </p>
      <button type="button" className="button button--secondary" onClick={onClearFilters}>
        Clear filters
      </button>
    </div>
  );
}

interface ErrorPanelProps {
  status: number;
  message: string;
  onRetry: () => void;
}

export function ErrorPanel({ status, message, onRetry }: ErrorPanelProps) {
  const heading = status === 403 ? 'Access restricted' : 'Something went wrong';
  return (
    <div className="state state--error" role="alert">
      <h3 className="state__heading">{heading}</h3>
      <p className="state__body">{message}</p>
      <button type="button" className="button button--secondary" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}
