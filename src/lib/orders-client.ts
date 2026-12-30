import type { components } from '../api/generated/api';
import type { OrdersUrlState } from './scenario';

export type Order = components['schemas']['Order'];
export type OrderList = components['schemas']['OrderList'];
export type CreateOrderRequest = components['schemas']['CreateOrderRequest'];
export type ValidationError = components['schemas']['ValidationError'];
export type ErrorResponse = components['schemas']['ErrorResponse'];
export type DemoScenario = components['schemas']['DemoScenario'];

export type ListOrdersResult =
  | { kind: 'success'; data: OrderList }
  | { kind: 'error'; status: number; error: ErrorResponse };

export type CreateOrderResult =
  | { kind: 'created'; order: Order }
  | { kind: 'validation'; error: ValidationError }
  | { kind: 'error'; status: number; error: ErrorResponse };

export function buildOrdersUrl(state: OrdersUrlState): string {
  const params = new URLSearchParams();
  params.set('scenario', state.scenario);
  params.set('status', state.status);
  const q = state.q.trim();
  if (q !== '') {
    params.set('q', q);
  }
  return `/api/orders?${params.toString()}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function toErrorResponse(body: unknown, status: number): ErrorResponse {
  if (isRecord(body)) {
    const code = body['code'];
    const message = body['message'];
    if (
      (code === 'FORBIDDEN' || code === 'INTERNAL_ERROR') &&
      typeof message === 'string'
    ) {
      return { code, message };
    }
  }
  return {
    code: status === 403 ? 'FORBIDDEN' : 'INTERNAL_ERROR',
    message:
      status === 403
        ? 'You do not have permission to view orders.'
        : 'Something went wrong on our side.',
  };
}

function toValidationError(body: unknown): ValidationError {
  if (isRecord(body)) {
    const message = body['message'];
    const fieldErrors = body['fieldErrors'];
    if (typeof message === 'string' && isRecord(fieldErrors)) {
      const normalised: Record<string, string[]> = {};
      for (const [field, messages] of Object.entries(fieldErrors)) {
        if (Array.isArray(messages)) {
          normalised[field] = messages.filter(
            (entry): entry is string => typeof entry === 'string',
          );
        }
      }
      return { code: 'VALIDATION_ERROR', message, fieldErrors: normalised };
    }
  }
  return {
    code: 'VALIDATION_ERROR',
    message: 'Please fix the highlighted fields.',
    fieldErrors: {},
  };
}

/**
 * Fetches the order list. Pass an `AbortSignal` so that rapid filter changes
 * cancel the in-flight request instead of racing each other.
 */
export async function fetchOrders(
  state: OrdersUrlState,
  signal?: AbortSignal,
): Promise<ListOrdersResult> {
  const response = await fetch(buildOrdersUrl(state), {
    signal,
    headers: { Accept: 'application/json' },
  });

  const body = await readJson(response);

  if (response.ok && isRecord(body)) {
    const items = body['items'];
    const total = body['total'];
    if (Array.isArray(items) && typeof total === 'number') {
      return { kind: 'success', data: { items: items as Order[], total } };
    }
  }

  return { kind: 'error', status: response.status, error: toErrorResponse(body, response.status) };
}

export async function createOrder(
  scenario: DemoScenario,
  payload: CreateOrderRequest,
): Promise<CreateOrderResult> {
  const params = new URLSearchParams({ scenario });
  const response = await fetch(`/api/orders?${params.toString()}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const body = await readJson(response);

  if (response.status === 201 && isRecord(body)) {
    return { kind: 'created', order: body as unknown as Order };
  }

  if (response.status === 400) {
    return { kind: 'validation', error: toValidationError(body) };
  }

  return { kind: 'error', status: response.status, error: toErrorResponse(body, response.status) };
}
