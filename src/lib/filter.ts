import type { components } from '../api/generated/api';

export type Order = components['schemas']['Order'];
export type OrderStatusFilter = components['schemas']['OrderStatusFilter'];

export interface OrderFilter {
  status: OrderStatusFilter;
  q: string;
}

export function matchesStatus(order: Order, status: OrderStatusFilter): boolean {
  return status === 'all' || order.status === status;
}

/** Case-insensitive substring match against id, customer and email. */
export function matchesQuery(order: Order, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (needle === '') {
    return true;
  }
  return [order.id, order.customer, order.email].some((value) =>
    value.toLowerCase().includes(needle),
  );
}

export function filterOrders(orders: readonly Order[], filter: OrderFilter): Order[] {
  return orders.filter(
    (order) => matchesStatus(order, filter.status) && matchesQuery(order, filter.q),
  );
}
