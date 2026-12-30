import type { components } from '../api/generated/api';
import { DEMO_SCENARIOS } from '../mocks/data';

export type DemoScenario = components['schemas']['DemoScenario'];
export type OrderStatusFilter = components['schemas']['OrderStatusFilter'];

export const DEFAULT_SCENARIO: DemoScenario = 'populated';
export const DEFAULT_STATUS_FILTER: OrderStatusFilter = 'all';

export const ORDER_STATUS_FILTERS: readonly OrderStatusFilter[] = [
  'all',
  'pending',
  'paid',
  'shipped',
  'cancelled',
];

/** The part of the URL that fully determines what the console renders. */
export interface OrdersUrlState {
  scenario: DemoScenario;
  status: OrderStatusFilter;
  q: string;
}

export function isDemoScenario(value: unknown): value is DemoScenario {
  return (
    typeof value === 'string' && DEMO_SCENARIOS.some((scenario) => scenario === value)
  );
}

export function isOrderStatusFilter(value: unknown): value is OrderStatusFilter {
  return (
    typeof value === 'string' &&
    ORDER_STATUS_FILTERS.some((status) => status === value)
  );
}

/** Unknown or missing scenarios fall back to `populated`. */
export function parseScenario(raw: string | null | undefined): DemoScenario {
  return isDemoScenario(raw) ? raw : DEFAULT_SCENARIO;
}

/** Unknown or missing status filters fall back to `all`. */
export function parseStatusFilter(raw: string | null | undefined): OrderStatusFilter {
  return isOrderStatusFilter(raw) ? raw : DEFAULT_STATUS_FILTER;
}

export function parseUrlState(search: string): OrdersUrlState {
  const params = new URLSearchParams(search);
  return {
    scenario: parseScenario(params.get('scenario')),
    status: parseStatusFilter(params.get('status')),
    q: params.get('q') ?? '',
  };
}

/** Serialises the console state into a query string (including the leading `?`). */
export function serializeUrlState(state: OrdersUrlState): string {
  const params = new URLSearchParams();
  params.set('scenario', state.scenario);
  params.set('status', state.status);
  if (state.q.trim() !== '') {
    params.set('q', state.q);
  }
  const search = params.toString();
  return search === '' ? '' : `?${search}`;
}
