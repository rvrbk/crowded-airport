"use client";

import { useState } from 'react';
import { SHARE_NETWORKS, shareUrl } from '../lib/share.mjs';

/**
 * Share buttons for a prefilled text that links to the airport page. Campaign tells shares apart in analytics.
 */
const ShareButtons = ({ text, iata, campaign, showText = true }) => {
    const [copied, setCopied] = useState(false);
    const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

    const handleNativeShare = async () => {
        try {
            await navigator.share({ title: 'Crowded Airport', text, url: shareUrl(iata, 'native', campaign) });
        } catch (error) {
            // The user closed the share sheet.
        }
    };

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(shareUrl(iata, 'copy', campaign));
            setCopied(true);
        } catch (error) {
            console.error('Could not copy the link:', error);
        }
    };

    const buttonClass = 'rounded-md bg-indigo-500 px-3 py-2 text-sm text-white shadow hover:bg-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500';

    return (
        <div>
            {showText && <p className="mb-3">{text}</p>}
            <div className="flex flex-wrap gap-2">
                {canNativeShare && (
                    <button type="button" onClick={handleNativeShare} className={buttonClass}>Share</button>
                )}
                {SHARE_NETWORKS.map((network) => (
                    <a
                        key={network.id}
                        href={network.link(shareUrl(iata, network.id, campaign), text)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonClass}
                    >{network.label}</a>
                ))}
                <button type="button" onClick={handleCopy} className={buttonClass}>{copied ? 'Link copied' : 'Copy link'}</button>
            </div>
        </div>
    );
};

export default ShareButtons;
