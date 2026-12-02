"use client";

import { useState, useEffect } from 'react';
import { HandThumbUpIcon, HandThumbDownIcon, MapPinIcon } from '@heroicons/react/24/solid';
import Cookies from 'js-cookie';
import { getCategory, resolveCategory } from '../lib/categories.mjs';

const PopupContents = ({thing, appleDevice, setLoading, setMessage}) => {
    const [voted, hasVoted] = useState(false);
    const [busy, setBusy] = useState(false);
    const [thanks, setThanks] = useState(null);

    const navigationUrl = `${appleDevice ? 'http://maps.apple.com/?daddr=' : 'https://www.google.com/maps/dir/?api=1&destination='}${thing.latitude},${thing.longitude}`;

    useEffect(() => {
        const votedCookie = Cookies.get(`voted_${thing.id}`);

        if (votedCookie) {
            hasVoted(true);
        }
    }, [thing]);

    const handleNavigationClick = async (e) => {
        try {
            await fetch('api/navigation_clicks', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    thing_id: thing.id
                }) 
            });
        }
        catch (error) {
            console.error(error);
        }
    };

    const handleThumbClick = async (votes) => {
        setBusy(true);

        let registerEndpoint = 'downvote_clicks';

        if (votes === 'up') {
            registerEndpoint = 'upvote_clicks';
        }

        try {
            await fetch(`api/${registerEndpoint}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    thing_id: thing.id
                }) 
            });
        }
        catch (error) {
            console.error(error);
        }

        try {
            const body = {
                id: thing.id,
                votes
            };

            const response = await fetch('/api/thing', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(body),
            });

            setBusy(false);

            if (response.ok) {
                setThanks(votes === 'up' ? 'Thanks for confirming it!' : 'Thanks, we will flag it as missing.');
                Cookies.set(`voted_${thing.id}`, 'true', { expires: 3650, path: '/', 'SameSite': 'None', secure: process.env.ENVIRONMENT === 'production' }); // 10 years expiry
                hasVoted(true);
            }
            else if (response.status === 429) {
                hasVoted(true);
                setThanks('You already voted on this one.');
            }
            else {
                setMessage({
                    type: 'error',
                    message: 'Could not save your vote. Check your connection and try again.'
                });
            }
        }
        catch (error) {
            setBusy(false);

            console.error('Error upvoting:', error);
            setMessage({
                type: 'error',
                message: 'Could not reach the server. Check your connection and try again.'
            });
        }
    };
    
    const verifiedAt = thing.lastVerifiedAt || thing.createdAt;
    const verifiedDays = verifiedAt ? Math.floor((Date.now() - new Date(verifiedAt).getTime()) / 86400000) : null;
    const verifiedLabel = verifiedDays === null ? null : verifiedDays < 1 ? 'Verified today' : `Verified ${verifiedDays} day${verifiedDays === 1 ? '' : 's'} ago`;
    const freshness = verifiedDays === null ? 'bg-gray-400' : verifiedDays <= 90 ? 'bg-green-500' : verifiedDays <= 270 ? 'bg-yellow-400' : 'bg-red-500';
    const needsConfirming = verifiedDays !== null && verifiedDays > 180;
    const category = getCategory(resolveCategory(thing));

    return (
        <div className="min-w-[200px] flex flex-col space-y-2 p-2">
            <div className="flex-grow mb-4">
                <p className="text-xs text-gray-500">{category.emoji} {category.label}</p>
                <h3 className="text-indigo-500 text-2xl">{thing.thing}</h3>
                <p className="text-xs text-gray-500 mt-1 flex items-center">
                    {verifiedLabel && <><span className={`inline-block h-2 w-2 rounded-full mr-1 ${freshness}`}></span>{verifiedLabel} · </>}
                    {thing.source === 'osm' ? 'From OpenStreetMap' : 'Added by travellers'}
                </p>
                {needsConfirming && !voted && <p className="text-xs text-amber-700 bg-amber-50 rounded p-1 mt-2">Not confirmed for a while. Still here?</p>}
            </div>
            <div className="mt-auto flex flex-col w-full space-y-2">
                <a
                    href={navigationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleNavigationClick}
                    className="cursor-pointer bg-indigo-500 hover:bg-indigo-600 flex items-center justify-between w-full text-white px-4 py-2 rounded-md"
                >
                    <span className="text-white">Navigate</span>
                    <MapPinIcon className="text-white h-5 w-5" />
                </a>
                {thanks ? (
                    <p role="status" className="text-sm text-green-700 bg-green-50 rounded-md p-2 text-center">{thanks}</p>
                ) : (<>
                    <button 
                        onClick={!voted ? () => handleThumbClick('up') : null} 
                        className={`${voted || busy ? 'bg-gray-300 cursor-not-allowed' : 'bg-green-500 hover:bg-green-600'} flex items-center justify-between w-full text-white px-4 py-2 rounded-md`}
                        disabled={voted || busy}
                    >
                        <span>{busy ? 'Saving...' : 'Found it!'}</span>
                        <HandThumbUpIcon className="h-5 w-5" />
                    </button>
                    <button 
                        onClick={!voted ? () => handleThumbClick('down') : null} 
                        className={`${voted || busy ? 'bg-gray-300 cursor-not-allowed' : 'bg-red-500 hover:bg-red-600'} flex items-center justify-between w-full text-white px-4 py-2 rounded-md`}
                        disabled={voted || busy}
                    >
                        <span>It is not here</span>
                        <HandThumbDownIcon className="h-5 w-5" />
                    </button>
                </>)}
            </div>
        </div>
    );
};

export default PopupContents;
