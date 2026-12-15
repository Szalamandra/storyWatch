// Runs beside the app, so the map stays smooth while a way is calculated. router.js talks to it.
import { openRouter } from './tasks.js';

const folder = new URL(`${import.meta.env.BASE_URL}paths/`, self.location.origin);

const router = openRouter(async (name) => {
  const reply = await fetch(new URL(`${name}.json`, folder));
  if (!reply.ok) throw new Error(`Paths ${name}: ${reply.status}`);
  return reply.json();
});

self.onmessage = async ({ data: { id, task, input } }) => {
  try {
    self.postMessage({ id, result: await router[task](input) });
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
};
