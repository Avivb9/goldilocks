export const intro = {
  tagline: 'Know what price your buyers will accept, before you announce it.',

  what: {
    heading: 'What Goldilocks does',
    body: 'Goldilocks asks your buyers four price questions and shows the range they accept. You can then try packages, and share a one-page recommendation with the price, the reason, the risk and how to test it.',
  },

  audience: {
    heading: "Who it's for",
    body: 'Product marketers at B2B SaaS companies who have to recommend a price without a research budget, and need to show how they got the number.',
  },

  problem: {
    heading: 'The problem',
    body: 'Many prices are decided in a meeting, with a spreadsheet and a guess. When someone asks why, there is nothing to show them.',
  },

  steps: {
    heading: 'How it works',
    items: [
      'Ask. Name the product, send the survey link, or upload answers you already have.',
      'Range. Read the lowest and highest price buyers accept, and the one the fewest object to.',
      'Packages. Optional. Try other prices and plans on the buyers who answered, and keep the options worth comparing.',
      'Recommendation. Share one page with the price, the reason, the risk and a price test.',
    ],
  },

  demo: {
    heading: 'What is in the example',
    body: "The example shows an invented company called Tidepool. Its survey answers are simulated, so the numbers show how the method works and prove nothing about a real market. Your own projects never mix with them. Without an account, your work stays in this browser.",
  },

  cta: 'See the example',
  skip: 'Skip',
};

/** The longer explanation, shown on /tour only. */
export const tourDetail = {
  compare: {
    heading: 'Compared with a spreadsheet',
    rows: [
      ['Where the price comes from', 'Competitor pages and a guess.', 'What your buyers say is too cheap and too expensive.'],
      ['Seeing the trade-off', 'A tab of guesses nobody updates.', 'Try a price and see whether revenue goes up or down, and who stops buying.'],
      ['Getting agreement', 'A slide with a number and no source.', 'One page where every number shows where it came from.'],
      ['Before you roll it out', 'Hope.', 'A price test plan with a sample size.'],
    ] as [string, string, string][],
  },
  proof: {
    heading: 'Every number shows how it was calculated',
    items: [
      ['Curves you can check', 'The four curves behind the result are one click away.'],
      ['Extreme answers are counted', 'Answers far from everyone else’s are left out and counted. One switch puts them back.'],
      ['No price from too few answers', 'Below 50 answers you see the curves, but Goldilocks does not recommend a price.'],
      ['A test plan with a sample size', 'The recommendation works out how many buyers a price test needs, and about how many weeks that takes.'],
      ['Sample data stays separate', 'Simulated answers are labeled, and they can never join a project of your own.'],
      ['Your data stays yours', 'Bring answers from any survey tool as a CSV, and export yours at any time.'],
    ] as [string, string][],
  },
};
