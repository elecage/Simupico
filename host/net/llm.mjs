// The two services that run a model: the Claude API on the Internet and Ollama
// on the PC. Both ask host/net/model.mjs, so what they say is made up.
import { json } from "./http.mjs";
import { text } from "./packet.mjs";
import { think, tokens } from "./model.mjs";

export const API_KEY = "sk-ant-simupico";
/** What `ollama pull` has fetched to the PC. */
export const OLLAMA_MODELS = ["gemma4:e4b"];
const KEEP = 60;

class ApiError extends Error {
    constructor(status, type, message) {
        super(message);
        Object.assign(this, { status, type });
    }
}
const wrong = (message) => new ApiError(400, "invalid_request_error", message);

const plain = (content) => (typeof content === "string" ? content : (content ?? []).filter((b) => b.type === "text").map((b) => b.text).join("\n"));

/** The Messages API's list as model.mjs wants it; refuses what the API refuses. */
export function fromClaude(messages) {
    if (!Array.isArray(messages) || !messages.length) throw wrong("messages: at least one message is required");
    if (messages[0].role !== "user") throw wrong("messages: first message must use the \"user\" role");
    const out = [];
    let open = new Map();
    messages.forEach((m, i) => {
        if (m.role !== "user" && m.role !== "assistant") throw wrong(`messages.${i}.role: Input should be 'user' or 'assistant'`);
        const blocks = typeof m.content === "string" ? [] : (m.content ?? []);
        if (m.role === "assistant") {
            const uses = blocks.filter((b) => b.type === "tool_use");
            open = new Map(uses.map((b) => [b.id, b]));
            out.push({ role: "assistant", text: plain(m.content), calls: uses.map((b) => [b.name, b.input]) });
            return;
        }
        for (const b of blocks.filter((x) => x.type === "tool_result")) {
            const use = open.get(b.tool_use_id);
            if (!use) throw wrong(`messages.${i}.content.0: unexpected \`tool_use_id\` found in \`tool_result\` blocks: ${b.tool_use_id}. Each \`tool_result\` block must have a corresponding \`tool_use\` block in the previous message.`);
            open.delete(b.tool_use_id);
            out.push({ role: "tool", name: use.name, args: use.input, content: plain(b.content) });
        }
        if (open.size) throw wrong(`messages.${i}: \`tool_use\` ids were found without \`tool_result\` blocks immediately after: ${[...open.keys()].join(", ")}. Each \`tool_use\` block must have a corresponding \`tool_result\` block in the next message.`);
        const words = plain(m.content);
        if (words) out.push({ role: "user", text: words });
        else if (!blocks.length) throw wrong(`messages.${i}: user messages must have non-empty content`);
    });
    if (out.at(-1).role === "assistant") throw wrong("This model does not support assistant message prefill. The conversation must end with a user message.");
    return out;
}

/** Text cut to about `max` tokens. */
function cut(words, max) {
    let s = words;
    while (s && tokens(s) > max) s = s.slice(0, Math.floor((s.length * max) / tokens(s)));
    return s;
}

export class Models {
    /** False: the API is overloaded and says so. */
    up = true;
    /** Requests: `{at, who, asked, answered, input, output, status}`. */
    log = [];
    onChange = () => {};
    #last = 0;

    constructor(net) {
        this.net = net;
    }

    #note(entry) {
        this.log.push({ at: this.net.now, input: 0, output: 0, ...entry });
        if (this.log.length > KEEP) this.log.shift();
        this.onChange();
    }

    #asked(history) {
        const m = history.at(-1);
        return m.role === "tool" ? `${m.name} → ${m.content}` : m.text;
    }

    #answered(r) {
        return r.calls ? r.calls.map(([name, args]) => `${name}(${JSON.stringify(args)})`).join(", ") : r.text;
    }

    /** POST /v1/messages; the answer comes when the "model" has finished it. */
    claude = (r, reply) => {
        try {
            const { body, history } = this.#check(r);
            const answer = think(history, body.tools ?? []);
            const input = tokens(body.system ?? "") + tokens(body.tools ?? "") + tokens(body.messages);
            let content = answer.calls
                ? answer.calls.map(([name, args]) => ({ type: "tool_use", id: `toolu_sim${String(++this.#last).padStart(6, "0")}`, name, input: args }))
                : [{ type: "text", text: answer.text }];
            let stop = answer.calls ? "tool_use" : "end_turn";
            let output = answer.calls ? tokens(content) : tokens(answer.text);
            if (output > body.max_tokens) {
                output = body.max_tokens;
                stop = "max_tokens";
                content = answer.calls ? [{ ...content[0], input: {} }] : [{ type: "text", text: cut(answer.text, output) }];
            }
            this.#note({ who: "Claude API", asked: this.#asked(history), answered: this.#answered(answer), input, output, status: 200 });
            // Until the first word, and then word by word: an estimate.
            const value = { id: `msg_sim${String(++this.#last).padStart(6, "0")}`, type: "message", role: "assistant", model: body.model, content, stop_reason: stop, stop_sequence: null, usage: { input_tokens: input, output_tokens: output } };
            this.net.after(500 + 10 * output, () => reply(json(value)));
            return undefined;
        } catch (e) {
            if (!(e instanceof ApiError)) throw e;
            this.#note({ who: "Claude API", asked: "", answered: e.message, status: e.status });
            return json({ type: "error", error: { type: e.type, message: e.message } }, e.status);
        }
    };

    #check(r) {
        if (r.path !== "/v1/messages") throw new ApiError(404, "not_found_error", "Not Found");
        if (r.method !== "POST") throw new ApiError(405, "invalid_request_error", "Method Not Allowed");
        if (!r.headers["x-api-key"]) throw new ApiError(401, "authentication_error", "x-api-key header is required");
        if (r.headers["x-api-key"] !== API_KEY) throw new ApiError(401, "authentication_error", "invalid x-api-key");
        if (!r.headers["anthropic-version"]) throw wrong("anthropic-version: header is required");
        if (!this.up) throw new ApiError(529, "overloaded_error", "Overloaded");
        let body;
        try {
            body = JSON.parse(text(r.body));
        } catch {
            throw wrong("The request body is not valid JSON");
        }
        if (typeof body.model !== "string") throw wrong("model: Field required");
        if (!/^claude-/.test(body.model)) throw new ApiError(404, "not_found_error", `model: ${body.model}`);
        if (!(body.max_tokens >= 1)) throw wrong("max_tokens: Field required");
        return { body, history: fromClaude(body.messages) };
    }

    /** Ollama's POST /api/chat, without streaming. */
    ollama = (r, reply) => {
        if (r.method === "GET" && r.path === "/") return { body: "Ollama is running" };
        if (r.method === "GET" && r.path === "/api/tags") return json({ models: OLLAMA_MODELS.map((name) => ({ name, model: name })) });
        if (r.method !== "POST" || r.path !== "/api/chat") return { status: 404, body: "404 page not found" };
        let body;
        try {
            body = JSON.parse(text(r.body));
        } catch {
            return json({ error: "invalid character in request body" }, 400);
        }
        const refuse = (status, error) => {
            this.#note({ who: "Ollama", asked: "", answered: error, status });
            return json({ error }, status);
        };
        if (!OLLAMA_MODELS.includes(body.model)) return refuse(404, `model '${body.model}' not found`);
        if (body.stream !== false) return refuse(501, "not simulated: streaming; send \"stream\": false");
        const history = [];
        let open = [];
        for (const m of body.messages ?? []) {
            if (m.role === "assistant") {
                open = (m.tool_calls ?? []).map((c) => c.function);
                history.push({ role: "assistant", text: m.content ?? "", calls: open.map((f) => [f.name, f.arguments]) });
            } else if (m.role === "tool") {
                const at = open.findIndex((f) => f.name === m.tool_name);
                const [use] = open.splice(Math.max(at, 0), 1);
                history.push({ role: "tool", name: m.tool_name ?? use?.name ?? "", args: use?.arguments ?? {}, content: m.content });
            } else if (m.role === "user") history.push({ role: "user", text: m.content });
        }
        if (!history.length || history.at(-1).role === "assistant") return json({ model: body.model, message: { role: "assistant", content: "" }, done: true, done_reason: "stop" });
        const answer = think(history, (body.tools ?? []).map(({ function: f }) => ({ name: f.name, description: f.description, input_schema: f.parameters })));
        const input = tokens(body.messages) + tokens(body.tools ?? "");
        const output = tokens(answer.calls ?? answer.text);
        this.#note({ who: "Ollama", asked: this.#asked(history), answered: this.#answered(answer), input, output, status: 200 });
        const message = { role: "assistant", content: answer.text ?? "", ...(answer.calls ? { tool_calls: answer.calls.map(([name, args]) => ({ function: { name, arguments: args } })) } : {}) };
        const value = { model: body.model, created_at: new Date(this.net.wall() * 1000).toISOString(), message, done: true, done_reason: "stop", prompt_eval_count: input, eval_count: output };
        // A PC without a fast graphics card: an estimate.
        this.net.after(1000 + input + 40 * output, () => reply(json(value)));
        return undefined;
    };
}

const MAX_STEPS = 4;

/**
 * The agent of chapter 36: it runs on the PC, asks the model, and calls the
 * tools a board offers at `/tools` and `/call`.
 */
export class PcAgent {
    /** The conversation: `{at, who: "me" | "agent" | "tool", text}`. */
    log = [];
    busy = false;
    onChange = () => {};
    #history = [];

    constructor(net, pc) {
        Object.assign(this, { net, pc });
    }

    #say(who, words) {
        this.log.push({ at: this.net.now, who, text: words });
        if (this.log.length > KEEP) this.log.shift();
        this.onChange();
    }

    /** One request to the board; `good(value)` or the end of the conversation. */
    #fetch({ ip, token }, path, body, good) {
        const headers = { "X-Token": token, ...(body ? { "Content-Type": "application/json" } : {}) };
        this.pc.fetch(`http://${ip}${path}`, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body) }, (r) => {
            if (r.error) return this.#end("error", r.error);
            if (r.status !== 200) return this.#end("error", `HTTP ${r.status}`);
            let value;
            try {
                value = JSON.parse(text(r.body));
            } catch {
                return this.#end("error", "JSON");
            }
            good(value);
        });
    }

    #end(who, words) {
        this.busy = false;
        this.#say(who, words);
    }

    /** `ip` and `token` of the board's tool server, and what the person says. */
    ask(ip, token, words) {
        if (this.busy) return;
        this.busy = true;
        this.#say("me", words);
        const board = { ip, token };
        this.#fetch(board, "/tools", undefined, (tools) => this.#step(board, tools, [{ role: "user", text: words }], 0));
    }

    #step(board, tools, turn, step) {
        this.net.after(700, () => {
            const answer = think([...this.#history, ...turn], tools);
            if (!answer.calls) {
                this.#history = [...this.#history, turn[0], { role: "assistant", text: answer.text, calls: [] }].slice(-12);
                return this.#end("agent", answer.text);
            }
            if (step === MAX_STEPS) return this.#end("error", "steps");
            const called = [...turn, { role: "assistant", text: "", calls: answer.calls }];
            const next = (left) => {
                if (!left.length) return this.#step(board, tools, called, step + 1);
                const [name, args] = left[0];
                this.#fetch(board, "/call", { name, args }, (result) => {
                    const content = JSON.stringify(result);
                    this.#say("tool", `${name}(${JSON.stringify(args)}) → ${content}`);
                    called.push({ role: "tool", name, args, content });
                    next(left.slice(1));
                });
            };
            next(answer.calls);
        });
    }
}
