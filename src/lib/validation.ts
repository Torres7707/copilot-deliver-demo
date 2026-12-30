import type { components } from '../api/generated/api';

export type CreateOrderRequest = components['schemas']['CreateOrderRequest'];

export type FieldErrors = Record<string, string[]>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Server-side validation of a create-order payload.
 *
 * The messages are the ones the API contract documents, so the UI can render
 * them verbatim next to the offending field.
 */
export function validateCreateOrder(body: unknown): FieldErrors {
  const payload: Record<string, unknown> = isRecord(body) ? body : {};
  const fieldErrors: FieldErrors = {};

  const customer = payload['customer'];
  if (typeof customer !== 'string' || customer.trim() === '') {
    fieldErrors['customer'] = ['Customer name is required.'];
  }

  const email = payload['email'];
  if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim())) {
    fieldErrors['email'] = ['Enter a valid email address.'];
  }

  const itemsCount = payload['itemsCount'];
  if (
    typeof itemsCount !== 'number' ||
    !Number.isInteger(itemsCount) ||
    itemsCount < 1
  ) {
    fieldErrors['itemsCount'] = ['Order must contain at least one item.'];
  }

  const total = payload['total'];
  if (typeof total !== 'number' || !Number.isFinite(total) || total < 0) {
    fieldErrors['total'] = ['Total cannot be negative.'];
  }

  return fieldErrors;
}

export function hasFieldErrors(fieldErrors: FieldErrors): boolean {
  return Object.keys(fieldErrors).length > 0;
}

export function toCreateOrderRequest(
  body: unknown,
): CreateOrderRequest | null {
  if (!isRecord(body)) {
    return null;
  }
  const { customer, email, itemsCount, total } = body;
  if (
    typeof customer !== 'string' ||
    typeof email !== 'string' ||
    typeof itemsCount !== 'number' ||
    typeof total !== 'number'
  ) {
    return null;
  }
  return { customer, email, itemsCount, total };
}
