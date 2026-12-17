import { useMemo, useState } from 'react';
import Select from 'react-select';
import haversine from 'haversine-distance';
import CheckIn from './CheckIn';
import Games from './Games';
import Reviews from './Reviews';
import { CATEGORIES, CATEGORY_SYMBOLS, getCategory, resolveCategory } from '../lib/categories.mjs';

const formatDistance = (meters) => meters < 1000 ? `${Math.round(meters / 10) * 10} m` : `${(meters / 1000).toFixed(1)} km`;

const CategorySymbol = ({ category, className }) => (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" className={`${className} shrink-0`}>
        <path d={CATEGORY_SYMBOLS[category.id]} />
    </svg>
);

export default function ThingSearch({ selectedThing, things, handleThingChange, setActiveForm, currentLocation, traffic, onWatchPlanes, selectedAirport }) {
    const [activeCategory, setActiveCategory] = useState(null);

    const options = useMemo(() => {
        const withExtras = things.map((thing) => ({
            ...thing,
            category: resolveCategory(thing),
            distance: currentLocation
                ? haversine({ latitude: currentLocation.lat, longitude: currentLocation.lng }, { latitude: thing.latitude, longitude: thing.longitude })
                : null,
        }));

        return currentLocation ? withExtras.sort((a, b) => a.distance - b.distance) : withExtras;
    }, [things, currentLocation]);

    const presentCategories = CATEGORIES.filter((category) => options.some((option) => option.category === category.id));
    const visibleOptions = activeCategory ? options.filter((option) => option.category === activeCategory) : options;

    return (<>
        {presentCategories.length > 1 && (
            <div className="grid grid-cols-4 gap-1 mb-3 rounded-2xl bg-white/95 p-2 shadow-xl" role="group" aria-label="Filter by category">
                {presentCategories.map((category) => {
                    const active = activeCategory === category.id;

                    return (
                        <button
                            key={category.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setActiveCategory(active ? null : category.id)}
                            className={`${active ? 'bg-indigo-100 text-indigo-700 font-semibold' : 'text-gray-600 hover:bg-indigo-50'} flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] leading-tight focus:outline-none focus:ring-2 focus:ring-indigo-500`}
                        >
                            <CategorySymbol category={category} className="h-6 w-6 text-indigo-500" />
                            {category.label}
                        </button>
                    );
                })}
            </div>
        )}
        <Select 
            id="thingSelect"
            value={selectedThing}
            options={visibleOptions} 
            isSearchable
            menuPlacement="auto"
            menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
            styles={{ menuPortal: (base) => ({ ...base, zIndex: 9999 }) }} 
            onChange={handleThingChange}
            placeholder="What are you looking for?" 
            noOptionsMessage={() => 'Nothing here yet. Be the first to add something!'}
            className="w-full shadow-xl mb-3 border color-black border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" 
            getOptionLabel={(option) => `${option.thing} ${getCategory(option.category).label}`} 
            getOptionValue={(option) => option.id}
            formatOptionLabel={(option) => (
                <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                        <CategorySymbol category={getCategory(option.category)} className="h-4 w-4 text-indigo-500" />
                        {option.thing}
                    </span>
                    {option.distance !== null && option.distance !== undefined && <span className="text-xs text-gray-500 ml-2">{formatDistance(option.distance)}</span>}
                </div>
            )}
        />
        {options.length === 0 && (
            <p className="text-center text-sm text-gray-700 bg-white/90 rounded-md shadow p-2 mb-3">
                Nobody has added anything for this airport yet. If you know where something is, add it below!
            </p>
        )}
        {traffic && (
            <p className="text-center text-xs text-gray-700 bg-white/90 rounded-md shadow p-2 mb-3" title="Live aircraft within about 15 nautical miles, from adsb.lol (ODbL)">
                {traffic.arriving + traffic.departing + traffic.onGround === 0
                    ? 'No live traffic seen right now'
                    : <>✈ <span className="text-teal-700">{traffic.arriving} arriving</span> · <span className="text-indigo-600">{traffic.departing} departing</span> · {traffic.onGround} on the ground</>}
                {traffic.arriving + traffic.departing > 0 && (
                    <button type="button" onClick={onWatchPlanes} className="block mx-auto mt-1 text-indigo-600 underline hover:text-indigo-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded">Watch the planes</button>
                )}
                <span className="block text-[10px] text-gray-400">Live traffic via adsb.lol</span>
            </p>
        )}
        <button name="add" onClick={() => setActiveForm('add-thing')} className="w-full mb-3 shadow-xl px-4 py-2 bg-indigo-500 text-white rounded-md shadow hover:bg-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500">I know where something is</button>
        {selectedAirport && <CheckIn key={`check-in-${selectedAirport.iata}`} selectedAirport={selectedAirport} />}
        {selectedAirport && <Games key={`games-${selectedAirport.iata}`} selectedAirport={selectedAirport} />}
        {selectedAirport && <Reviews key={`reviews-${selectedAirport.iata}`} selectedAirport={selectedAirport} />}
    </>);
}
