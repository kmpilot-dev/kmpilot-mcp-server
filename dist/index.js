#!/usr/bin/env node
/**
 * stdio -> a KMPilot conductor's `POST /mcp`.
 *
 * For clients that install an MCP server by COMMAND rather than by URL (`codex mcp add kmpilot --
 * npx -y @kmpilot/mcp-server`), and for pointing at a conductor running on localhost without
 * hand-editing a URL into every client's config.
 *
 * The Claude Code plugin does NOT use this: it talks to the hosted endpoint directly over http,
 * because a plugin can interpolate the token into a header. Shipping the bridge as the main path
 * would be a second route into the same work for no gain.
 *
 * Config, all by environment (a client config sets these; nothing is read from a file):
 *   KMPILOT_TOKEN         required - a `kmp_` access token from Account -> Agents
 *   KMPILOT_URL           default https://api.kmpilot.dev/mcp (a base without /mcp also works)
 *   KMPILOT_GITHUB_TOKEN  optional - filled into the device-loop tools' arguments; see bridge.ts
 */
import { createInterface } from 'node:readline';
import { endpointUrl, transportError, withGithubToken } from './bridge.js';
const token = process.env.KMPILOT_TOKEN;
if (!token) {
    // A bridge that started without a token would answer 401 to every call and look like a broken
    // conductor. Fail here, where the message is read.
    process.stderr.write('KMPILOT_TOKEN is not set. Mint one at Account -> Agents on kmpilot.dev; it is shown once.\n');
    process.exit(1);
}
const url = endpointUrl(process.env.KMPILOT_URL ?? 'https://api.kmpilot.dev/mcp');
const githubToken = process.env.KMPILOT_GITHUB_TOKEN;
const out = (line) => process.stdout.write(line + '\n');
async function forward(msg) {
    const body = withGithubToken(msg, githubToken);
    let res;
    try {
        res = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(body),
        });
    }
    catch (e) {
        // A notification has no id and must get no response, even on failure.
        if (msg.id !== undefined)
            out(transportError(msg.id, e instanceof Error ? e.message : String(e)));
        return;
    }
    const text = await res.text();
    if (msg.id === undefined)
        return; // JSON-RPC: answering a notification breaks clients
    if (!text) {
        out(transportError(msg.id, `the conductor answered ${res.status} with an empty body`));
        return;
    }
    // Forwarded VERBATIM. Not parsed and re-serialised: a round-trip through an object is a chance to
    // change a number's shape or drop a field the client needed.
    out(text.trim());
}
const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
const inFlight = [];
rl.on('line', (line) => {
    const raw = line.trim();
    if (!raw)
        return;
    let msg;
    try {
        msg = JSON.parse(raw);
    }
    catch {
        out(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }));
        return;
    }
    inFlight.push(forward(msg));
});
rl.on('close', () => {
    void Promise.allSettled(inFlight).then(() => process.exit(0));
});
