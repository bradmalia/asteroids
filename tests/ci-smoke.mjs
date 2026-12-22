import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const STATIC_FILES = new Map([
    ['/index.html', { file: 'index.html', type: 'text/html; charset=utf-8' }],
    ['/game.js', { file: 'game.js', type: 'text/javascript; charset=utf-8' }],
    ['/style.css', { file: 'style.css', type: 'text/css; charset=utf-8' }],
]);

function getFreePort() {
    return new Promise((resolve, reject) => {
        const srv = net.createServer();
        srv.on('error', reject);
        srv.listen(0, '127.0.0.1', () => {
            const { port } = srv.address();
            srv.close(() => resolve(port));
        });
    });
}

async function waitForHealth(url, timeoutMs = 10000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        try {
            const res = await fetch(url);
            if (res.ok) {
                const body = await res.json();
                if (body && body.ok === true) return;
            }
        } catch {
            // retry until ready
        }
        await new Promise((r) => setTimeout(r, 150));
    }
    throw new Error(`Timed out waiting for leaderboard health check at ${url}`);
}

function readRequestBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => resolve(Buffer.concat(chunks)));
        req.on('error', reject);
    });
}

async function run() {
    console.log('[1/5] Running syntax checks...');
    execFileSync('node', ['--check', path.join(ROOT_DIR, 'game.js')], { stdio: 'inherit' });
    execFileSync('python3', ['-m', 'py_compile', path.join(ROOT_DIR, 'services/asteroids-leaderboard/server.py')], { stdio: 'inherit' });

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'asteroids-ci-'));
    const dbPath = path.join(tmpDir, 'leaderboard.db');
    const apiPort = await getFreePort();
    let apiProc = null;
    let webServer = null;
    let browser = null;

    const pageErrors = [];
    const consoleDiagnostics = [];
    const failedRequests = [];

    try {
        console.log('[2/5] Starting local leaderboard API server...');
        apiProc = spawn('python3', [path.join(ROOT_DIR, 'services/asteroids-leaderboard/server.py')], {
            env: {
                ...process.env,
                HOST: '127.0.0.1',
                PORT: String(apiPort),
                LEADERBOARD_DB: dbPath,
            },
            stdio: ['ignore', 'pipe', 'pipe'],
        });

        let apiStderr = '';
        apiProc.stderr.on('data', (chunk) => {
            apiStderr += chunk.toString();
        });

        try {
            await waitForHealth(`http://127.0.0.1:${apiPort}/health`);
        } catch (err) {
            throw new Error(`${err.message}\n${apiStderr}`);
        }

        console.log('[3/5] Starting local static + API proxy server...');
        webServer = http.createServer(async (req, res) => {
            try {
                const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');

                if (reqUrl.pathname.startsWith('/asteroids/api/')) {
                    const targetPath = reqUrl.pathname.slice('/asteroids/api'.length) + reqUrl.search;
                    const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await readRequestBody(req);
                    const headers = {};
                    if (req.headers['content-type']) headers['content-type'] = req.headers['content-type'];
                    const upstream = await fetch(`http://127.0.0.1:${apiPort}${targetPath}`, {
                        method: req.method,
                        headers,
                        body,
                    });
                    res.writeHead(upstream.status, {
                        'Content-Type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
                        'Cache-Control': 'no-store',
                    });
                    const buf = Buffer.from(await upstream.arrayBuffer());
                    res.end(buf);
                    return;
                }

                let relPath = reqUrl.pathname;
                if (relPath === '/asteroids') {
                    res.writeHead(302, { Location: '/asteroids/' });
                    res.end();
                    return;
                }
                if (relPath.startsWith('/asteroids/')) {
                    relPath = relPath.slice('/asteroids'.length);
                }
                if (relPath === '/' || relPath === '') {
                    relPath = '/index.html';
                }

                const entry = STATIC_FILES.get(relPath);
                if (!entry) {
                    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                    res.end('Not found');
                    return;
                }

                const filePath = path.join(ROOT_DIR, entry.file);
                const content = fs.readFileSync(filePath);
                res.writeHead(200, { 'Content-Type': entry.type });
                res.end(content);
            } catch (err) {
                res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end(String(err));
            }
        });

        await new Promise((resolve, reject) => {
            webServer.on('error', reject);
            webServer.listen(0, '127.0.0.1', resolve);
        });
        const webPort = webServer.address().port;
        const baseUrl = `http://127.0.0.1:${webPort}`;

        console.log('[4/5] Verifying leaderboard API endpoints...');
        const healthRes = await fetch(`${baseUrl}/asteroids/api/health`);
        assert.equal(healthRes.status, 200, 'GET /asteroids/api/health should return 200');
        const healthJson = await healthRes.json();
        assert.equal(healthJson.ok, true, 'health payload should have ok: true');

        const postRes = await fetch(`${baseUrl}/asteroids/api/scores`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ initials: 'ace', score: 12345 }),
        });
        assert.equal(postRes.status, 201, 'POST valid score should return 201');
        const postJson = await postRes.json();
        assert.equal(postJson.entry.initials, 'ACE', 'initials should be sanitized to uppercase');
        assert.equal(postJson.entry.score, 12345, 'score should match submitted value');

        const badPostRes = await fetch(`${baseUrl}/asteroids/api/scores`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ initials: 'BAD', score: -5 }),
        });
        assert.equal(badPostRes.status, 400, 'POST negative score should return 400');

        const scoresRes = await fetch(`${baseUrl}/asteroids/api/scores?limit=5`);
        assert.equal(scoresRes.status, 200, 'GET /asteroids/api/scores should return 200');
        const scoresJson = await scoresRes.json();
        assert.ok(Array.isArray(scoresJson.scores), 'scores should be an array');
        assert.ok(
            scoresJson.scores.some((s) => s.initials === 'ACE' && s.score === 12345),
            'GET scores should include submitted ACE / 12345 entry'
        );

        console.log('[5/5] Running Playwright browser smoke test...');
        browser = await chromium.launch({
            headless: true,
            args: [
                '--use-gl=angle',
                '--use-angle=swiftshader',
                '--enable-webgl',
                '--enable-unsafe-swiftshader',
                '--ignore-gpu-blocklist',
            ],
        });

        const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
        page.on('pageerror', (err) => pageErrors.push(err.message));
        page.on('console', (msg) => {
            const type = msg.type();
            if (type === 'error' || type === 'warning') {
                consoleDiagnostics.push(`[${type}] ${msg.text()}`);
            }
        });
        page.on('requestfailed', (req) => {
            const reason = req.failure()?.errorText || 'unknown error';
            failedRequests.push(`${req.method()} ${req.url()} (${reason})`);
        });

        await page.goto(`${baseUrl}/asteroids/`, { waitUntil: 'domcontentloaded' });

        await page.waitForFunction(() => {
            const el = document.getElementById('version-tag');
            return el && el.textContent && el.textContent.trim() !== 'v0.0.0';
        }, undefined, { timeout: 30000 });

        const title = await page.title();
        assert.equal(title, 'Modern Asteroids 3D');
        assert.equal(await page.locator('#overlay').isVisible(), true, '#overlay should be visible');
        assert.equal(await page.locator('#home-link').count(), 1, '#home-link should be attached');

        await page.click('#leaderboard-btn');
        await page.waitForFunction(() => {
            const el = document.getElementById('lb-list');
            return el && el.textContent.includes('ACE') && el.textContent.includes('12,345');
        }, undefined, { timeout: 10000 });

        const offlineNoteCount = await page.locator('.lb-note').count();
        assert.equal(offlineNoteCount, 0, 'Leaderboard should load from API without offline fallback');

        if (process.env.SMOKE_SCREENSHOT) {
            fs.mkdirSync(path.dirname(process.env.SMOKE_SCREENSHOT), { recursive: true });
            await page.screenshot({ path: process.env.SMOKE_SCREENSHOT });
            console.log(`Saved smoke screenshot to ${process.env.SMOKE_SCREENSHOT}`);
        }

        await page.click('#close-lb-btn');
        assert.equal(await page.locator('#leaderboard-overlay').isVisible(), false, 'Leaderboard should close');

        await page.click('#start-btn');
        assert.equal(await page.locator('#hud').isVisible(), true, '#hud should be visible after start');
        assert.match(await page.locator('#score').innerText(), /Score:\s*0/, '#score should show 0 on start');
        assert.match(await page.locator('#lives').innerText(), /Lives:\s*3/, '#lives should show 3 on start');
        const canvasBox = await page.locator('#game-canvas').boundingBox();
        assert.ok(canvasBox && canvasBox.width > 0 && canvasBox.height > 0, '#game-canvas should have non-zero size');

        assert.deepEqual(pageErrors, [], `Unexpected pageerror(s): ${pageErrors.join('; ')}`);

        console.log('CI smoke test PASSED.');
    } catch (err) {
        if (pageErrors.length > 0) {
            console.error('Browser pageerror(s):\n  - ' + pageErrors.join('\n  - '));
        }
        if (consoleDiagnostics.length > 0) {
            console.error('Browser console warnings/errors:\n  - ' + consoleDiagnostics.join('\n  - '));
        }
        if (failedRequests.length > 0) {
            console.error('Failed network request(s):\n  - ' + failedRequests.join('\n  - '));
        }
        throw err;
    } finally {
        if (browser) await browser.close();
        if (webServer) await new Promise((resolve) => webServer.close(resolve));
        if (apiProc && !apiProc.killed) {
            apiProc.kill('SIGTERM');
            await new Promise((resolve) => {
                apiProc.once('exit', resolve);
                setTimeout(resolve, 2000).unref();
            });
        }
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
}

run().catch((err) => {
    console.error('CI smoke test FAILED:', err);
    process.exit(1);
});
