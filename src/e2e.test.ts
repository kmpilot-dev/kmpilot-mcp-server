/**
 * The bridge as a PROCESS: stdio in, an HTTP POST out, the conductor's bytes back on stdout.
 *
 * The unit tests above cover the one transformation. They say nothing about whether the thing runs,
 * sends the bearer, or answers a notification — which is the class of defect this repo has shipped
 * before (a pre-gate whose boot handshake was never consumed, so every response arrived one behind).
 * So this spawns the real binary against a real socket.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), 'index.js');

interface Seen {
  auth?: string;
  body: unknown;
}

async function withConductor(
  handler: (body: any, res: ServerResponse) => void,
  run: (url: string, seen: Seen[]) => Promise<void>,
) {
  const seen: Seen[] = [];
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c as Buffer));
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString());
      seen.push({ auth: req.headers.authorization as string | undefined, body });
      handler(body, res);
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as { port: number };
  try {
    await run(`http://127.0.0.1:${port}/mcp`, seen);
  } finally {
    server.close();
  }
}

/** Write lines to the bridge, close stdin, collect stdout. */
function pipe(url: string, lines: string[], env: Record<string, string> = {}): Promise<string[]> {
  const proc = spawn(process.execPath, [BIN], {
    env: { ...process.env, KMPILOT_TOKEN: 'kmp_testtoken', KMPILOT_URL: url, ...env },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let out = '';
  proc.stdout.on('data', (d) => (out += d.toString()));
  for (const l of lines) proc.stdin.write(l + '\n');
  proc.stdin.end();
  return once(proc, 'exit').then(() => out.split('\n').filter((x) => x.trim()));
}

test('a request is forwarded with the bearer and the answer comes back verbatim', async () => {
  await withConductor(
    (body, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({ jsonrpc: '2.0', id: body.id, result: { tools: [{ name: 'app_links' }] } }),
      );
    },
    async (url, seen) => {
      const lines = await pipe(url, [
        JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'tools/list' }),
      ]);
      assert.equal(seen.length, 1);
      assert.equal(seen[0].auth, 'Bearer kmp_testtoken');
      assert.deepEqual(seen[0].body, { jsonrpc: '2.0', id: 7, method: 'tools/list' });
      assert.equal(lines.length, 1);
      // byte-identical to what the conductor sent: the bridge declares no tools of its own
      assert.deepEqual(JSON.parse(lines[0]), {
        jsonrpc: '2.0',
        id: 7,
        result: { tools: [{ name: 'app_links' }] },
      });
    },
  );
});

test('a notification is forwarded and gets NO answer', async () => {
  await withConductor(
    (_body, res) => {
      res.writeHead(202);
      res.end('');
    },
    async (url, seen) => {
      const lines = await pipe(url, [
        JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
      ]);
      assert.equal(seen.length, 1, 'the notification must still reach the conductor');
      assert.deepEqual(lines, [], 'answering a notification breaks clients');
    },
  );
});

test('the configured GitHub token reaches the device tool, and only it', async () => {
  await withConductor(
    (body, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result: { isError: false } }));
    },
    async (url, seen) => {
      await pipe(
        url,
        [
          JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/call',
            params: { name: 'ci_status', arguments: { project_id: 'p' } },
          }),
          JSON.stringify({
            jsonrpc: '2.0',
            id: 2,
            method: 'tools/call',
            params: { name: 'start_build', arguments: { project_id: 'p' } },
          }),
        ],
        { KMPILOT_GITHUB_TOKEN: 'gho_fromconfig' },
      );
      const byId = new Map(seen.map((s) => [(s.body as any).id, s.body as any]));
      assert.equal(byId.get(1).params.arguments.github_token, 'gho_fromconfig');
      assert.equal(
        byId.get(2).params.arguments.github_token,
        undefined,
        'start_build must not be touched',
      );
    },
  );
});

test('an unreachable conductor is a readable JSON-RPC error, not a hang', async () => {
  // nothing is listening on this port
  const lines = await pipe('http://127.0.0.1:9/mcp', [
    JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/list' }),
  ]);
  assert.equal(lines.length, 1);
  const msg = JSON.parse(lines[0]);
  assert.equal(msg.id, 3);
  assert.match(msg.error.message, /could not reach the conductor/);
});

test('no token is a refusal at startup, not a 401 on every call', async () => {
  const proc = spawn(process.execPath, [BIN], {
    env: { ...process.env, KMPILOT_TOKEN: '', KMPILOT_URL: 'http://127.0.0.1:1/mcp' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let err = '';
  proc.stderr.on('data', (d) => (err += d.toString()));
  const [code] = (await once(proc, 'exit')) as [number];
  assert.equal(code, 1);
  assert.match(err, /KMPILOT_TOKEN is not set/);
});
