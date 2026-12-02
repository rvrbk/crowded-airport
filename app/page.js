"use client";

import { useState, useEffect, useRef } from 'react';
import { ArrowLeftIcon } from '@heroicons/react/24/solid';
import haversine from 'haversine-distance';
import dynamic from 'next/dynamic'
import AirportSearch from './components/AirportSearch';
import ThingSearch from './components/ThingSearch';
import AddThing from './components/AddThing';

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
    const [message, setMessage] = useState(null);
    const [loading, setLoading] = useState(false);
    const [appleDevice, isAppleDevice] = useState(true);
    const [isFirstVisit, setIsFirstVisit] = useState(false);
    const [showPopup, setShowPopup] = useState(false);
    const [popupContents, setPopupContents] = useState(null);
    const [pinMode, setPinMode] = useState(false);
    const popupButton = useRef(null);
    
    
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

                airports.forEach((airport) => {
                    const distanceInMiles = haversine(position.coords, { lat: airport.latitude, lng: airport.longitude }) / 1609.34;

                    // 8 miles is the size of Atlanta airport, one of the biggest airports in the world
                    if ((!isProduction || distanceInMiles <= 8) && distanceInMiles < nearest) {
                        nearest = distanceInMiles;
                        atAirport = airport;
                    }
                });

                if (atAirport) {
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
                    setMessage({
                        type: 'info',
                        message: 'You don\'t appear to be at an airport, select one from the list below'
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
        async function handleAirports() {
            try {
                const response = await fetch('/api/airport', {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                });
            
                if (response.ok) {
                    const data = await response.json();
                    setAirports(data);

                    const requestedIata = new URLSearchParams(window.location.search).get('airport');
                    const requestedAirport = requestedIata
                        ? data.find((airport) => airport.iata === requestedIata.toUpperCase())
                        : null;

                    if (requestedAirport) {
                        handleAirportChange(requestedAirport);
                    }
                } else {
                    setMessage({ type: 'error', message: 'Could not load the airports. Please refresh the page.' });
                } 
            } catch (error) {
                console.error('Error getting data:', error);
                setMessage({ type: 'error', message: 'Could not load the airports. Please refresh the page.' });
            }
        }

        handleAirports();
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
        isAppleDevice(/iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent));
    });

    useEffect(() => {
        const hasVisited = localStorage.getItem('hasVisited');
        if (!hasVisited) {
            setIsFirstVisit(true);
            localStorage.setItem('hasVisited', 'true');
        }
    }, []);

    const handlePinPick = (location) => {
        const distanceInMiles = haversine({ latitude: location.lat, longitude: location.lng }, { latitude: selectedAirport.latitude, longitude: selectedAirport.longitude }) / 1609.34;

        if (process.env.NEXT_PUBLIC_ENVIRONMENT === 'production' && distanceInMiles > 8) {
            setMessage({ type: 'error', message: `That is too far from ${selectedAirport.name}. Tap closer to the airport.` });
            return;
        }

        setCurrentLocation(location);
        setPinMode(false);
        setMessage({ type: 'success', message: 'Location set. Fill in the rest and save.' });
    };

    const handleBuyMeACoffeeClick = () => {
        window.open('https://buymeacoffee.com/rvrbkdev4', '_blank');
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
            <div className={`${!loading ? 'hidden' : ''} flex items-center justify-center h-dvh fixed inset-0 z-50 bg-white bg-opacity-70`}>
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
                pinLocation={activeForm === 'add-thing' ? currentLocation : null}
            />
            <div className={`${activeForm === 'thing' && !message ? 'hidden' : ''} fixed z-10 bottom-0 inset-x-0 p-3 bg-white/90 backdrop-blur rounded-t-2xl shadow-2xl max-h-[70dvh] overflow-y-auto sm:absolute sm:inset-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:w-80 sm:max-h-none sm:overflow-visible sm:p-0 sm:bg-transparent sm:backdrop-blur-none sm:shadow-none sm:rounded-none`}>
                <div className="relative">
                    <div className={`${!message ? 'hidden' : ''} text-center max-w-md mx-auto mb-3 p-2 ${message ? message.type === 'error' ? 'bg-red-100 text-red-700 border-red-400' : message.type === 'info' ? 'bg-indigo-100 text-indigo-700 border-indigo-400' : 'bg-green-100 text-green-700 border-green-400' : ''} border rounded-md shadow-xl`}>
                        <p>{ message ? message.message : '' }</p>
                    </div>
                    <div className={`${activeForm === 'thing' ? 'hidden' : ''} text-center max-w-md mx-auto mb-3 p-2 font-pacifico text-indigo-500 text-3xl`}>
                        <p>- Crowded Airport -</p>
                    </div>
                    {activeForm !== 'thing' && <AirportSearch 
                        airports={airports}
                        selectedAirport={selectedAirport}
                        handleAirportChange={handleAirportChange} 
                        handleWhereAmIClick={handleWhereAmIClick}
                        activeForm={activeForm}
                    />}
                    {activeForm === 'thing-search' && <ThingSearch
                        things={things}
                        selectedThing={selectedThing}
                        handleThingChange={handleThingChange}
                        setActiveForm={setActiveForm}
                        currentLocation={currentLocation}
                    />}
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
            <div className={activeForm !== 'thing' ? 'hidden' : ''}>
                <button 
                    onClick={() => {
                        setMessage(null);
                        setSelectedThing(null);
                        setSimilarThings([]);
                        setActiveForm('thing-search');
                    }}
                    className="absolute z-10 top-4 left-4 sm:top-auto sm:bottom-4 bg-indigo-500 text-white px-3 py-2 rounded-md flex items-center shadow-xl hover:bg-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                    <ArrowLeftIcon className="h-5 w-5 mr-1" />
                    <span>Back</span>
                </button>
            </div>
            <div className="absolute z-10 flex space-x-1 top-4 right-4">
                <button 
                    className={`bg-yellow-400 text-white border-2 border-white rounded-full h-8 w-8 flex items-center justify-center shadow-xl focus:outline-none focus:ring-2 focus:ring-yellow-400 ${isFirstVisit ? 'animate-buzz' : ''}`}
                    aria-label="Buy me a coffee"
                    title="Buy me a coffee"
                    onClick={handleBuyMeACoffeeClick}
                >
                    <svg 
                        xmlns="http://www.w3.org/2000/svg"
                        className="w-4 h-4 text-white"
                        fill="currentColor" 
                        viewBox="0 0 50 50">
                            <path d="M15.427734 3C14.062745 3 12.859456 3.9323872 12.521484 5.2558594L12.074219 7L12 7C11.133553 7 10.343298 7.2932543 9.7636719 7.7890625C9.1840453 8.2848707 8.8153921 8.9380401 8.5664062 9.625C8.0684347 10.99892 8 12.57785 8 14 A 1.0001 1.0001 0 0 0 9 15L10.119141 15L13.970703 45.017578 A 1.0001 1.0001 0 0 0 13.974609 45.042969C14.160517 46.237774 15.204427 47 16.367188 47L33.630859 47C34.794193 47 35.83786 46.235688 36.023438 45.042969 A 1.0001 1.0001 0 0 0 36.027344 45.017578L39.880859 15L41 15 A 1.0001 1.0001 0 0 0 42 14C42 12.57785 41.931565 10.99892 41.433594 9.625C41.184608 8.9380401 40.815955 8.2848707 40.236328 7.7890625C39.656702 7.2932543 38.866447 7 38 7L37.90625 7L37.474609 5.2734375 A 1.0001 1.0001 0 0 0 37.474609 5.2714844C37.141393 3.9416023 35.934385 3 34.5625 3L15.427734 3 z M 15.427734 5L34.5625 5C35.026615 5 35.42042 5.3076915 35.533203 5.7578125L35.84375 7L14.138672 7L14.458984 5.7519531C14.573013 5.3054253 14.966724 5 15.427734 5 z M 12.912109 8.9960938 A 1.0001 1.0001 0 0 0 13 9L37 9 A 1.0001 1.0001 0 0 0 37.064453 8.9980469 A 1.0001 1.0001 0 0 0 37.125 9L38 9C38.459053 9 38.706095 9.1106518 38.9375 9.3085938C39.168905 9.5065356 39.385047 9.8386001 39.554688 10.306641C39.802098 10.989256 39.830025 12.022136 39.878906 13L11.166016 13 A 1.0001 1.0001 0 0 0 10.955078 12.986328 A 1.0001 1.0001 0 0 0 10.835938 13L10.121094 13C10.169974 12.022136 10.197905 10.989256 10.445312 10.306641C10.614953 9.8386001 10.831095 9.5065355 11.0625 9.3085938C11.293905 9.1106518 11.540947 9 12 9L12.849609 9 A 1.0001 1.0001 0 0 0 12.912109 8.9960938 z M 12.136719 15L37.863281 15L36.708984 24L31.984375 24C30.659565 21.085293 28.095496 19.012008 24.992188 19.003906C24.945978 19.002306 24.902818 19.004791 24.857422 19.007812C21.786193 19.059813 19.278095 21.123031 17.988281 24L13.291016 24L12.136719 15 z M 24.945312 20.998047C24.966323 20.999147 24.947809 21 24.974609 21C27.392834 21 29.474358 22.682557 30.451172 25.34375 A 1.0001 1.0001 0 0 0 31.388672 26L31.490234 26L36.451172 26L35.810547 31L31.527344 31L31.388672 31 A 1.0001 1.0001 0 0 0 30.447266 31.660156C30.227471 32.270178 29.97672 32.828834 29.671875 33.296875C28.538498 35.034193 26.884731 35.976012 25.087891 35.998047L25.021484 35.998047C23.246013 35.998047 21.592289 35.09639 20.431641 33.398438 A 1.0001 1.0001 0 0 0 20.431641 33.396484C20.091871 32.900328 19.8123 32.306572 19.574219 31.65625 A 1.0001 1.0001 0 0 0 18.634766 31L18.521484 31L14.189453 31L13.548828 26L18.484375 26L18.589844 26 A 1.0001 1.0001 0 0 0 19.529297 25.339844C20.477663 22.708373 22.511851 21.026828 24.917969 21 A 1.0001 1.0001 0 0 0 24.945312 20.998047 z M 24.939453 23C23.705063 23.01347 22.665152 23.777929 22.001953 24.794922C21.338753 25.811913 20.978618 27.119966 20.994141 28.542969C21.009661 29.965972 21.398756 31.267249 22.083984 32.269531C22.769211 33.271814 23.826157 34.013466 25.060547 34C26.294937 33.98654 27.334848 33.22207 27.998047 32.205078C28.661247 31.188086 29.021382 29.880035 29.005859 28.457031C28.990339 27.034028 28.601244 25.732752 27.916016 24.730469C27.230789 23.728186 26.173843 22.986534 24.939453 23 z M 24.960938 25C25.386064 24.9954 25.843602 25.244939 26.263672 25.859375C26.683742 26.473812 26.994273 27.416385 27.005859 28.478516C27.017449 29.540646 26.728831 30.489827 26.322266 31.113281C25.915699 31.736734 25.464189 31.995363 25.039062 32C24.613936 32.0046 24.156399 31.755062 23.736328 31.140625C23.316259 30.526189 23.005727 29.583615 22.994141 28.521484C22.982551 27.459353 23.271169 26.510173 23.677734 25.886719C24.084301 25.263265 24.535811 25.004637 24.960938 25 z M 14.445312 33L18.021484 33C18.24578 33.51991 18.454188 34.047503 18.78125 34.525391C20.264602 36.695438 22.552956 37.998047 25.021484 37.998047L25.091797 37.998047 A 1.0001 1.0001 0 0 0 25.101562 37.998047C27.60154 37.971307 29.89481 36.614655 31.345703 34.390625 A 1.0001 1.0001 0 0 0 31.347656 34.390625C31.635588 33.948746 31.81459 33.471059 32.013672 33L35.554688 33L34.048828 44.736328C34.042405 44.777609 33.827526 45 33.630859 45L16.367188 45C16.173946 45 15.95727 44.775524 15.951172 44.736328L14.445312 33 z"/>
                        </svg>
                </button>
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