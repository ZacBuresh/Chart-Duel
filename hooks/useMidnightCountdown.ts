import { useEffect, useState } from 'react';

import { getLocalIsoDate } from '../services/supabase';

function computeMidnightCountdown(): { label: string; isoDate: string } {
  const now = new Date();
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0
  );
  const remainingSec = Math.max(0, Math.floor((nextMidnight.getTime() - now.getTime()) / 1000));
  const hours = Math.floor(remainingSec / 3600);
  const minutes = Math.floor((remainingSec % 3600) / 60);
  const seconds = remainingSec % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    label: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
    isoDate: getLocalIsoDate(),
  };
}

/**
 * Returns a live `HH:MM:SS` countdown until the user's next local midnight.
 * Starts as `null` during SSR/initial hydration so server and client markup match.
 */
export function useMidnightCountdown(
  enabled = true,
  onMidnightRollover?: (nextIsoDate: string) => void
): string | null {
  const [countdown, setCountdown] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let lastIsoDate: string | null = null;

    const tick = () => {
      const next = computeMidnightCountdown();
      setCountdown(next.label);
      if (lastIsoDate !== null && next.isoDate !== lastIsoDate) {
        onMidnightRollover?.(next.isoDate);
      }
      lastIsoDate = next.isoDate;
    };

    tick();
    const intervalId = setInterval(tick, 1000);
    return () => {
      clearInterval(intervalId);
    };
  }, [enabled, onMidnightRollover]);

  return countdown;
}
