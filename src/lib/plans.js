/*
 * The plans, in one place: the homepage and the plans popup both read from here.
 * Who has which plan is kept in the database (see "Plans" in supabase-schema.sql).
 */

/** How many clothes each plan holds. The database enforces the same numbers. */
export const CLOTHES_LIMIT = { free: 10, basic: 50, pro: Infinity, family: Infinity };
export const clothesLimit = (planId) => CLOTHES_LIMIT[planId] ?? CLOTHES_LIMIT.free;

/** Plans that find outfits for you, with or without AI. */
export const hasFinder = (planId) => planId === 'pro' || planId === 'family';

export const PLAN_NAMES = { free: 'Free', basic: 'Basic', pro: 'Pro', family: 'Family' };

export const PLANS = [
  {
    id: 'basic',
    name: 'Basic',
    monthly: 7,
    yearly: 7, // no yearly discount
    people: 1,
    description: 'Keep your clothes in one place and put outfits together yourself.',
    features: [
      { text: `Up to ${CLOTHES_LIMIT.basic} clothes saved to your account` },
      { text: 'Make your own outfits' },
      { text: 'Try outfits on a mannequin' },
      { text: 'See what you wore each day' },
    ],
    without: 'Doesn’t find outfits for you',
  },
  {
    id: 'pro',
    name: 'Pro',
    badge: 'Best value',
    monthly: 9.99,
    yearly: 8.99,
    people: 1,
    highlight: true,
    description: 'For one person. Outfits are found for you, from your own clothes.',
    features: [
      { text: 'Everything in Basic' },
      { text: 'Unlimited clothes' },
      { text: 'Find My Outfit for any occasion and season' },
      { text: 'AI stylist picks from your clothes', soon: true },
      { text: 'AI fills in details from a photo', soon: true },
    ],
  },
  {
    id: 'family',
    name: 'Family',
    badge: 'Up to 5 people',
    monthly: 29.99,
    yearly: 26.99,
    people: 5,
    notYet: true, // can't be bought until inviting people is built
    description: 'Pro for the whole family, with one bill.',
    features: [
      { text: 'Everything in Pro for each person', soon: true },
      { text: 'A private wardrobe for each person', soon: true },
      { text: 'Invite 2 to 5 people to your plan', soon: true },
    ],
  },
];

export const planById = (id) => PLANS.find((p) => p.id === id) || PLANS[1];

/** 7 -> "$7", 9.99 -> "$9.99" */
export const money = (n) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** What one month costs with this billing choice. */
export const monthlyPrice = (plan, cycle) => (cycle === 'yearly' ? plan.yearly : plan.monthly);

/** "Billed monthly" or the yearly total. Basic has no yearly price, so it stays monthly. */
export const billingNote = (plan, cycle) =>
  cycle === 'yearly' && plan.yearly < plan.monthly ? `${money(Math.round(plan.yearly * 1200) / 100)} billed once a year` : 'Billed monthly';

/** Opens the plans popup. onContinue runs when the person carries on without paying. */
export function openPlans({ reason = 'browse', plan = 'pro', cycle = 'monthly', people = 5, onContinue } = {}) {
  window.dispatchEvent(new CustomEvent('capsul_open_plans', { detail: { reason, plan, cycle, people, onContinue } }));
}

/** Shows the plans before a paid feature, once per visit, then carries on. */
export function plansFirst(reason, then) {
  const key = `capsul_plans_seen_${reason}`;
  try {
    if (sessionStorage.getItem(key)) {
      then();
      return;
    }
  } catch {
    // Private mode: the popup is simply shown each time
  }
  openPlans({
    reason,
    onContinue: () => {
      try {
        sessionStorage.setItem(key, '1');
      } catch {
        // Not remembered
      }
      then();
    },
  });
}
