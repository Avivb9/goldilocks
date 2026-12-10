/**
 * Plans shown on /pricing and in Settings → Billing.
 * PRICES ARE PLACEHOLDERS. Set real prices here, then set SHOW_PLACEHOLDER_NOTICE to false.
 */
export const SHOW_PLACEHOLDER_NOTICE = true;

export interface Plan {
  id: 'free' | 'starter' | 'team' | 'business';
  name: string;
  /** Monthly price per seat in USD; null = custom / contact. */
  price: number | null;
  unit: string;
  blurb: string;
  features: string[];
  cta: string;
  featured?: boolean;
}

export const PLANS: Plan[] = [
  {
    id: 'free',
    name: 'Free',
    price: 0,
    unit: 'forever',
    blurb: 'Learn the method on the sample catalogue, then run one small study of your own.',
    features: ['Sample workspace with finished study', '1 active study', 'Up to 50 responses', 'Packaging lab (read-only scenarios)'],
    cta: 'Start free',
  },
  {
    id: 'starter',
    name: 'Starter',
    price: 19,
    unit: 'per seat / month',
    blurb: 'For one product marketer pricing one product.',
    features: ['3 seats', '2 active studies', '500 responses a year', 'CSV import and export', 'Recommendation memos'],
    cta: 'Start free, upgrade later',
  },
  {
    id: 'team',
    name: 'Team',
    price: 49,
    unit: 'per seat / month',
    blurb: 'For a pricing group running a packaging refresh.',
    features: ['Up to 15 seats', '10 active studies', '5,000 responses a year', 'Packaging lab and scenarios', 'Shareable memos and survey links'],
    cta: 'Start free, upgrade later',
    featured: true,
  },
  {
    id: 'business',
    name: 'Business',
    price: null,
    unit: 'annual contract',
    blurb: 'For companies pricing several products and regions.',
    features: ['Unlimited seats', 'Multiple workspaces', 'SSO and audit logs', 'Panel sourcing help'],
    cta: 'Talk to us',
  },
];
