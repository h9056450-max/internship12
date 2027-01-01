import dns from "dns/promises";

const HEADERS = { "User-Agent": "ExportFlow-student-project/1.0" };
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;

async function getJson(url, options = {}) {
    const res = await fetch(url, { ...options, headers: HEADERS, signal: AbortSignal.timeout(60000) });
    if (!res.ok) throw new Error(`Map service returned ${res.status}. Try again in a minute.`);
    return res.json();
}

// Accept an address only if its domain can receive mail
async function canReceiveMail(email) {
    try {
        return (await dns.resolveMx(email.split("@")[1])).length > 0;
    } catch {
        return false;
    }
}

// Look for an email on the home page and contact pages
async function findEmail(website) {
    for (const path of ["", "/contact", "/contact-us", "/pages/contact"]) {
        try {
            const url = new URL(path || website, website);
            if (!/^https?:$/.test(url.protocol) || /^(localhost|[\d.]+|\[.*\])$/.test(url.hostname)) return "";
            const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(6000) });
            if (!res.ok) continue;
            const found = (await res.text()).match(EMAIL) || [];
            for (const email of found) {
                if (/\.(png|jpe?g|gif|webp|svg)$|example|sentry|wixpress|domain\.com/i.test(email)) continue;
                if (await canReceiveMail(email)) return email.toLowerCase();
            }
        } catch {
            // Site is slow or blocked: try the next page
        }
    }
    return "";
}

export async function discoverBuyers(city) {
    const [place] = await getJson(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q=${encodeURIComponent(city)}`);
    if (!place) throw new Error("City not found. Try a format like: Houston, Texas");

    const query = `[out:json][timeout:50];
        nwr["shop"~"^(interior_decoration|houseware|gift|furniture)$"]["name"](around:20000,${place.lat},${place.lon});
        out tags 60;`;
    const data = await getJson("https://overpass-api.de/api/interpreter",
        { method: "POST", body: new URLSearchParams({ data: query }) });

    const shops = data.elements
        .map(({ tags }) => {
            let website = tags.website || tags["contact:website"] || "";
            if (website && !/^https?:\/\//i.test(website)) website = "https://" + website;
            return {
                company: tags.name,
                phone: tags.phone || tags["contact:phone"] || "",
                email: (tags.email || tags["contact:email"] || "").toLowerCase(),
                website
            };
        })
        .filter(shop => shop.phone || shop.email || shop.website)
        .slice(0, 20);

    await Promise.all(shops.map(async shop => {
        if (!shop.email && shop.website) shop.email = await findEmail(shop.website);
    }));
    return shops;
}
