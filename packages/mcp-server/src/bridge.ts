/**
 * The bridge's whole behaviour, as pure functions so it can be tested without a socket.
 *
 * THIS IS A PIPE, NOT A SERVER. `app/mcp.py` is transport and nothing else — every tool's handler
 * IS an existing conductor endpoint, asserted by a test on each handler's module — because a second
 * implementation of a tool is how one silently becomes the live one. The bridge inherits that rule:
 * it forwards JSON-RPC verbatim and declares NO tools of its own. `tools/list` is whatever the
 * conductor answered. That is also why the MCP SDK is not a dependency here: an SDK invites you to
 * register tools locally, and the moment you do, the two front-ends can disagree.
 */

/** The only four tools whose GitHub token is a TOOL ARGUMENT rather than a header.
 *
 * The conductor stores no GitHub token for anyone, so these take the user's own PAT per call. A
 * header cannot carry it, which is the one thing a bridge can do that a plain HTTP MCP config
 * cannot: fill it from its own configuration so the agent never has to hold the user's credential
 * or type it into a tool call where it would land in the transcript.
 */
export const GITHUB_TOKEN_TOOLS = [
  'sync_to_github',
  'ci_status',
  'rerun_device_builds',
  'install_link',
] as const;

/** Also `app_links`, where the token is OPTIONAL: without it the browser preview still comes back
 * and the device links report why they are missing. Filling it when we have one turns a partial
 * answer into the complete one, so it belongs here too. */
export const GITHUB_TOKEN_OPTIONAL_TOOLS = ['app_links'] as const;

const FILLABLE: ReadonlySet<string> = new Set<string>([
  ...GITHUB_TOKEN_TOOLS,
  ...GITHUB_TOKEN_OPTIONAL_TOOLS,
]);

export interface JsonRpc {
  jsonrpc?: string;
  id?: unknown;
  method?: string;
  params?: Record<string, unknown>;
}

/**
 * The ONE documented modification this bridge makes, and nothing else.
 *
 * Returns the message to forward. It fills `github_token` only when: the method is `tools/call`,
 * the tool is one of the five above, a token is configured, and the caller did NOT supply one. A
 * value the caller passed always wins — a bridge that overwrote it would silently use the wrong
 * account. Every other message, including every other tool, is returned UNCHANGED (the same object
 * identity, so "unmodified" is testable by reference).
 */
export function withGithubToken(msg: JsonRpc, githubToken: string | undefined): JsonRpc {
  if (!githubToken) return msg;
  if (msg.method !== 'tools/call') return msg;
  const params = msg.params as { name?: unknown; arguments?: Record<string, unknown> } | undefined;
  const name = params?.name;
  if (typeof name !== 'string' || !FILLABLE.has(name)) return msg;
  const args = params?.arguments ?? {};
  if (args.github_token) return msg;
  return { ...msg, params: { ...params, arguments: { ...args, github_token: githubToken } } };
}

/** Frame a JSON-RPC error the way a client can read when the conductor is unreachable. A bridge
 * that died on a connection refusal would look to the client like a hung server. */
export function transportError(id: unknown, detail: string): string {
  return JSON.stringify({
    jsonrpc: '2.0',
    id: id ?? null,
    error: { code: -32000, message: `kmpilot bridge could not reach the conductor: ${detail}` },
  });
}

/** `KMPILOT_URL` may be given as the conductor's base or as the full endpoint; both are common in a
 * client config and getting it wrong is a 404 the user cannot diagnose. */
export function endpointUrl(raw: string): string {
  const base = raw.replace(/\/+$/, '');
  return base.endsWith('/mcp') ? base : `${base}/mcp`;
}
