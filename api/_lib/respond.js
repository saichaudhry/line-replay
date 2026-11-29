import { KalshiError } from './kalshi.js';

/** Run fn, return JSON with CDN caching on success, or a JSON error the UI can show. */
export async function respond(fn, cacheSeconds) {
  try {
    const body = await fn();
    return Response.json(body, {
      headers: { 'cache-control': `public, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 5}` },
    });
  } catch (err) {
    const status = err instanceof KalshiError ? err.status : 500;
    if (status === 500) console.error(err);
    return Response.json({ error: status === 500 ? 'Unexpected server error' : err.message }, { status });
  }
}
