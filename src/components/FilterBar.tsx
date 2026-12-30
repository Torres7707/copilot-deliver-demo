import type { components } from '../api/generated/api';
import { ORDER_STATUS_FILTERS } from '../lib/scenario';

export type OrderStatusFilter = components['schemas']['OrderStatusFilter'];

const STATUS_LABELS: Record<OrderStatusFilter, string> = {
  all: 'All statuses',
  pending: 'Pending',
  paid: 'Paid',
  shipped: 'Shipped',
  cancelled: 'Cancelled',
};

interface FilterBarProps {
  query: string;
  status: OrderStatusFilter;
  onQueryChange: (query: string) => void;
  onStatusChange: (status: OrderStatusFilter) => void;
  onClear: () => void;
}

export function FilterBar({
  query,
  status,
  onQueryChange,
  onStatusChange,
  onClear,
}: FilterBarProps) {
  return (
    <div className="filter-bar">
      <div className="field">
        <label className="field__label" htmlFor="order-search">
          Search orders
        </label>
        <input
          id="order-search"
          name="q"
          type="search"
          className="field__control"
          placeholder="Order, customer or email"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
      </div>

      <div className="field">
        <label className="field__label" htmlFor="order-status">
          Filter by status
        </label>
        <select
          id="order-status"
          name="status"
          className="field__control"
          value={status}
          onChange={(event) => onStatusChange(event.target.value as OrderStatusFilter)}
        >
          {ORDER_STATUS_FILTERS.map((option) => (
            <option key={option} value={option}>
              {STATUS_LABELS[option]}
            </option>
          ))}
        </select>
      </div>

      <div className="field field--actions">
        <button type="button" className="button button--secondary" onClick={onClear}>
          Clear filters
        </button>
      </div>
    </div>
  );
}
