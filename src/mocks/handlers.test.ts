import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { CreateOrderRequest, Order, OrderList, ValidationError } from './data';
import { resetMockState } from './handlers';
import { server } from './server';

const ENDPOINT = 'http://localhost/api/orders';

const VALID_PAYLOAD: CreateOrderRequest = {
  customer: 'Ada Lovelace',
  email: 'ada.lovelace@example.com',
  itemsCount: 2,
  total: 128.4,
};

async function listOrders(query: string): Promise<Response> {
  return fetch(`${ENDPOINT}?${query}`);
}

async function postOrder(
  scenario: string,
  body: unknown,
): Promise<Response> {
  return fetch(`${ENDPOINT}?scenario=${scenario}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});

afterEach(() => {
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});

beforeEach(() => {
  resetMockState();
});

describe('GET /api/orders', () => {
  it('serves the populated dataset', async () => {
    const response = await listOrders('scenario=populated&status=all');
    const body = (await response.json()) as OrderList;

    expect(response.status).toBe(200);
    expect(body.total).toBe(8);
    expect(body.items).toHaveLength(8);
    expect(body.items.map((order) => order.id)).toEqual([
      'ORD-1001',
      'ORD-1002',
      'ORD-1003',
      'ORD-1004',
      'ORD-1005',
      'ORD-1006',
      'ORD-1007',
      'ORD-1008',
    ]);
  });

  it('filters by status and keeps the unfiltered total', async () => {
    const response = await listOrders('scenario=populated&status=paid');
    const body = (await response.json()) as OrderList;

    expect(response.status).toBe(200);
    expect(body.total).toBe(8);
    expect(body.items.map((order) => order.id)).toEqual(['ORD-1002', 'ORD-1006']);
    expect(body.items.every((order) => order.status === 'paid')).toBe(true);
  });

  it('filters by free text across id, customer and email', async () => {
    const byCustomer = (await (
      await listOrders('scenario=populated&status=all&q=juniper')
    ).json()) as OrderList;
    const byEmail = (await (
      await listOrders('scenario=populated&status=all&q=NOOR.HADDAD@EXAMPLE.COM')
    ).json()) as OrderList;
    const byId = (await (
      await listOrders('scenario=populated&status=all&q=ord-1007')
    ).json()) as OrderList;

    expect(byCustomer.items.map((order) => order.id)).toEqual(['ORD-1001']);
    expect(byEmail.items.map((order) => order.id)).toEqual(['ORD-1006']);
    expect(byId.items.map((order) => order.id)).toEqual(['ORD-1007']);
  });

  it('combines the status filter with the search term', async () => {
    const response = await listOrders('scenario=populated&status=paid&q=noor');
    const body = (await response.json()) as OrderList;

    expect(body.items.map((order) => order.id)).toEqual(['ORD-1006']);
  });

  it('returns an empty list with the dataset total for the empty scenario', async () => {
    const response = await listOrders('scenario=empty&status=all');
    const body = (await response.json()) as OrderList;

    expect(response.status).toBe(200);
    expect(body).toEqual({ items: [], total: 8 });
  });

  it('answers 403 for the forbidden scenario', async () => {
    const response = await listOrders('scenario=forbidden-403&status=all');

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      code: 'FORBIDDEN',
      message: 'You do not have permission to view orders.',
    });
  });

  it('answers 500 for the server error scenario', async () => {
    const response = await listOrders('scenario=server-error-500&status=all');

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong on our side.',
    });
  });

  it('falls back to the populated dataset for an unknown scenario or status', async () => {
    const response = await listOrders('scenario=not-a-scenario&status=not-a-status');
    const body = (await response.json()) as OrderList;

    expect(response.status).toBe(200);
    expect(body.items).toHaveLength(8);
  });
});

describe('POST /api/orders', () => {
  it('creates an order and answers 201 with the full order shape', async () => {
    const response = await postOrder('populated', VALID_PAYLOAD);
    const body = (await response.json()) as Order;

    expect(response.status).toBe(201);
    expect(body).toEqual({
      id: 'ORD-1009',
      customer: 'Ada Lovelace',
      email: 'ada.lovelace@example.com',
      status: 'pending',
      itemsCount: 2,
      total: 128.4,
      createdAt: '2024-05-22T09:00:00.000Z',
    });
  });

  it('increments the created order id deterministically', async () => {
    const first = (await (await postOrder('populated', VALID_PAYLOAD)).json()) as Order;
    const second = (await (await postOrder('populated', VALID_PAYLOAD)).json()) as Order;

    expect(first.id).toBe('ORD-1009');
    expect(second.id).toBe('ORD-1010');
    expect(second.createdAt).toBe('2024-05-22T09:01:00.000Z');
  });

  it('answers 400 with per-field errors for an invalid payload', async () => {
    const response = await postOrder('populated', {
      customer: '   ',
      email: 'not-an-email',
      itemsCount: 0,
      total: -5,
    });
    const body = (await response.json()) as ValidationError;

    expect(response.status).toBe(400);
    expect(body.code).toBe('VALIDATION_ERROR');
    expect(body.message).toBe('Please fix the highlighted fields.');
    expect(body.fieldErrors).toEqual({
      customer: ['Customer name is required.'],
      email: ['Enter a valid email address.'],
      itemsCount: ['Order must contain at least one item.'],
      total: ['Total cannot be negative.'],
    });
  });

  it('forces the validation error path for the validation-error scenario', async () => {
    const response = await postOrder('validation-error', VALID_PAYLOAD);
    const body = (await response.json()) as ValidationError;

    expect(response.status).toBe(400);
    expect(body.code).toBe('VALIDATION_ERROR');
    expect(body.fieldErrors).toEqual({});
  });

  it('answers 403 for the forbidden scenario', async () => {
    const response = await postOrder('forbidden-403', VALID_PAYLOAD);

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      code: 'FORBIDDEN',
      message: 'You do not have permission to view orders.',
    });
  });

  it('answers 500 for the server error scenario', async () => {
    const response = await postOrder('server-error-500', VALID_PAYLOAD);

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong on our side.',
    });
  });
});
