import cron from "node-cron";
import { fetchAmenitiesAndMail } from "./mail_adoptionreports.mjs"
import { refreshAmenities } from "./refresh_amenities.mjs"

cron.schedule('0 8 * * 1', () => {
    fetchAmenitiesAndMail();
});

// Every night: refreshes the airports that are due (busy ones weekly, quiet ones every 90 days).
cron.schedule('0 3 * * *', () => {
    refreshAmenities().catch((error) => console.error('Amenity refresh failed:', error));
});
