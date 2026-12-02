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

                if (!cancelled) {
                    setTraffic(data && data.available ? data : null);
                }
            } catch (error) {
                if (!cancelled) {
                    setTraffic(null);
                }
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
