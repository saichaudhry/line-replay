// Team logos from ESPN's public CDN (the same source as the scoreboard). Drafted by Claude.
// Kalshi and ESPN use the same team codes except these two (checked all 32 on 2026-12-02).
const TO_ESPN = { WAS: 'wsh', JAC: 'jax' };

/** Kalshi team code -> a 64px logo URL (ESPN's resizer serves ~3 KB instead of the 40 KB original). */
export function logoUrl(code) {
  if (!code || !/^[A-Z]{2,3}$/.test(code)) return null;
  const espn = TO_ESPN[code] || code.toLowerCase();
  return `https://a.espncdn.com/combiner/i?img=/i/teamlogos/nfl/500/${espn}.png&h=64&w=64`;
}
