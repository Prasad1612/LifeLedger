// Question routing: does each question pick the right tab's data, and no data for general questions?
const { test, expect } = require('./chat-helpers');

const CASES = {                    // question -> tab whose data is needed (null = no personal data)
  'how much did I spend on food': 'money', 'what is my net balance this month': 'money', 'how much money did I earn': 'money',
  'indha maasam evlo selavu': 'money', 'which habits am I missing': 'habits', 'how are my goals going': 'goals',
  'what tasks are pending today': 'daily', 'what should I do tomorrow': 'daily', 'any overdue work': 'daily',
  'why am I losing trades': 'journal', 'what is my win rate': 'journal', 'my trading profit and loss this week': 'journal',
  'am I overtrading': 'journal', 'which trade am I losing': 'journal', 'which strategy works best': 'trading', 'what did I learn about gaps': 'learning',
  'show my weaknesses': 'strengths', 'what is in my watchlist': 'watchlist', 'is my pre market plan ready': 'marketplan',
  'what are my psychology rules': 'psychology', 'how is my checklist today': 'checklists',
  'what did I save about bank nifty in market notes': 'knowledge',
  'what is a stop loss': null, 'how do I avoid FOMO': null, 'hello how are you': null,
};

for (const [question, tab] of Object.entries(CASES)) {
  test(`routing: ${question}`, async ({ chat }) => {
    await chat.open({ classify: true });
    const k = await chat.page.evaluate(q => window.__classify(q), question);
    if (tab === null) expect(k.data).toBe(false);
    else expect([k.data, k.tab]).toEqual([true, tab]);
  });
}
