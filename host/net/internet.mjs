// The Internet as far as the book's programs go: name, time, weather, packages
// and a public MQTT broker. Everything is made up here; nothing leaves the page.
import { Host } from "./network.mjs";
import { json, serveHttp } from "./http.mjs";
import { serveTls } from "./tls.mjs";
import { Broker } from "./mqtt.mjs";
import { hex, sha256 } from "./sha256.mjs";

const fileHash = (source) => hex(sha256(source)).slice(0, 8);
const NTP_EPOCH = 2208988800;
const ROOT = "ISRG Root X1";
/** Who signs for the services of chapter 46: not checked against the real ones. */
const TELEGRAM_ROOT = "Go Daddy Root Certificate Authority - G2";
const CLAUDE_ROOT = "GTS Root R4";

/** Adds servers to `net`. `packages()` maps mip names to `{path: source}`; `telegram` and `models` answer for theirs. */
export function buildInternet(net, packages, telegram, models) {
    let last = 10;
    const add = (names, delay) => {
        const n = last++;
        const host = new Host(net, { name: names[0], ip: `203.0.113.${n}`, mac: "", delay });
        net.internet.set(host.ip, host);
        for (const name of names) net.names.set(name, host.ip);
        return host;
    };
    const wall = () => net.wall();
    const https = (host, names, handler, root = ROOT) => {
        host.tcp.set(443, serveTls(names, root, wall, serveHttp(handler)));
        host.tcp.set(80, serveHttp((r) => ({ status: 302, headers: { Location: `https://${names[0]}${r.path}` } })));
    };

    add(["pool.ntp.org", "kr.pool.ntp.org", "time.google.com", "time.nist.gov"], 9).udp.set(123, (_data, _from, reply) => {
        const m = new Uint8Array(48);
        const t = wall() + NTP_EPOCH;
        m.set([0x24, 2, 6, 0xec]);
        const view = new DataView(m.buffer);
        for (const at of [16, 32, 40]) {
            view.setUint32(at, Math.floor(t));
            view.setUint32(at + 4, Math.floor((t % 1) * 2 ** 32));
        }
        reply(m);
    });

    https(add(["api.open-meteo.com"], 130), ["*.open-meteo.com", "open-meteo.com"], (r) => (r.path === "/v1/forecast" ? forecast(r.query, wall()) : json({ error: true, reason: "Not Found" }, 404)));
    https(add(["micropython.org"], 140), ["micropython.org"], (r) => packageIndex(r.path, packages()));

    https(add(["api.telegram.org"], 125), ["api.telegram.org"], telegram.handle, TELEGRAM_ROOT);
    https(add(["api.anthropic.com"], 70), ["api.anthropic.com"], models.claude, CLAUDE_ROOT);

    const broker = new Broker(net);
    add(["test.mosquitto.org"], 120).tcp.set(1883, broker.listener);
    return { broker };
}

const UNITS = {
    temperature_2m: "°C",
    apparent_temperature: "°C",
    dew_point_2m: "°C",
    relative_humidity_2m: "%",
    precipitation_probability: "%",
    precipitation: "mm",
    wind_speed_10m: "km/h",
    wind_direction_10m: "°",
    pressure_msl: "hPa",
    cloud_cover: "%",
    weather_code: "wmo code",
};

/** Invented weather: a day's rise and fall, and slower changes. */
function weather(what, t) {
    const day = Math.sin((t / 86400) * 2 * Math.PI);
    const slow = Math.sin(t / 200_000);
    const season = -Math.cos((((t / 86400) % 365.25) / 365.25 - 0.05) * 2 * Math.PI);
    const temperature = 12.5 + 13.5 * season + 4 * day + 2.5 * slow;
    const humidity = Math.min(97, Math.max(18, 62 - 14 * day + 12 * slow));
    const round = (x) => Math.round(x * 10) / 10;
    switch (what) {
        case "temperature_2m":
            return round(temperature);
        case "apparent_temperature":
            return round(temperature - 2);
        case "dew_point_2m":
            return round(temperature - (100 - humidity) / 5);
        case "relative_humidity_2m":
            return Math.round(humidity);
        case "precipitation_probability":
        case "cloud_cover":
            return Math.round(Math.max(0, 40 * slow));
        case "wind_speed_10m":
            return round(8 + 5 * day * slow + 2 * slow);
        case "wind_direction_10m":
            return Math.round((t / 700) % 360);
        case "pressure_msl":
            return round(1016 + 6 * slow);
        default:
            return 0;
    }
}

function forecast(query, now) {
    const zone = query.get("timezone") === "Asia/Seoul" ? 9 * 3600 : 0;
    const stamp = (t) => new Date((t + zone) * 1000).toISOString().slice(0, 16);
    const out = {
        latitude: Number(query.get("latitude")),
        longitude: Number(query.get("longitude")),
        generationtime_ms: 0.05,
        utc_offset_seconds: zone,
        timezone: zone ? "Asia/Seoul" : "GMT",
        timezone_abbreviation: zone ? "GMT+9" : "GMT",
        elevation: 34,
    };
    const list = (name) => (query.get(name) ?? "").split(",").filter(Boolean);
    const unknown = [...list("current"), ...list("hourly")].find((x) => !(x in UNITS));
    if (unknown) return json({ error: true, reason: `Unknown variable ${unknown}` }, 400);
    const current = list("current");
    if (current.length) {
        const t = Math.floor(now / 900) * 900;
        out.current_units = { time: "iso8601", interval: "seconds", ...Object.fromEntries(current.map((x) => [x, UNITS[x]])) };
        out.current = { time: stamp(t), interval: 900, ...Object.fromEntries(current.map((x) => [x, weather(x, t)])) };
    }
    const hourly = list("hourly");
    if (hourly.length) {
        const start = Math.floor((now + zone) / 86400) * 86400 - zone;
        const times = Array.from({ length: 24 * Number(query.get("forecast_days") ?? 7) }, (_, i) => start + i * 3600);
        out.hourly_units = { time: "iso8601", ...Object.fromEntries(hourly.map((x) => [x, UNITS[x]])) };
        out.hourly = { time: times.map(stamp), ...Object.fromEntries(hourly.map((x) => [x, times.map((t) => weather(x, t))])) };
    }
    return json(out);
}

/** The index mip reads. Files are the .py sources, not compiled ones. */
function packageIndex(path, packages) {
    const [, name] = /^\/pi\/v2\/package\/\w+\/([\w.-]+)\/latest\.json$/.exec(path) ?? [];
    if (name && packages[name]) return json({ v: 1, version: "latest", hashes: Object.entries(packages[name]).map(([file, source]) => [file, fileHash(source)]) });
    const [, hash] = /^\/pi\/v2\/file\/\w\w\/(\w+)$/.exec(path) ?? [];
    const source = hash && Object.values(packages).flatMap((files) => Object.values(files)).find((s) => fileHash(s) === hash);
    return source ? { type: "text/plain", body: source } : { status: 404, body: "Not Found" };
}
