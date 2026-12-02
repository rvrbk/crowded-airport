import { useEffect, useState } from 'react';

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

        fetch(`/api/airport-layout?iata=${iata}`)
            .then((response) => (response.ok ? response.json() : null))
            .then((data) => {
                if (!cancelled) {
                    setLayout(data && data.available ? data : null);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setLayout(null);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [iata]);

    return layout;
}
