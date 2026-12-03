import QRCode from "qrcode";
import { prisma } from "../../../lib/prisma";
import { siteUrl } from "../../../lib/airports";

/**
 * A plain QR code for an airport to print and hang up, opening that airport on the map.
 * SVG by default, so it stays sharp at any size; add ?format=png for a 1200px image.
 */
export async function GET(request, { params }) {
    const airport = await prisma.airport.findUnique({
        where: { iata: params.iata.toUpperCase() },
        select: { iata: true },
    });

    if (!airport) {
        return new Response("Airport not found", { status: 404 });
    }

    const png = new URL(request.url).searchParams.get("format") === "png";
    // utm_source tells scans apart from other visits in analytics.
    const target = `${siteUrl}/?airport=${airport.iata}&utm_source=qr`;
    // Error correction Q keeps the code readable when a print gets scuffed.
    const options = { errorCorrectionLevel: "Q", margin: 4 };
    const body = png
        ? await QRCode.toBuffer(target, { ...options, width: 1200 })
        : await QRCode.toString(target, { ...options, type: "svg" });

    return new Response(body, {
        headers: {
            "Content-Type": png ? "image/png" : "image/svg+xml",
            "Content-Disposition": `attachment; filename="crowded-airport-${airport.iata}-qr.${png ? "png" : "svg"}"`,
        },
    });
}
