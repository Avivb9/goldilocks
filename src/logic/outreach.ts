/** Messages people can send with their survey link. Short on purpose: the shorter the ask, the more people answer. */
export interface Outreach {
  subject: string;
  email: string;
  linkedin: string;
}

/** Fits a description into the middle of a sentence: no closing full stop. */
const inline = (s: string) => s.trim().replace(/[.!\s]+$/, '');

export function outreach(input: { product: string; about?: string; link: string }): Outreach {
  const product = input.product.trim();
  const about = inline(input.about ?? '');
  return {
    subject: `What should ${product} cost?`,
    email: [
      'Hi [name],',
      `We are deciding what ${product} should cost, and I would like your view.${about ? ` In short: ${about}.` : ''}`,
      'It is four price questions and takes about a minute. No sign-up, and nobody will try to sell you anything.',
      input.link,
      'There are no right answers. If a price feels too high, that is exactly what we need to hear.',
      'Thank you,\n[your name]',
    ].join('\n\n'),
    linkedin: `Hi [name], we are setting the price of ${product} and I would like to hear from people who would really use it. Four questions, about a minute, no sign-up: ${input.link}\n\n“Too expensive” is a useful answer. Thank you!`,
  };
}

export const mailto = (o: Outreach) => `mailto:?subject=${encodeURIComponent(o.subject)}&body=${encodeURIComponent(o.email)}`;
