// The choices of the planner, kept on this device like the theme. The start is not kept: it is chosen
// on the map each time. Backups do not carry these.

export const PLAN_SETTINGS_KEY = 'storywatch.planSettings';

export const AMOUNTS = { minutes: [30, 45, 60, 90, 120], meters: [2000, 3000, 4000, 5000, 6000] };
export const CATEGORIES = ['residential', 'church', 'public', 'square', 'park', 'monument'];
// Kinds added later, with the kind they used to be part of: choices saved before parks existed
// keep parks when they kept squares, as parks were squares then.
const SPLIT_FROM = { park: 'square' };
const BEFORE_PARKS = ['residential', 'church', 'public', 'square', 'monument'];

const DEFAULTS = { budget: 'minutes-60', loop: true, categories: CATEGORIES, avoidSteps: false, drafts: false };
const BUDGETS = Object.entries(AMOUNTS).flatMap(([name, amounts]) => amounts.map((amount) => `${name}-${amount}`));

/** "minutes-60" → { minutes: 60 } */
export const budgetOf = (value) => {
  const [name, amount] = value.split('-');
  return { [name]: Number(amount) };
};

/** The form of the planner, with the remembered choices. Anything stored that is not valid is left out. */
export function loadPlanSettings(storage) {
  let stored = {};
  try {
    stored = JSON.parse(storage.getItem(PLAN_SETTINGS_KEY)) ?? {};
  } catch {
    // An unreadable value counts as none.
  }
  const settings = { ...DEFAULTS };
  if (BUDGETS.includes(stored.budget)) settings.budget = stored.budget;
  if (Array.isArray(stored.categories)) {
    const offered = Array.isArray(stored.offered) ? stored.offered : BEFORE_PARKS;
    const kept = (one) => stored.categories.includes(one);
    settings.categories = CATEGORIES.filter((one) => (offered.includes(one) ? kept(one) : !SPLIT_FROM[one] || kept(SPLIT_FROM[one])));
  }
  for (const name of ['loop', 'avoidSteps', 'drafts']) if (typeof stored[name] === 'boolean') settings[name] = stored[name];
  return { start: null, ...settings };
}

export function savePlanSettings(storage, { budget, loop, categories, avoidSteps, drafts }) {
  try {
    // `offered`: the kinds there were to choose from, so a kind added later is not taken as unticked.
    storage.setItem(PLAN_SETTINGS_KEY, JSON.stringify({ budget, loop, categories, offered: CATEGORIES, avoidSteps, drafts }));
  } catch (error) {
    console.warn('The choices of the planner cannot be kept.', error); // the form still works
  }
}
