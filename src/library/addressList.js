// The addresses of Budapest that come with the app, made by `npm run build-paths` (public/addresses/).
// Read only when a file gives a stop's address. Nothing is asked from any outside service.

/** One file of the list, such as 't' for the streets that start with T. */
export async function loadAddresses(name) {
  const reply = await fetch(`${import.meta.env.BASE_URL}addresses/${name}.json`);
  if (!reply.ok) throw new Error(`addresses/${name}.json: ${reply.status}`);
  return reply.json();
}
