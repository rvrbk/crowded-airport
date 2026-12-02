"use client";

import { useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, GeoJSON, useMap, useMapEvents, Marker, Popup } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import PopupContents from "./PopupContents";
import { getCategory, resolveCategory } from "../lib/categories.mjs";

const iconCache = {};

const iconFor = (thing) => {
    const category = getCategory(resolveCategory(thing));

    if (!iconCache[category.id]) {
        iconCache[category.id] = L.divIcon({
            className: "",
            html: `<div style="background:${category.color};width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center"><span style="transform:rotate(45deg);font-size:16px;line-height:1">${category.emoji}</span></div>`,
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

let countriesPromise = null;
const loadCountries = () => {
    if (!countriesPromise) {
        countriesPromise = fetch("/countries.json").then((r) => r.json()).catch(() => null);
    }
    return countriesPromise;
};

const inRing = (lng, lat, ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
};

const inPolygon = (lng, lat, rings) =>
    inRing(lng, lat, rings[0]) && !rings.slice(1).some((hole) => inRing(lng, lat, hole));

const containsPoint = (geometry, lng, lat) =>
    geometry.type === "Polygon"
        ? inPolygon(lng, lat, geometry.coordinates)
        : geometry.coordinates.some((poly) => inPolygon(lng, lat, poly));

const CountryHighlight = ({ coordinates }) => {
    const [feature, setFeature] = useState(null);

    useEffect(() => {
        let cancelled = false;
        if (!coordinates) {
            setFeature(null);
            return;
        }
        loadCountries().then((data) => {
            if (cancelled || !data) return;
            setFeature(data.features.find((f) => containsPoint(f.geometry, coordinates.lng, coordinates.lat)) || null);
        });
        return () => { cancelled = true; };
    }, [coordinates]);

    if (!feature) return null;

    return (
        <GeoJSON
            key={feature.properties.name}
            data={feature}
            interactive={false}
            style={{ color: "#818cf8", weight: 2, fillColor: "#6366f1", fillOpacity: 0.35 }}
        />
    );
};

const Map = ({coordinates, selectedThing, similarThings, appleDevice, setLoading, setMessage, pinMode, onPick, pinLocation}) => {
    const selectedMarker = useRef(null);

    useEffect(() => {
        if (!selectedThing) {
            return;
        }

        const timer = setTimeout(() => selectedMarker.current?.openPopup(), 1400);

        return () => clearTimeout(timer);
    }, [selectedThing]);

    return (
        <MapContainer center={[37, -50]} zoom={3} className="h-full w-full absolute inset-0 z-0">
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
            <CountryHighlight coordinates={coordinates} />
            <FlyToLocation coordinates={coordinates} />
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
                    <Popup>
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
                    <Popup>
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
