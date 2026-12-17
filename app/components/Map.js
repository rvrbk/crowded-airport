"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, Pane, Polygon, Polyline, useMap, useMapEvents, Marker, Popup, Circle, CircleMarker, Tooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import PopupContents from "./PopupContents";
import { CATEGORY_SYMBOLS, getCategory, resolveCategory } from "../lib/categories.mjs";

const iconCache = {};

const iconFor = (thing) => {
    const category = getCategory(resolveCategory(thing));

    if (!iconCache[category.id]) {
        iconCache[category.id] = L.divIcon({
            className: "",
            html: `<div style="background:#6366f1;width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center"><svg width="18" height="18" viewBox="0 0 24 24" fill="#fff" fill-rule="evenodd" style="transform:rotate(45deg)"><path d="${CATEGORY_SYMBOLS[category.id]}"/></svg></div>`,
            iconSize: [34, 34],
            iconAnchor: [17, 34],
            popupAnchor: [0, -34],
        });
    }

    return iconCache[category.id];
};

const pinIcon = L.divIcon({
    className: "",
    html: '<div style="background:#ef4444;width:22px;height:22px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.5)"></div>',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
});

const handleMarkerClick = async (thing) => {
    try {
        const body = {
            thing_id: thing.id
        };

        const response = await fetch('/api/marker_clicks', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
        });
    } catch (error) {
        console.error('Error registering click:', error);
    }
};

const FlyToLocation = ({ coordinates }) => {
    const map = useMap();

    useEffect(() => {
        if (coordinates) {
            map.flyTo([coordinates.lat, coordinates.lng], coordinates.zoom, { duration: 1.2 });
        }
    }, [coordinates, map]);
  
    return null;
};

/**
 * The traveller's own position when they are not at an airport: a dot with a circle for the accuracy,
 * and the map moves to it.
 */
const UserLocation = ({ location }) => {
    const map = useMap();

    useEffect(() => {
        if (location) {
            map.flyTo([location.lat, location.lng], 10, { duration: 1.2 });
        }
    }, [location, map]);

    if (!location) {
        return null;
    }

    return (
        <>
            {location.accuracy > 0 && <Circle center={[location.lat, location.lng]} radius={location.accuracy} interactive={false} pathOptions={{ color: "#2563eb", weight: 1, fillColor: "#3b82f6", fillOpacity: 0.12 }} />}
            <CircleMarker center={[location.lat, location.lng]} radius={8} pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#2563eb", fillOpacity: 1 }}>
                <Tooltip direction="top">You are here</Tooltip>
            </CircleMarker>
        </>
    );
};

const PLANE_COLORS = { arriving: "#0d9488", departing: "#6366f1" };
const TRAIL_SAMPLE_MS = 2000;
const TRAIL_POINTS = 150;
const CORRECTION_MS = 8000;
const MAX_COAST_MS = 5 * 60 * 1000;

const planeIcon = (plane) => L.divIcon({
    className: "",
    html: `<div style="transform:rotate(${plane.track}deg);color:${PLANE_COLORS[plane.state]};filter:drop-shadow(0 1px 2px rgba(0,0,0,.45))"><svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"><path d="M12 2c.8 0 1.3.9 1.3 2v5.2l8.2 4.6v2.2l-8.2-2.4v4.6l2.2 1.7v1.6L12 20.4l-3.5 1.1v-1.6l2.2-1.7v-4.6l-8.2 2.4v-2.2l8.2-4.6V4c0-1.1.5-2 1.3-2z"/><circle class="wing-light" cx="2.9" cy="15.2" r="1.9" fill="#ef4444" stroke="none"/><circle class="wing-light wing-light-late" cx="21.1" cy="15.2" r="1.9" fill="#22c55e" stroke="none"/></svg></div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
});

/**
 * Where a plane will be after `ms` milliseconds if it keeps its heading (degrees) and ground speed (knots).
 */
const projectPosition = (plane, ms) => {
    const nauticalMiles = (plane.speed || 0) * (ms / 3600000);
    const radians = (plane.track * Math.PI) / 180;

    return [
        plane.lat + (nauticalMiles / 60) * Math.cos(radians),
        plane.lon + ((nauticalMiles / 60) * Math.sin(radians)) / Math.max(0.1, Math.cos((plane.lat * Math.PI) / 180)),
    ];
};

/**
 * Degrees of latitude and longitude a plane covers per millisecond at its current heading and speed.
 */
const velocityOf = (plane) => {
    const [lat, lon] = projectPosition(plane, 1000);

    return [(lat - plane.lat) / 1000, (lon - plane.lon) / 1000];
};

const planeLabel = (plane) => {
    const name = plane.callsign || "Aircraft";

    if (!plane.route) {
        return `${name}${plane.type ? ` · ${plane.type}` : ""} · ${plane.state}`;
    }

    const place = plane.route.city ? `${plane.route.city} (${plane.route.code})` : plane.route.code;

    return `${name}${plane.type ? ` · ${plane.type}` : ""} · ${plane.state === "departing" ? "going to" : "coming from"} ${place}`;
};

/**
 * The short text shown next to a plane: its callsign and where it is going (or coming from).
 */
const planeCaption = (plane) => {
    if (!plane.route) {
        return plane.callsign || "";
    }

    return plane.state === "departing"
        ? `${plane.callsign || ""} → ${plane.route.code}`
        : `${plane.callsign || ""} ← ${plane.route.code}`;
};

/**
 * Live aircraft near the selected airport. Markers keep moving along their heading between
 * refreshes, ease to the fresh position when one arrives, and leave a trail of the last few minutes.
 * A received position is already `age` milliseconds old, so a plane is drawn where it should be by now.
 */
const PlaneLayer = ({ aircraft }) => {
    const map = useMap();
    const planes = useRef({});

    // Zoomed far out the captions would overlap, so they are only shown from zoom 10 (hover still works).
    useMapEvents({
        zoomend: () => map.getContainer().classList.toggle("hide-plane-captions", map.getZoom() < 10),
    });

    useEffect(() => {
        const current = planes.current;
        const seen = {};

        for (const plane of aircraft || []) {
            seen[plane.id] = true;
            const entry = current[plane.id];
            const now = performance.now();
            const age = plane.age || 0;
            const velocity = velocityOf(plane);
            const expected = [plane.lat + velocity[0] * age, plane.lon + velocity[1] * age];

            if (!entry) {
                const marker = L.marker(expected, { icon: planeIcon(plane), keyboard: false, zIndexOffset: 500 }).addTo(map);
                marker.bindTooltip(planeCaption(plane), { permanent: true, direction: "right", offset: [12, 0], className: "plane-caption" });
                marker.getElement()?.setAttribute("title", planeLabel(plane));
                const trail = L.polyline([], { color: PLANE_COLORS[plane.state], weight: 2, opacity: 0.55, lineCap: "round", interactive: false }).addTo(map);
                current[plane.id] = { marker, trail, history: [expected], anchor: [plane.lat, plane.lon], velocity, start: now - age, offset: [0, 0], correctionStart: now, correctionMs: CORRECTION_MS, lastSample: now };
                continue;
            }

            const shown = entry.marker.getLatLng();
            entry.trail.setStyle({ color: PLANE_COLORS[plane.state] });
            entry.anchor = [plane.lat, plane.lon];
            entry.velocity = velocity;
            entry.start = now - age;
            // Ease from where the plane is drawn to where it really is, instead of jumping.
            entry.offset = [shown.lat - expected[0], shown.lng - expected[1]];
            entry.correctionStart = now;
            // A plane drawn ahead of where it is must not fly backwards: it is spread over long enough that
            // the plane only slows down (to no less than half speed) until reality catches up.
            const speedSquared = velocity[0] ** 2 + velocity[1] ** 2;
            const lead = speedSquared ? (entry.offset[0] * velocity[0] + entry.offset[1] * velocity[1]) / speedSquared : 0;
            entry.correctionMs = Math.max(CORRECTION_MS, 2 * lead);
            entry.marker.setIcon(planeIcon(plane));
            entry.marker.setTooltipContent(planeCaption(plane));
            entry.marker.getElement()?.setAttribute("title", planeLabel(plane));
        }

        for (const id of Object.keys(current)) {
            if (!seen[id]) {
                current[id].marker.remove();
                current[id].trail.remove();
                delete current[id];
            }
        }
    }, [aircraft, map]);

    useEffect(() => {
        let frame;

        const step = (now) => {
            for (const entry of Object.values(planes.current)) {
                const elapsed = Math.min(MAX_COAST_MS, now - entry.start);
                const remaining = Math.max(0, 1 - (now - entry.correctionStart) / entry.correctionMs);
                const position = [
                    entry.anchor[0] + entry.velocity[0] * elapsed + entry.offset[0] * remaining,
                    entry.anchor[1] + entry.velocity[1] * elapsed + entry.offset[1] * remaining,
                ];

                if (now - entry.lastSample >= TRAIL_SAMPLE_MS) {
                    entry.history.push(position);
                    entry.history = entry.history.slice(-TRAIL_POINTS);
                    entry.lastSample = now;
                }

                entry.marker.setLatLng(position);
                entry.trail.setLatLngs([...entry.history, position]);
            }

            frame = requestAnimationFrame(step);
        };

        frame = requestAnimationFrame(step);

        return () => {
            cancelAnimationFrame(frame);

            for (const entry of Object.values(planes.current)) {
                entry.marker.remove();
                entry.trail.remove();
            }

            planes.current = {};
        };
    }, [map]);

    return null;
};

const AirportLayer = ({ airports, selectedAirport, onAirportClick }) => {
    const map = useMap();
    const [zoom, setZoom] = useState(map.getZoom());

    useMapEvents({ zoomend: () => setZoom(map.getZoom()) });

    // Small dots on the world view so thousands of airports stay readable; hidden once you are inside an airport.
    if (!airports || zoom >= 15) {
        return null;
    }

    const baseRadius = zoom < 5 ? 3 : zoom < 8 ? 5 : 7;

    return airports.map((airport) => {
        const selected = selectedAirport && selectedAirport.iata === airport.iata;

        return (
            <CircleMarker
                key={airport.iata}
                center={[airport.latitude, airport.longitude]}
                radius={selected ? baseRadius + 3 : baseRadius}
                bubblingMouseEvents={false}
                pathOptions={{ color: "#ffffff", weight: zoom < 5 ? 1 : 2, fillColor: selected ? "#4338ca" : "#6366f1", fillOpacity: 0.85 }}
                eventHandlers={{ click: () => onAirportClick(airport) }}
            >
                <Tooltip direction="top">{airport.name} ({airport.iata})</Tooltip>
            </CircleMarker>
        );
    });
};

const PinPicker = ({ pinMode, onPick }) => {
    const map = useMap();

    useEffect(() => {
        map.getContainer().style.cursor = pinMode ? "crosshair" : "";
    }, [pinMode, map]);

    useMapEvents({
        click: (event) => {
            if (pinMode) {
                onPick({ lat: event.latlng.lat, lng: event.latlng.lng });
            }
        },
    });

    return null;
};

/**
 * The selected airport drawn on top of the map: a soft indigo wash over its grounds, with runways, taxiways,
 * aprons and terminals in shades of the same indigo so it stands out without darkening the surroundings.
 */
const AirportOverlay = ({ layout }) => {
    const map = useMap();
    const [zoom, setZoom] = useState(map.getZoom());
    // The map draws on canvas for speed (thousands of airport dots), but the few shapes of one airport are
    // drawn as SVG: the canvas renderer did not redraw them correctly after zooming inside custom panes.
    const featureRenderer = useMemo(() => L.svg({ pane: "airport-features" }), []);

    useMapEvents({ zoomend: () => setZoom(map.getZoom()) });

    if (!layout) {
        return null;
    }

    const runwayWeight = Math.min(16, Math.max(3, (zoom - 9) * 1.8));
    const taxiwayWeight = Math.max(1, runwayWeight / 3);
    // Terminals are solid from afar but turn see-through when zoomed in, so the shops and gates inside stay readable.
    const terminalFill = zoom >= 16 ? 0.12 : zoom >= 14 ? 0.35 : 0.75;

    return (
        <>
            <Pane name="airport-features" style={{ zIndex: 390 }}>
                {layout.boundary.map((ring, index) => (
                    <Polygon key={`boundary-${index}`} positions={ring} interactive={false} pathOptions={{ renderer: featureRenderer, color: "#a5b4fc", weight: 1.5, fillColor: "#6366f1", fillOpacity: 0.07 }} />
                ))}
                {layout.aprons.map((ring, index) => (
                    <Polygon key={`apron-${index}`} positions={ring} interactive={false} pathOptions={{ renderer: featureRenderer, stroke: false, fillColor: "#c7d2fe", fillOpacity: 0.6 }} />
                ))}
                {zoom >= 12 && layout.taxiways.map((line, index) => (
                    <Polyline key={`taxiway-${index}`} positions={line} interactive={false} pathOptions={{ renderer: featureRenderer, color: "#a5b4fc", weight: taxiwayWeight, lineCap: "round" }} />
                ))}
                {layout.runways.map((runway, index) => (
                    <Polyline key={`runway-${index}`} positions={runway.points} pathOptions={{ renderer: featureRenderer, color: "#6366f1", weight: runwayWeight, lineCap: "round" }}>
                        {runway.ref && zoom >= 12 && <Tooltip permanent direction="center" className="runway-label">{runway.ref}</Tooltip>}
                    </Polyline>
                ))}
                {layout.terminals.map((terminal, index) => (
                    <Polygon key={`terminal-${index}`} positions={terminal.points} pathOptions={{ renderer: featureRenderer, color: "#ea580c", weight: 1.5, fillColor: "#fdba74", fillOpacity: terminalFill }}>
                        {terminal.name && <Tooltip sticky>{terminal.name}</Tooltip>}
                    </Polygon>
                ))}
            </Pane>
        </>
    );
};

const Map = ({coordinates, selectedThing, similarThings, appleDevice, setLoading, setMessage, pinMode, onPick, pinLocation, airports, selectedAirport, onAirportClick, aircraft, layout, userLocation}) => {
    const selectedMarker = useRef(null);

    useEffect(() => {
        if (!selectedThing) {
            return;
        }

        const timer = setTimeout(() => selectedMarker.current?.openPopup(), 1400);

        return () => clearTimeout(timer);
    }, [selectedThing]);

    return (
        <MapContainer center={[1.37, 32.29]} zoom={6} preferCanvas className="h-full w-full absolute inset-0 z-0">
            <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}" maxNativeZoom={16} maxZoom={19} attribution='Tiles &copy; Esri &mdash; Esri, HERE, Garmin, OpenStreetMap contributors' />
            <AirportOverlay layout={layout} />
            <FlyToLocation coordinates={coordinates} />
            <AirportLayer airports={airports} selectedAirport={selectedAirport} onAirportClick={onAirportClick} />
            <PlaneLayer aircraft={aircraft} />
            <UserLocation location={userLocation} />
            <PinPicker pinMode={pinMode} onPick={onPick} />
            {pinLocation && <Marker position={[pinLocation.lat, pinLocation.lng]} icon={pinIcon} />}
            {coordinates && selectedThing && (
                <Marker 
                    ref={selectedMarker}
                    eventHandlers={{
                        click: () => handleMarkerClick(selectedThing)
                    }}
                    position={[coordinates.lat, coordinates.lng]} 
                    icon={iconFor(selectedThing)}
                >
                    <Popup minWidth={250} maxWidth={290}>
                        <PopupContents 
                            thing={selectedThing} 
                            appleDevice={appleDevice}
                            setLoading={setLoading}
                            setMessage={setMessage} 
                        />
                    </Popup>
                </Marker>
            )}
            {similarThings && similarThings.filter((thing) => !selectedThing || thing.id !== selectedThing.id).map((thing) => (
                <Marker
                    eventHandlers={{
                        click: () => handleMarkerClick(thing)
                    }} 
                    key={thing.id} 
                    position={[thing.latitude, thing.longitude]} 
                    icon={iconFor(thing)}
                >
                    <Popup minWidth={250} maxWidth={290}>
                        <PopupContents 
                            thing={thing}   
                            appleDevice={appleDevice}
                            setLoading={setLoading}
                            setMessage={setMessage} 
                        />
                    </Popup>
                </Marker>
            ))}
        </MapContainer>
    );
};

export default Map;
