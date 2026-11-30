/**
 * The bridge's invariant, as tests: it adds no tools and changes nothing except the one documented
 * field. A bridge that re-declared tools would be the second implementation `app/mcp.py` exists to
 * prevent, and the drift would show up as an agent calling a tool the conductor does not have.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { endpointUrl, withGithubToken, GITHUB_TOKEN_TOOLS } from './bridge.js';
test('a message is returned by IDENTITY when there is nothing to fill', () => {
    // reference equality is the strongest statement of "unmodified" available
    const msg = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
    assert.equal(withGithubToken(msg, 'gho_x'), msg);
    assert.equal(withGithubToken(msg, undefined), msg);
});
test('every tool outside the documented five is forwarded unmodified', () => {
    for (const name of [
        'create_app',
        'propose_spec',
        'accept_spec',
        'start_build',
        'app_status',
        'app_spec',
        'stop_build',
        'preview_url',
        'list_apps',
    ]) {
        const msg = {
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/call',
            params: { name, arguments: { project_id: 'p' } },
        };
        assert.equal(withGithubToken(msg, 'gho_x'), msg, `${name} was modified`);
    }
});
test('the device-loop tools get the token filled in', () => {
    for (const name of GITHUB_TOKEN_TOOLS) {
        const msg = {
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/call',
            params: { name, arguments: { project_id: 'p' } },
        };
        const sent = withGithubToken(msg, 'gho_x');
        assert.notEqual(sent, msg);
        assert.equal(sent.params.arguments.github_token, 'gho_x');
        assert.equal(sent.params.arguments.project_id, 'p', 'other arguments must survive');
        assert.equal(msg.params.arguments.github_token, undefined, 'the caller object must not be mutated');
    }
});
test('app_links gets it too, because without it the device links are missing', () => {
    const msg = {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'app_links', arguments: { project_id: 'p' } },
    };
    assert.equal(withGithubToken(msg, 'gho_x').params.arguments.github_token, 'gho_x');
});
test('a token the CALLER supplied always wins', () => {
    const msg = {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'ci_status', arguments: { project_id: 'p', github_token: 'gho_caller' } },
    };
    assert.equal(withGithubToken(msg, 'gho_config'), msg);
});
test('with no configured token nothing is filled, so the conductor explains the absence', () => {
    const msg = {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'ci_status', arguments: { project_id: 'p' } },
    };
    assert.equal(withGithubToken(msg, undefined), msg);
});
test('a base url and a full endpoint url both resolve to the endpoint', () => {
    assert.equal(endpointUrl('https://api.kmpilot.dev'), 'https://api.kmpilot.dev/mcp');
    assert.equal(endpointUrl('https://api.kmpilot.dev/'), 'https://api.kmpilot.dev/mcp');
    assert.equal(endpointUrl('https://api.kmpilot.dev/mcp'), 'https://api.kmpilot.dev/mcp');
    assert.equal(endpointUrl('http://127.0.0.1:8000/mcp/'), 'http://127.0.0.1:8000/mcp');
});
