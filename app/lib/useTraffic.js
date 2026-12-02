import { useEffect, useState } from 'react';

const REFRESH_MS = 30 * 1000;

/**
 * Live traffic for the selected airport, refreshed while the tab is visible.
 * Returns null while loading or when no live data is available.
 */
export function useTraffic(iata) {
    const [traffic, setTraffic] = useState(null);

    useEffect(() => {
        setTraffic(null);

        if (!iata) {
            return;
        }

        let cancelled = false;

        const load = async () => {
            if (document.hidden) {
                return;
            }

            try {
                const response = await fetch(`/api/traffic?iata=${iata}`);
                const data = response.ok ? await response.json() : null;

                if (!cancelled && response.ok) {
                    const next = data && data.available ? data : null;

                    // The server caches for 30 seconds, so a poll can return what we already have.
                    setTraffic((previous) => (previous && next && previous.updatedAt === next.updatedAt ? previous : next));
                }
            } catch (error) {
                // Keep showing the last known planes; they keep flying until fresh data arrives.
            }
        };

        load();
        const timer = setInterval(load, REFRESH_MS);

        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [iata]);

    return traffic;
}
