import { useEffect, useState } from 'react';

/** Current time, refreshed every `everyMs` (for «онлайн» and «15 хв тому»). */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}
