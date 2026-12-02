import { useEffect, useState } from 'react';

const RETRY_MS = 6000;
const MAX_ATTEMPTS = 20;

/**
 * The runways, terminals and boundary of the selected airport, or null while loading / unavailable.
 */
export function useAirportLayout(iata) {
    const [layout, setLayout] = useState(null);

    useEffect(() => {
        setLayout(null);

        if (!iata) {
            return;
        }

        let cancelled = false;
        let timer;
        let attempts = 0;

        const load = () => {
            fetch(`/api/airport-layout?iata=${iata}`)
                .then((response) => (response.ok ? response.json() : null))
                .then((data) => {
                    if (cancelled) {
                        return;
                    }

                    if (data && data.available) {
                        setLayout(data);
                    } else if (data && data.pending && ++attempts < MAX_ATTEMPTS) {
                        timer = setTimeout(load, RETRY_MS);
                    }
                })
                .catch(() => {});
        };

        load();

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [iata]);

    return layout;
}
