import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Removes every amenity that was copied from Google Places, together with its click history:
 *  - rows the refresh job created or adopted (source = 'google'), and
 *  - rows from the old bulk import (prisma/seed_amenities.mjs): created in the minutes right before their
 *    airport's PlacesImport marker, or on a day with a bulk burst of placeless user rows (1000+).
 *    Rows with an adopter are never deleted.
 * Then resets every airport's lastRefreshedAt so the OpenStreetMap refresh refills them.
 *
 * Pass --report for a read-only overview of the old rows. Dry run by default (everything runs in a transaction that is rolled back). Pass --confirm to delete.
 */
const CONFIRM = process.argv.includes('--confirm');
// A day on which this many placeless user rows were created is a bulk import, not people typing.
const BULK_DAY_MIN_ROWS = 1000;
const REPORT = process.argv.includes('--report');
const prisma = new PrismaClient();

/**
 * Read-only overview of the old rows (no placeId, not adopted): when they were created and how
 * their creation time relates to their airport's PlacesImport marker. Used to check the import match.
 */
async function report() {
    console.log('Old user rows without placeId, by creation day (top 15):');
    console.table(await prisma.$queryRaw`
        SELECT to_char(date_trunc('day', t."createdAt"), 'YYYY-MM-DD') AS day, COUNT(*)::int AS rows
        FROM "Thing" t
        WHERE t."source" = 'user' AND t."placeId" IS NULL
          AND NOT EXISTS (SELECT 1 FROM "UserThing" u WHERE u."thing_id" = t."id")
        GROUP BY 1 ORDER BY 2 DESC LIMIT 15`);

    console.log('PlacesImport markers:');
    console.table(await prisma.$queryRaw`
        SELECT COUNT(*)::int AS markers, COUNT(*) FILTER (WHERE "iata" IS NULL)::int AS without_iata,
               MIN("createdAt") AS first, MAX("createdAt") AS last
        FROM "PlacesImport"`);

    console.log('Time from each old row to the marker of its airport:');
    console.table(await prisma.$queryRaw`
        SELECT CASE
                 WHEN p."id" IS NULL THEN '0 no marker for this airport'
                 WHEN p."createdAt" < t."createdAt" THEN '1 marker before the row'
                 WHEN p."createdAt" - t."createdAt" <= INTERVAL '15 minutes' THEN '2 within 15 min'
                 WHEN p."createdAt" - t."createdAt" <= INTERVAL '1 day' THEN '3 within 1 day'
                 ELSE '4 more than 1 day' END AS gap,
               COUNT(*)::int AS rows
        FROM "Thing" t
        LEFT JOIN LATERAL (SELECT * FROM "PlacesImport" x WHERE x."iata" = t."iata" ORDER BY x."createdAt" LIMIT 1) p ON TRUE
        WHERE t."source" = 'user' AND t."placeId" IS NULL
          AND NOT EXISTS (SELECT 1 FROM "UserThing" u WHERE u."thing_id" = t."id")
        GROUP BY 1 ORDER BY 1`);
}

class DryRun extends Error {}

async function main() {
    try {
        await prisma.$transaction(async (tx) => {
            await tx.$executeRaw`
                CREATE TEMP TABLE purge_ids ON COMMIT DROP AS
                SELECT t."id" FROM "Thing" t
                WHERE t."source" = 'google'
                  AND NOT EXISTS (SELECT 1 FROM "UserThing" u WHERE u."thing_id" = t."id")
                UNION
                SELECT t."id" FROM "Thing" t
                JOIN "PlacesImport" p ON p."iata" = t."iata"
                WHERE t."source" = 'user' AND t."placeId" IS NULL
                  AND t."createdAt" BETWEEN p."createdAt" - INTERVAL '15 minutes' AND p."createdAt" + INTERVAL '1 minute'
                  AND NOT EXISTS (SELECT 1 FROM "UserThing" u WHERE u."thing_id" = t."id")
                UNION
                SELECT t."id" FROM "Thing" t
                JOIN (
                    SELECT date_trunc('day', "createdAt") AS day FROM "Thing"
                    WHERE "source" = 'user' AND "placeId" IS NULL
                    GROUP BY 1 HAVING COUNT(*) >= ${BULK_DAY_MIN_ROWS}
                ) bulk ON date_trunc('day', t."createdAt") = bulk.day
                WHERE t."source" = 'user' AND t."placeId" IS NULL
                  AND NOT EXISTS (SELECT 1 FROM "UserThing" u WHERE u."thing_id" = t."id")`;

            const [{ n: things }] = await tx.$queryRaw`SELECT COUNT(*)::int AS n FROM purge_ids`;
            const [{ n: adopted }] = await tx.$queryRaw`SELECT COUNT(*)::int AS n FROM "Thing" t WHERE t."source" = 'google' AND EXISTS (SELECT 1 FROM "UserThing" u WHERE u."thing_id" = t."id")`;
            const [{ n: review }] = await tx.$queryRaw`
                SELECT COUNT(*)::int AS n FROM "Thing" t
                WHERE t."source" = 'user' AND t."placeId" IS NULL AND t."createdAt" < '2024-11-01'
                  AND t."id" NOT IN (SELECT "id" FROM purge_ids)`;

            console.log(`Things to delete: ${things}`);
            console.log(`Google things kept because someone adopted them: ${adopted} (handle by hand)`);
            console.log(`Old user rows from before 2024-11-01 NOT matched as imports (review by hand): ${review}`);

            if (!CONFIRM) {
                throw new DryRun();
            }

            for (const table of ['MarkerClicks', 'NavigationClicks', 'UpvoteClicks', 'DownvoteClicks']) {
                const deleted = await tx.$executeRawUnsafe(`DELETE FROM "${table}" WHERE "thing_id" IN (SELECT "id" FROM purge_ids)`);
                console.log(`${table}: deleted ${deleted}`);
            }

            const deletedThings = await tx.$executeRaw`DELETE FROM "Thing" WHERE "id" IN (SELECT "id" FROM purge_ids)`;
            const resetAirports = await tx.$executeRaw`UPDATE "Airport" SET "lastRefreshedAt" = NULL`;
            console.log(`Thing: deleted ${deletedThings}; airports reset: ${resetAirports}`);
        }, { timeout: 300000, maxWait: 30000 });

        console.log('Done.');
    } catch (error) {
        if (error instanceof DryRun) {
            console.log('Dry run: nothing was changed. Re-run with --confirm to delete.');
            return;
        }

        throw error;
    }
}

(REPORT ? report() : main())
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
