import type { components } from '../api/generated/api';

export type OrderStatus = components['schemas']['OrderStatus'];

const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Pending',
  paid: 'Paid',
  shipped: 'Shipped',
  cancelled: 'Cancelled',
};

interface StatusBadgeProps {
  status: OrderStatus;
}

/**
 * Status is never conveyed by colour alone: the badge always carries a text
 * label, and the colour pair is chosen for at least 4.5:1 contrast.
 */
export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span className={`badge badge--${status}`}>
      <span className="badge__dot" aria-hidden="true" />
      {STATUS_LABELS[status]}
    </span>
  );
}
