export const intro = {
  title: 'Goldilocks',
  tagline: 'Know what price your buyers will accept, before you announce it.',

  what: {
    heading: 'What Goldilocks does',
    body: 'Goldilocks asks your buyers four price questions and shows the range they accept. You can then try prices and features on a simulated market, and turn the result into a written recommendation with a test plan.',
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
      'Open the Pro plan pricing study and read the range buyers accept.',
      "Change a plan's price and features in the Packaging lab and see how simulated revenue changes.",
      'Save what you tried as a scenario, compare it with today and generate the memo.',
    ],
  },

  demo: {
    heading: 'What is in the sample workspace',
    body: "The sample workspace shows an invented company called Tidepool. Its survey answers and its market are simulated, so the numbers show how the method works and prove nothing about a real market. Your own studies never mix with them. Without an account, your work stays in this browser.",
  },

  cta: 'Open the sample workspace',
  skip: 'Skip',
  reopenHint: 'Reopen this anytime at /tour, or from Show the welcome in the user menu.',
};

/** The longer explanation, shown on /tour only. */
export const tourDetail = {
  compare: {
    heading: 'Compared with a spreadsheet',
    rows: [
      ['Where the price comes from', 'Competitor pages and a guess.', 'What your buyers say is too cheap and too expensive.'],
      ['Seeing the trade-off', 'A tab of guesses nobody updates.', 'Try a price and see simulated revenue and customers.'],
      ['Getting agreement', 'A slide with a number and no source.', 'A memo that shows where its numbers came from.'],
      ['Before you roll it out', 'Hope.', 'A price test plan with a sample size.'],
    ] as [string, string, string][],
  },
  proof: {
    heading: 'Every number shows how it was calculated',
    items: [
      ['Curves you can check', 'The four curves behind the result are one click away.'],
      ['Extreme answers are counted', 'Answers far from everyone else’s are left out and counted. One switch puts them back.'],
      ['No price from too few answers', 'Below 50 answers you see the curves, but Goldilocks does not recommend a price.'],
      ['A test plan with a sample size', 'The memo works out how many trials a price test needs, and about how many weeks that takes.'],
      ['Sample data stays separate', 'Simulated answers are labeled, and they can never join a study of your own.'],
      ['Your data stays yours', 'Bring answers from any survey tool as a CSV, and export yours at any time.'],
    ] as [string, string][],
  },
};
