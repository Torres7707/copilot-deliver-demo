import { useRef, useState } from 'react';
import type { FormEvent, RefObject } from 'react';
import type { components } from '../api/generated/api';
import { createOrder } from '../lib/orders-client';
import type { Order } from '../lib/orders-client';

export type DemoScenario = components['schemas']['DemoScenario'];

const FIELDS = ['customer', 'email', 'itemsCount', 'total'] as const;

type FieldName = (typeof FIELDS)[number];

interface FieldConfig {
  name: FieldName;
  id: string;
  label: string;
  type: string;
  inputMode?: 'numeric' | 'decimal' | 'email';
  autoComplete?: string;
  step?: string;
  min?: string;
}

const FIELD_CONFIGS: readonly FieldConfig[] = [
  {
    name: 'customer',
    id: 'order-customer',
    label: 'Customer name',
    type: 'text',
    autoComplete: 'name',
  },
  {
    name: 'email',
    id: 'order-email',
    label: 'Email address',
    type: 'email',
    inputMode: 'email',
    autoComplete: 'email',
  },
  {
    name: 'itemsCount',
    id: 'order-items-count',
    label: 'Number of items',
    type: 'number',
    inputMode: 'numeric',
    step: '1',
    min: '1',
  },
  {
    name: 'total',
    id: 'order-total',
    label: 'Total (USD)',
    type: 'number',
    inputMode: 'decimal',
    step: '0.01',
    min: '0',
  },
];

type FieldValues = Record<FieldName, string>;

const EMPTY_VALUES: FieldValues = {
  customer: '',
  email: '',
  itemsCount: '',
  total: '',
};

interface CreateOrderFormProps {
  scenario: DemoScenario;
  onCreated: (order: Order) => void;
  onAnnounce: (message: string) => void;
}

function parseNumber(raw: string): number {
  const trimmed = raw.trim();
  return trimmed === '' ? Number.NaN : Number(trimmed);
}

/**
 * Submits to `POST /api/orders` with the active scenario. Validation is owned
 * by the API: the form renders whatever `fieldErrors` come back and moves
 * focus to the first offending field.
 */
export function CreateOrderForm({ scenario, onCreated, onAnnounce }: CreateOrderFormProps) {
  const [values, setValues] = useState<FieldValues>(EMPTY_VALUES);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const customerRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const itemsCountRef = useRef<HTMLInputElement>(null);
  const totalRef = useRef<HTMLInputElement>(null);

  const refs: Record<FieldName, RefObject<HTMLInputElement | null>> = {
    customer: customerRef,
    email: emailRef,
    itemsCount: itemsCountRef,
    total: totalRef,
  };

  function focusFirstInvalid(errors: Record<string, string[]>): void {
    const first = FIELDS.find((field) => (errors[field]?.length ?? 0) > 0);
    if (first !== undefined) {
      refs[first].current?.focus();
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSubmitting(true);
    setFormError(null);

    try {
      const result = await createOrder(scenario, {
        customer: values.customer,
        email: values.email,
        itemsCount: parseNumber(values.itemsCount),
        total: parseNumber(values.total),
      });

      if (result.kind === 'created') {
        setFieldErrors({});
        setValues(EMPTY_VALUES);
        onCreated(result.order);
        onAnnounce(`Order ${result.order.id} created for ${result.order.customer}.`);
        return;
      }

      if (result.kind === 'validation') {
        setFieldErrors(result.error.fieldErrors);
        setFormError(result.error.message);
        focusFirstInvalid(result.error.fieldErrors);
        return;
      }

      setFieldErrors({});
      setFormError(result.error.message);
    } catch {
      setFormError('The order could not be submitted. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      className="order-form"
      onSubmit={handleSubmit}
      noValidate
      aria-busy={submitting}
    >
      <div className="order-form__grid">
        {FIELD_CONFIGS.map((config) => {
          const errors = fieldErrors[config.name] ?? [];
          const hasError = errors.length > 0;
          const errorId = `${config.id}-error`;
          return (
            <div className="field" key={config.name}>
              <label className="field__label" htmlFor={config.id}>
                {config.label}
              </label>
              <input
                ref={refs[config.name]}
                id={config.id}
                name={config.name}
                type={config.type}
                className={`field__control${hasError ? ' field__control--invalid' : ''}`}
                value={values[config.name]}
                inputMode={config.inputMode}
                autoComplete={config.autoComplete}
                step={config.step}
                min={config.min}
                aria-invalid={hasError}
                aria-describedby={hasError ? errorId : undefined}
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    [config.name]: event.target.value,
                  }))
                }
              />
              {hasError ? (
                <p className="field__error" id={errorId}>
                  {errors.join(' ')}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      {formError !== null ? (
        <p className="order-form__error" role="alert">
          {formError}
        </p>
      ) : null}

      <div className="order-form__actions">
        <button type="submit" className="button button--primary" disabled={submitting}>
          {submitting ? 'Creating order…' : 'Create order'}
        </button>
      </div>
    </form>
  );
}
