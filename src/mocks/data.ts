import type { components } from '../api/generated/api';

export type Order = components['schemas']['Order'];
export type OrderList = components['schemas']['OrderList'];
export type OrderStatus = components['schemas']['OrderStatus'];
export type OrderStatusFilter = components['schemas']['OrderStatusFilter'];
export type DemoScenario = components['schemas']['DemoScenario'];
export type CreateOrderRequest = components['schemas']['CreateOrderRequest'];
export type ValidationError = components['schemas']['ValidationError'];
export type ErrorResponse = components['schemas']['ErrorResponse'];

/**
 * Deterministic demo dataset.
 *
 * Everything here is fictional: the customers are invented names and every
 * email uses the reserved `example.com` domain. Timestamps are fixed ISO
 * strings so that screenshots and tests never drift.
 */
export const ORDERS: Order[] = [
  {
    id: 'ORD-1001',
    customer: 'Juniper Vale',
    email: 'juniper.vale@example.com',
    status: 'pending',
    itemsCount: 3,
    total: 148.5,
    createdAt: '2024-04-02T10:14:00.000Z',
  },
  {
    id: 'ORD-1002',
    customer: 'Marlow Finch',
    email: 'marlow.finch@example.com',
    status: 'paid',
    itemsCount: 1,
    total: 39.99,
    createdAt: '2024-04-04T12:32:00.000Z',
  },
  {
    id: 'ORD-1003',
    customer: 'Tessa Okoro',
    email: 'tessa.okoro@example.com',
    status: 'shipped',
    itemsCount: 7,
    total: 512.4,
    createdAt: '2024-04-07T11:05:00.000Z',
  },
  {
    id: 'ORD-1004',
    customer: 'Ravi Lindqvist',
    email: 'ravi.lindqvist@example.com',
    status: 'cancelled',
    itemsCount: 2,
    total: 86,
    createdAt: '2024-04-09T14:48:00.000Z',
  },
  {
    id: 'ORD-1005',
    customer: 'Camila Duarte',
    email: 'camila.duarte@example.com',
    status: 'pending',
    itemsCount: 12,
    total: 1299.99,
    createdAt: '2024-04-12T10:21:00.000Z',
  },
  {
    id: 'ORD-1006',
    customer: 'Noor Haddad',
    email: 'noor.haddad@example.com',
    status: 'paid',
    itemsCount: 5,
    total: 274.75,
    createdAt: '2024-04-15T13:09:00.000Z',
  },
  {
    id: 'ORD-1007',
    customer: 'Elliot Marsh',
    email: 'elliot.marsh@example.com',
    status: 'shipped',
    itemsCount: 9,
    total: 640.25,
    createdAt: '2024-04-18T10:37:00.000Z',
  },
  {
    id: 'ORD-1008',
    customer: 'Priya Raman',
    email: 'priya.raman@example.com',
    status: 'cancelled',
    itemsCount: 4,
    total: 205.6,
    createdAt: '2024-04-21T15:26:00.000Z',
  },
];

export const DEMO_SCENARIOS: readonly DemoScenario[] = [
  'populated',
  'empty',
  'loading',
  'validation-error',
  'forbidden-403',
  'server-error-500',
];
