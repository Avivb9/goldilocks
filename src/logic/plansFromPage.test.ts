import { describe, expect, it } from 'vitest';
import { plansFromPage, priceNumber, type PageRead } from './plansFromPage';

const plan = (p: Partial<PageRead['plans'][number]>) => ({ name: 'Pro', monthly: '', monthlyWhenYearly: '', yearly: '', users: '', includes: '', features: [], ...p });
const read = (plans: PageRead['plans'], extra: Partial<PageRead> = {}): PageRead => ({ site: 'example.com', cut: false, currency: 'USD', perUser: false, plans, ...extra });
const monthly = { billing: 'monthly' as const, currency: 'USD' as const };

describe('prices as pages write them', () => {
  it('reads both ways of writing thousands and cents', () => {
    expect(['$49', '$1,200', '1.200 €', '49,90 €', '$49.99', "1'200", 'US$ 12.5', '€1.234,50', '$0', '1 200 €'].map(priceNumber)).toEqual([49, 1200, 1200, 49.9, 49.99, 1200, 12.5, 1234.5, 0, 1200]);
    expect(priceNumber('')).toBeNull();
    expect(priceNumber('Contact us')).toBeNull();
  });
});

describe('plans from a pricing page', () => {
  it('uses the monthly price for a monthly survey and the yearly one for a yearly survey', () => {
    const page = read([plan({ monthly: '$50', monthlyWhenYearly: '$40', yearly: '$480' })]);
    expect(plansFromPage(page, monthly).plans[0].price).toBe(50);
    expect(plansFromPage(page, { ...monthly, billing: 'annual' }).plans[0].price).toBe(480);
    expect(plansFromPage(page, monthly).notes).toEqual([]);
  });

  it('works out a missing price itself and says so', () => {
    const page = read([plan({ monthlyWhenYearly: '$40' })]);
    const month = plansFromPage(page, monthly);
    expect(month.plans[0].price).toBe(40);
    expect(month.notes[0]).toContain('monthly price on a yearly plan');
    const year = plansFromPage(page, { ...monthly, billing: 'annual' });
    expect(year.plans[0].price).toBe(480);
    expect(year.notes[0]).toContain('multiplied by 12');
    expect(plansFromPage(read([plan({ yearly: '$1,200' })]), monthly).plans[0].price).toBe(100);
  });

  it('leaves out free and unpriced plans, but keeps what they pass on', () => {
    const r = plansFromPage(read([plan({ name: 'Free', monthly: '$0', features: ['Reports'] }), plan({ name: 'Pro', monthly: '$49', includes: 'Free', users: '5', features: ['SSO', 'reports'] }), plan({ name: 'Enterprise', includes: 'Pro', features: ['Audit log'] })]), monthly);
    expect(r.plans.map((p) => [p.name, p.price, p.seatLimit, p.features])).toEqual([['Pro', 49, 5, ['reports', 'sso']]]);
    expect(r.features.map((f) => f.name)).toEqual(['Reports', 'SSO']);
    expect(r.notes).toEqual(['The plan Free costs nothing, so it was left out. The comparison is about people who pay.', 'Enterprise has no price on the page. Add it with what a typical customer pays.']);
  });

  it('survives plans that include each other', () => {
    const r = plansFromPage(read([plan({ name: 'A', monthly: '$1', includes: 'B', features: ['x'] }), plan({ name: 'B', monthly: '$2', includes: 'A', features: ['y'] })]), monthly);
    expect(r.plans.map((p) => p.features.length)).toEqual([2, 2]);
  });

  it('keeps the project’s own feature ids, so survey answers still count', () => {
    const r = plansFromPage(read([plan({ monthly: '$49', features: ['Single sign-on'] })]), { ...monthly, asks: [{ id: 'sso', name: 'Single sign-on' }] });
    expect(r.plans[0].features).toEqual(['sso']);
  });

  it('warns about another currency', () => {
    expect(plansFromPage(read([plan({ monthly: '€49' })], { currency: 'EUR' }), monthly).notes[0]).toContain('uses USD');
  });
});
