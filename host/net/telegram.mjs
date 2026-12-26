// Telegram's bot API with one bot, and the people who write to it.
import { json } from "./http.mjs";
import { text } from "./packet.mjs";

export const BOT_TOKEN = "123456789:simupico-bot";
/** The reader's own account, which has opened a chat with the bot, and somebody else's. */
export const OWNER = 1001;
export const STRANGER = 4242;
const NAMES = { [OWNER]: "Pico", [STRANGER]: "Stranger" };
const MAX_TEXT = 4096;
const MAX_POLL_S = 50;
const KEEP = 200;

// Telegram writes everything but ASCII as \uXXXX.
const answer = (value, status = 200) => {
    const r = json(value, status);
    return { ...r, body: r.body.replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`) };
};
const good = (result) => answer({ ok: true, result });
const bad = (code, description) => answer({ ok: false, error_code: code, description }, code);

/** Parameters come in the address, as a form or as JSON. */
function parameters(r) {
    const all = Object.fromEntries(r.query);
    const body = text(r.body ?? new Uint8Array(0));
    if (/json/.test(r.headers["content-type"] ?? "")) return { ...all, ...JSON.parse(body || "{}") };
    return { ...all, ...Object.fromEntries(new URLSearchParams(body)) };
}

export class Telegram {
    /** What the chats show: `{at, chat, bot, text}`. */
    messages = [];
    onChange = () => {};
    #updates = [];
    #nextUpdate = 501;
    #nextMessage = 1;
    #chats = new Set([OWNER]);
    /** The long poll that waits: `{answer(updates), end(response)}`. */
    #poll = null;

    constructor(net) {
        this.net = net;
    }

    /** Messages the bot has not fetched, or not said that it has. */
    get waiting() {
        return this.#updates.length;
    }

    get polling() {
        return this.#poll !== null;
    }

    #message(chat, bot, words) {
        this.messages.push({ at: this.net.now, chat, bot, text: words });
        if (this.messages.length > KEEP) this.messages.shift();
        this.onChange();
        const person = { id: chat, first_name: NAMES[chat] ?? "User" };
        return {
            message_id: this.#nextMessage++,
            from: bot ? { id: 123456789, is_bot: true, first_name: "Simupico", username: "simupico_bot" } : { ...person, is_bot: false, language_code: "ko" },
            chat: { ...person, type: "private" },
            date: Math.floor(this.net.wall()),
            text: words,
        };
    }

    /** Somebody writes to the bot. */
    say(chat, words) {
        this.#chats.add(chat);
        const message = this.#message(chat, false, words);
        const command = /^\/\w+/.exec(words)?.[0];
        if (command) message.entities = [{ offset: 0, length: command.length, type: "bot_command" }];
        this.#updates.push({ update_id: this.#nextUpdate++, message });
        this.#poll?.answer();
        this.onChange();
    }

    /** Handler for serveHttp. */
    handle = (r, reply) => {
        const [, token, method] = /^\/bot([^/]+)\/(\w+)$/.exec(r.path) ?? [];
        if (!token) return { status: 302, headers: { Location: "https://core.telegram.org/bots" } };
        if (token !== BOT_TOKEN) return bad(401, "Unauthorized");
        let p;
        try {
            p = parameters(r);
        } catch {
            return bad(400, "Bad Request: can't parse JSON object");
        }
        switch (method.toLowerCase()) {
            case "getme":
                return good({ id: 123456789, is_bot: true, first_name: "Simupico", username: "simupico_bot", can_join_groups: true, can_read_all_group_messages: false, supports_inline_queries: false });
            case "getupdates":
                return this.#getUpdates(p, r, reply);
            case "sendmessage":
                return this.#send(p);
            case "sendchataction":
            case "deletewebhook":
                return good(true);
            default:
                return bad(404, "Not Found");
        }
    };

    #send({ chat_id, text: words }) {
        const chat = Number(chat_id);
        if (!this.#chats.has(chat)) return bad(400, "Bad Request: chat not found");
        if (!String(words ?? "").trim()) return bad(400, "Bad Request: message text is empty");
        if (String(words).length > MAX_TEXT) return bad(400, "Bad Request: message is too long");
        return good(this.#message(chat, true, String(words)));
    }

    #getUpdates({ offset = 0, limit = 100, timeout = 0 }, request, reply) {
        offset = Number(offset);
        // A newer poll ends the one that still waits, of a board that was reset perhaps.
        this.#poll?.end(bad(409, "Conflict: terminated by other getUpdates request; make sure that only one bot instance is running"));
        if (offset > 0) this.#updates = this.#updates.filter((u) => u.update_id >= offset);
        else if (offset < 0) this.#updates = this.#updates.slice(offset);
        this.onChange();
        const now = () => good(this.#updates.slice(0, Number(limit)));
        const ms = Math.min(Number(timeout), MAX_POLL_S) * 1000;
        if (this.#updates.length || !(ms > 0)) return now();
        const end = (response) => {
            this.net.cancel(timer);
            this.#poll = null;
            this.onChange();
            if (response) reply(response);
        };
        const timer = this.net.after(ms, () => end(now()));
        this.#poll = { end, answer: () => end(now()) };
        request.onGone = () => end();
        this.onChange();
        return undefined;
    }
}
