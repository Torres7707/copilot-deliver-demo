import { setupServer } from 'msw/node';
import { handlers } from './handlers';

export const server = setupServer(...handlers);

/**
 * Starts request interception and fails loudly on any request the handlers do
 * not cover, which keeps the test suite honest about the contract.
 */
export function listen(): void {
  server.listen({ onUnhandledFrame: 'error' });
}
