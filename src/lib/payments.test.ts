import { afterEach, describe, expect, it, vi } from 'vitest';
import { payForProject, payForTeam, paymentArrived, paymentSent, usePayments } from './payments';

vi.mock('./cloud', async (original) => ({ ...(await original<typeof import('./cloud')>()), api: async () => ({ url: 'https://pay.example/1' }) }));

const blank = usePayments.getState();
afterEach(() => {
  usePayments.setState(blank, true);
  vi.unstubAllGlobals();
});

describe('a payment on its way', () => {
  it('counts only for someone who left to pay for that thing', async () => {
    const assign = vi.fn();
    vi.stubGlobal('window', { location: { assign } });

    paymentSent('one');
    expect(usePayments.getState().sent).toEqual({});

    await payForProject({ id: 'one', name: 'One' });
    expect(assign).toHaveBeenCalledWith('https://pay.example/1');
    paymentSent('two');
    paymentSent('team');
    expect(usePayments.getState().sent).toEqual({});
    paymentSent('one');
    expect(Object.keys(usePayments.getState().sent)).toEqual(['one']);
  });

  it('is not started again by opening the thank-you page later', async () => {
    vi.stubGlobal('window', { location: { assign: vi.fn() } });
    await payForTeam('annual');
    paymentSent('team');
    paymentArrived('team');
    paymentSent('team');
    expect(usePayments.getState().sent).toEqual({});
  });
});
