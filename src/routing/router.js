// The app's side of worker.js. Everything is calculated on this device with the path data of the app.
let worker = null;
let lastId = 0;
const waiting = new Map();

function start() {
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data: { id, result, error } }) => {
    const { resolve, reject } = waiting.get(id);
    waiting.delete(id);
    if (error) reject(new Error(error));
    else resolve(result);
  };
  worker.onerror = (event) => {
    for (const { reject } of waiting.values()) reject(new Error(event.message || 'The worker did not start.'));
    waiting.clear();
    worker.terminate();
    worker = null;
  };
}

function ask(task, input) {
  return new Promise((resolve, reject) => {
    if (!worker) start();
    lastId += 1;
    waiting.set(lastId, { resolve, reject });
    worker.postMessage({ id: lastId, task, input });
  });
}

/** See tasks.js for what goes in and comes out. */
export const askRoute = (input) => ask('route', input);
export const askPlan = (input) => ask('plan', input);

/** The date of the path data. */
export async function pathsDate() {
  const reply = await fetch(`${import.meta.env.BASE_URL}paths/index.json`);
  return (await reply.json()).date;
}
