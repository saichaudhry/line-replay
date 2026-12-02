import { useState } from 'react';
import { logoUrl } from '../lib/teams.js';

/** Team logo; renders nothing if the code is unknown or the image fails to load. */
export default function Logo({ code, size = 20 }) {
  const [failed, setFailed] = useState(false);
  const src = logoUrl(code);
  if (!src || failed) return null;
  return <img className="logo" src={src} alt="" width={size} height={size} loading="lazy" onError={() => setFailed(true)} />;
}
