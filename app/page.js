"use client";

import { useState, useEffect, useRef } from 'react';
import { ArrowLeftIcon, ChevronDownIcon, MagnifyingGlassIcon } from '@heroicons/react/24/solid';
import haversine from 'haversine-distance';
import dynamic from 'next/dynamic'
import AirportSearch from './components/AirportSearch';
import ThingSearch from './components/ThingSearch';
import AddThing from './components/AddThing';
import Logo from './components/Logo';
import { useTraffic } from './lib/useTraffic';
import { useAirportLayout } from './lib/useAirportLayout';

const Map = dynamic(() => import('./components/Map'), { ssr: false });

export default function Home() {
    const [airports, setAirports] = useState([]);
    const [things, setThings] = useState([]);
    const [similarThings, setSimilarThings] = useState([]);
    const [coordinates, setCoordinates] = useState(null);
    const [selectedAirport, setSelectedAirport] = useState(null);
    const [selectedThing, setSelectedThing] = useState(null);
    const [activeForm, setActiveForm] = useState('airport-search');
    const [currentLocation, setCurrentLocation] = useState(null);
    // Where "Where am I" found the traveller when no airport is near, shown as a dot on the map.
    const [userLocation, setUserLocation] = useState(null);
    const [message, setMessage] = useState(null);
    const [loading, setLoading] = useState(false);
    const [airportsLoading, setAirportsLoading] = useState(true);
    const [moreAirportsLoading, setMoreAirportsLoading] = useState(true);
    const [appleDevice, isAppleDevice] = useState(false);
    const [isFirstVisit, setIsFirstVisit] = useState(false);
    const [showPopup, setShowPopup] = useState(false);
    const [popupContents, setPopupContents] = useState(null);
    const [pinMode, setPinMode] = useState(false);
    const [panelHidden, setPanelHidden] = useState(false);
    // An open result already keeps the panel out of the way, apart from its messages.
    const isPanelHidden = panelHidden && activeForm !== 'thing';
    const popupButton = useRef(null);
    const traffic = useTraffic(selectedAirport ? selectedAirport.iata : null);
    const { layout: airportLayout, loading: layoutLoading } = useAirportLayout(selectedAirport ? selectedAirport.iata : null);
    
    
    const handleWhereAmIClick = () => {
        if (typeof window === 'undefined' || !navigator.geolocation) {
            console.warn("Geolocation is not supported by your browser");
        } else {
            setLoading(true);
            
            navigator.geolocation.getCurrentPosition((position) => {
                setLoading(false);

                const isProduction = process.env.NEXT_PUBLIC_ENVIRONMENT === 'production';
                let atAirport = null;
                let nearest = Infinity;
                let closest = null;
                let closestMeters = Infinity;

                airports.forEach((airport) => {
                    const distanceInMeters = haversine(position.coords, { lat: airport.latitude, lng: airport.longitude });
                    const distanceInMiles = distanceInMeters / 1609.34;

                    if (distanceInMeters < closestMeters) {
                        closestMeters = distanceInMeters;
                        closest = airport;
                    }

                    // 8 miles is the size of Atlanta airport, one of the biggest airports in the world
                    if ((!isProduction || distanceInMiles <= 8) && distanceInMiles < nearest) {
                        nearest = distanceInMiles;
                        atAirport = airport;
                    }
                });

                if (atAirport) {
                    setUserLocation(null);
                    setCurrentLocation({
                        lat: position.coords.latitude,
                        lng: position.coords.longitude,
                    });
                    handleAirportChange(atAirport);
                }

                if (atAirport) {
                    setMessage({
                        type: 'success',
                        message: `You're at ${atAirport.name}!`
                    });
                }
                else {
                    setUserLocation({
                        lat: position.coords.latitude,
                        lng: position.coords.longitude,
                        accuracy: position.coords.accuracy,
                    });

                    const nearestText = closest
                        ? `. The nearest airport in the list is ${closest.name}, ${closestMeters < 1000 ? `${Math.round(closestMeters)} m` : `${Math.round(closestMeters / 1000)} km`} away`
                        : '';

                    setMessage({
                        type: 'info',
                        message: `You don't appear to be at an airport. Your location is shown on the map${nearestText}, or select an airport from the list below`
                    });
                }
            }, (error) => {
                console.warn(error);
                setLoading(false);
                setMessage({
                    type: 'error',
                    message: error.code === 1
                        ? 'Location access is blocked. Allow it in your browser settings, or pick an airport from the list.'
                        : 'Could not find your location. Pick an airport from the list instead.'
                });
            });
        }
    }  

    const handleSurpriseClick = async () => {
        setLoading(true);

        try {
            const response = await fetch(`/api/surprise${selectedAirport ? `?exclude=${selectedAirport.iata}` : ''}`);
            const { iata } = response.ok ? await response.json() : {};
            const airport = airports.find((candidate) => candidate.iata === iata);

            if (airport) {
                handleAirportChange(airport);
                setMessage({ type: 'success', message: `Surprise! Welcome to ${airport.name}.` });
            } else {
                setMessage({ type: 'error', message: 'Could not find a surprise right now. Please try again.' });
            }
        } catch (error) {
            console.error('Error getting a surprise:', error);
            setMessage({ type: 'error', message: 'Could not find a surprise right now. Please try again.' });
        }

        setLoading(false);
    };

    const fillThingsByAirport = async (airport) => {
        const { iata } = airport;
        
        try {
            const response = await fetch(`/api/thing?iata=${iata}`, {
                method: 'GET',
                headers: { 
                    'Content-Type': 'application/json',
                },
            });
        
            if (response.ok) {
                const data = await response.json();
                setThings(data);
            } else {
                setMessage({
                    type: 'error',
                    message: 'Could not load the data. Check your connection and try again.'
                });
            } 
        } catch (error) {
            console.error('Error getting things:', error);
            setMessage({
                type: 'error',
                message: 'Could not load the data. Check your connection and try again.'
            });
        }
    }

    const handleAirportChange = (airport) => {
        setMessage(null);
        setSelectedAirport(airport);
        setSelectedThing(null);
        setSimilarThings([]);
        setPinMode(false);
        setActiveForm('thing-search');
        setCoordinates({
            lat: airport.latitude,
            lng: airport.longitude,
            zoom: 16
        });
    }

    const handleThingChange = async (thing) => {
        setSelectedThing(thing);

        try {
            const response = await fetch(`/api/thing?thing=${thing.thing}&iata=${selectedAirport.iata}`, {
                method: 'GET',
                headers: { 
                    'Content-Type': 'application/json',
                },
            });
        
            if (response.ok) {
                const data = await response.json();
                setSimilarThings(data);
            } else {
                setMessage({
                    type: 'error',
                    message: 'Could not load the data. Check your connection and try again.'
                });
            } 
        } catch (error) {
            console.error('Error getting things:', error);
            setMessage({
                type: 'error',
                message: 'Could not load the data. Check your connection and try again.'
            });
        }
        
        setMessage(null);
        setActiveForm('thing');
        setCoordinates({
            lat: thing.latitude,
            lng: thing.longitude,
            zoom: 18
        });
    }

    useEffect(() => {
        let cancelled = false;
        let requestedHandled = false;

        const openRequestedAirport = (list) => {
            const requestedIata = new URLSearchParams(window.location.search).get('airport');
            const requestedAirport = requestedIata && !requestedHandled
                ? list.find((airport) => airport.iata === requestedIata.toUpperCase())
                : null;

            if (requestedAirport) {
                requestedHandled = true;
                handleAirportChange(requestedAirport);
            }
        };

        const getKnownPosition = async () => {
            if (!navigator.geolocation || !navigator.permissions) {
                return null;
            }

            try {
                const permission = await navigator.permissions.query({ name: 'geolocation' });

                if (permission.state !== 'granted') {
                    return null;
                }

                return await new Promise((resolve) => {
                    navigator.geolocation.getCurrentPosition(
                        (position) => resolve(position.coords),
                        () => resolve(null),
                        { timeout: 3000, maximumAge: 10 * 60 * 1000 }
                    );
                });
            } catch (error) {
                return null;
            }
        };

        async function handleAirports() {
            try {
                // A small list near the visitor arrives first, so the page is usable on a slow connection
                // while the full list loads.
                const position = await getKnownPosition();

                if (position) {
                    const nearbyResponse = await fetch(`/api/airport?lat=${position.latitude}&lng=${position.longitude}`);

                    if (nearbyResponse.ok && !cancelled) {
                        const nearby = await nearbyResponse.json();
                        setAirports(nearby);
                        setAirportsLoading(false);
                        openRequestedAirport(nearby);
                    }
                }

                const response = await fetch('/api/airport');

                if (cancelled) {
                    return;
                }

                if (response.ok) {
                    const data = await response.json();
                    setAirports(data);
                    openRequestedAirport(data);
                } else {
                    setMessage({ type: 'error', message: 'Could not load the airports. Please refresh the page.' });
                }
            } catch (error) {
                console.error('Error getting data:', error);
                setMessage({ type: 'error', message: 'Could not load the airports. Please refresh the page.' });
            } finally {
                if (!cancelled) {
                    setAirportsLoading(false);
                    setMoreAirportsLoading(false);
                }
            }
        }

        handleAirports();

        return () => {
            cancelled = true;
        };
    }, []);    

    useEffect(() => {
        if (activeForm === 'thing-search' && selectedAirport) {
            fillThingsByAirport(selectedAirport);
        }
    }, [activeForm, selectedAirport]);

    useEffect(() => {
        if (activeForm === 'airport-search') {
            setMessage({
                type: 'info',
                message: 'Never get lost at the airport again!'
            });
        }
    }, [activeForm]);

    useEffect(() => {
        // iPadOS reports itself as a Mac, so tell it apart from a real Mac by its touch screen.
        isAppleDevice(/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
    });

    useEffect(() => {
        const restoreToken = new URLSearchParams(window.location.search).get('restore');

        if (!restoreToken) {
            return;
        }

        // Take the secret out of the address bar and the history before anything else happens.
        const url = new URL(window.location.href);
        url.searchParams.delete('restore');
        window.history.replaceState({}, '', url.pathname + url.search);

        fetch('/api/restore', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: restoreToken }),
        })
            .then(async (response) => {
                const data = await response.json();

                setMessage(response.ok
                    ? { type: 'success', message: 'Your check-ins and badges are saved on this device.' }
                    : { type: 'error', message: data.error || 'Could not restore your progress.' });
            })
            .catch(() => setMessage({ type: 'error', message: 'Could not restore your progress. Check your connection and open the link again.' }));
    }, []);

    useEffect(() => {
        const hasVisited = localStorage.getItem('hasVisited');
        if (!hasVisited) {
            setIsFirstVisit(true);
            localStorage.setItem('hasVisited', 'true');
        }
    }, []);

    const handlePinPick = (location) => {
        // The result of the tap is reported in the panel, so bring it back.
        setPanelHidden(false);

        const distanceInMiles = haversine({ latitude: location.lat, longitude: location.lng }, { latitude: selectedAirport.latitude, longitude: selectedAirport.longitude }) / 1609.34;

        if (process.env.NEXT_PUBLIC_ENVIRONMENT === 'production' && distanceInMiles > 8) {
            setMessage({ type: 'error', message: `That is too far from ${selectedAirport.name}. Tap closer to the airport.` });
            return;
        }

        setCurrentLocation(location);
        setPinMode(false);
        setMessage({ type: 'success', message: 'Location set. Fill in the rest and save.' });
    };

    const handleHelpClick = () => {
        setIsFirstVisit(false);
        setPopupContents({
            title: 'Welcome to Crowded Airport',
            contents: (<>Crowded Airport is a crowd-sourced platform that allows travelers to find and add amenities in airports worldwide. By contributing information about amenities such as restrooms, lounges, and restaurants, you help fellow travelers easily locate essential services.
<br /><br />
To add an amenity, simply select an airport and click the &#34;I know where something is&#34; button. This lets you mark the location of the amenity so other travelers can find it.
<br /><br />
Your contributions make it easier for everyone to navigate busy airports!</>)});
        setShowPopup(true);
    };

    const closePopup = () => setShowPopup(false);

    useEffect(() => {
        if (!showPopup) {
            return;
        }

        popupButton.current?.focus();

        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                setShowPopup(false);
            }
        };

        window.addEventListener('keydown', onKeyDown);

        return () => window.removeEventListener('keydown', onKeyDown);
    }, [showPopup]);

    return (
        <div className={`flex items-center justify-center h-dvh bg-gray-100`}>
            <div role="status" aria-label="Loading" className={`${!loading && !airportsLoading ? 'hidden' : ''} flex items-center justify-center h-dvh fixed inset-0 z-50 bg-white bg-opacity-70`}>
                <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-indigo-500 border-solid"></div>
            </div>
            <div className="sr-only">
                <h1>Crowded Airport: find your way on any airport in the world</h1>
                <p>
                    Crowded Airport is a free, crowdsourced map of airport amenities. Search for an airport by name, city, country or IATA code,
                    then find coffee shops, restaurants, toilets, lost and found desks, security checkpoints, baggage belts and more.
                    Travellers add what they know about an airport and vote on what is correct, so the information stays current.
                </p>
            </div>
            <Map 
                coordinates={coordinates} 
                selectedThing={selectedThing} 
                similarThings={similarThings} 
                appleDevice={appleDevice}
                setLoading={setLoading}
                setMessage={setMessage} 
                pinMode={pinMode}
                onPick={handlePinPick}
                airports={airports}
                aircraft={traffic ? traffic.airborne : null}
                layout={airportLayout}
                selectedAirport={selectedAirport}
                onAirportClick={(airport) => {
                    if (!pinMode) {
                        handleAirportChange(airport);
                    }
                }}
                pinLocation={activeForm === 'add-thing' ? currentLocation : null}
                userLocation={userLocation}
            />
            <div id="search-panel" className={`${activeForm === 'thing' && !message ? 'hidden lg:block' : ''} ${isPanelHidden ? 'max-lg:hidden' : ''} fixed z-10 bottom-0 inset-x-0 p-3 bg-white/90 backdrop-blur rounded-t-2xl shadow-2xl max-h-[70dvh] overflow-y-auto sm:absolute sm:inset-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:w-80 sm:max-h-none sm:overflow-visible sm:p-0 sm:bg-transparent sm:backdrop-blur-none sm:shadow-none sm:rounded-none lg:top-4 lg:bottom-4 lg:left-4 lg:translate-x-0 lg:translate-y-0 lg:w-96 lg:overflow-y-auto lg:rounded-2xl lg:bg-white/95 lg:p-5 lg:shadow-2xl`}>
                <div className="relative">
                    {activeForm !== 'thing' && (
                        <div className="sticky top-0 z-10 flex justify-end mb-2 lg:hidden">
                            <button
                                type="button"
                                onClick={() => setPanelHidden(true)}
                                aria-controls="search-panel"
                                aria-expanded="true"
                                className="flex items-center rounded-full bg-white px-3 py-1.5 text-sm text-indigo-700 shadow-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                                <ChevronDownIcon className="h-4 w-4 mr-1" />
                                Hide
                            </button>
                        </div>
                    )}
                    <div className={`${!message ? 'hidden' : ''} text-center max-w-md mx-auto mb-3 p-2 ${message ? message.type === 'error' ? 'bg-red-100 text-red-700 border-red-400' : message.type === 'info' ? 'bg-indigo-100 text-indigo-700 border-indigo-400' : 'bg-green-100 text-green-700 border-green-400' : ''} border rounded-md shadow-xl`}>
                        <p>{ message ? message.message : '' }</p>
                    </div>
                    <div className={`${activeForm === 'thing' ? 'hidden lg:block' : ''} mx-auto mb-2 w-full max-w-[300px]`}>
                        <Logo className="w-full h-auto" />
                    </div>
                    {/* On desktop the sidebar keeps the search available while a result is open. */}
                    <div className={activeForm === 'thing' ? 'hidden lg:block' : ''}>
                        <AirportSearch 
                            airports={airports}
                            selectedAirport={selectedAirport}
                            handleAirportChange={handleAirportChange} 
                            handleWhereAmIClick={handleWhereAmIClick}
                            handleSurpriseClick={handleSurpriseClick}
                            activeForm={activeForm}
                        />
                        {(activeForm === 'thing-search' || activeForm === 'thing') && <ThingSearch
                            things={things}
                            selectedThing={selectedThing}
                            handleThingChange={handleThingChange}
                            setActiveForm={(form) => {
                                setSelectedThing(null);
                                setSimilarThings([]);
                                setActiveForm(form);
                            }}
                            currentLocation={currentLocation}
                            traffic={traffic}
                            selectedAirport={selectedAirport}
                            onWatchPlanes={() => setCoordinates({ lat: selectedAirport.latitude, lng: selectedAirport.longitude, zoom: 11 })}
                        />}
                    </div>
                    {activeForm === 'add-thing' && <AddThing 
                        things={things}
                        pinMode={pinMode}
                        setPinMode={setPinMode}
                        setActiveForm={setActiveForm}
                        currentLocation={currentLocation}
                        setCurrentLocation={setCurrentLocation}
                        isFirstVisit={isFirstVisit}
                        setIsFirstVisit={setIsFirstVisit}
                        setLoading={setLoading}
                        selectedAirport={selectedAirport}
                        setCoordinates={setCoordinates}
                        activeForm={activeForm}
                        setMessage={setMessage}
                        setPopupContents={setPopupContents}
                        setShowPopup={setShowPopup}
                    />}
                </div>
            </div>
            {isPanelHidden && (
                <button
                    type="button"
                    onClick={() => setPanelHidden(false)}
                    aria-controls="search-panel"
                    aria-expanded="false"
                    className="absolute z-10 top-24 right-4 flex items-center whitespace-nowrap rounded-full bg-indigo-500 px-4 py-2 text-white shadow-xl hover:bg-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 lg:hidden"
                >
                    <MagnifyingGlassIcon className="h-5 w-5 mr-1" />
                    Show search
                </button>
            )}
            <div className={activeForm !== 'thing' ? 'hidden' : ''}>
                <button 
                    onClick={() => {
                        setMessage(null);
                        setSelectedThing(null);
                        setSimilarThings([]);
                        setActiveForm('thing-search');
                    }}
                    className="absolute z-10 top-4 left-4 sm:top-auto sm:bottom-4 lg:left-[26rem] bg-indigo-500 text-white px-3 py-2 rounded-md flex items-center shadow-xl hover:bg-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                    <ArrowLeftIcon className="h-5 w-5 mr-1" />
                    <span>Back</span>
                </button>
            </div>
            <a
                href="https://verbeek.ug"
                target="_blank"
                rel="noopener noreferrer"
                className="absolute z-10 top-2 left-1/2 -translate-x-1/2 rounded-full bg-white/80 px-3 py-1 text-[11px] text-gray-500 shadow hover:text-gray-700 transition-colors"
            >
                a verbeek<span className="text-orange-500">.</span>ug platform
            </a>
            <a
                href="/for-airports"
                className="absolute z-10 top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/80 px-3 py-1 text-[11px] text-gray-500 shadow hover:text-gray-700 transition-colors"
            >
                For airports
            </a>
            {moreAirportsLoading && !airportsLoading && (
                <div role="status" className="pointer-events-none absolute z-10 top-[7rem] left-1/2 -translate-x-1/2 flex items-center gap-2 whitespace-nowrap rounded-full bg-white/95 px-3 py-1.5 text-xs text-indigo-700 shadow-xl">
                    <span aria-hidden="true" className="h-3 w-3 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent"></span>
                    Loading more airports…
                </div>
            )}
            {layoutLoading && (
                <div role="status" className="pointer-events-none absolute z-10 top-[4.25rem] left-1/2 -translate-x-1/2 flex items-center gap-2 whitespace-nowrap rounded-full bg-white/95 px-3 py-1.5 text-xs text-indigo-700 shadow-xl">
                    <span aria-hidden="true" className="h-3 w-3 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent"></span>
                    Loading the airport outline…
                </div>
            )}
            <div className="absolute z-10 flex space-x-1 top-4 right-4">
                <button 
                    className={`bg-indigo-500 text-white border-2 border-white rounded-full h-8 w-8 flex items-center justify-center shadow-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 ${isFirstVisit ? 'animate-buzz' : ''}`}
                    aria-label="Help"
                    onClick={handleHelpClick}
                >
                    ?
                </button>
            </div>

            {showPopup && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={closePopup}>
                    <div role="dialog" aria-modal="true" aria-labelledby="popup-title" onClick={(event) => event.stopPropagation()} className="bg-white p-6 rounded-md shadow-lg max-w-sm w-full text-center">
                        <h2 id="popup-title" className="text-lg font-semibold mb-2">{popupContents.title}</h2>
                        <p className="text-gray-700 mb-4">{popupContents.contents}</p>
                        <button
                            ref={popupButton}
                            onClick={closePopup}
                            className="mt-4 bg-indigo-500 text-white px-4 py-2 rounded-md shadow hover:bg-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                            Got it!
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
} 