#!/usr/bin/env node
/**
 * E2E consistency test for local game screens & buttons.
 * Runs the real app (Vite dev server) against a mocked Tauri bridge in headless
 * Chromium (Brave / Chrome / Chromium) via raw CDP over Node's built-in WebSocket.
 *
 * Usage: node scripts/e2e-local-game.mjs
 * Env overrides: BROWSER_BIN, E2E_VITE_PORT, E2E_PROXY_PORT, E2E_CDP_PORT
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MOCK_FILE = path.join(ROOT, "scripts", "e2e", "tauri-mock.js");

const VITE_PORT = Number(process.env.E2E_VITE_PORT || 1435);
const PROXY_PORT = Number(process.env.E2E_PROXY_PORT || 1436);
const CDP_PORT = Number(process.env.E2E_CDP_PORT || 9337);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findBrowser() {
    if (process.env.BROWSER_BIN) return process.env.BROWSER_BIN;
    const candidates = [
        "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        "/Applications/Helium.app/Contents/MacOS/Helium",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "/usr/bin/google-chrome",
    ];
    for (const c of candidates) {
        if (fs.existsSync(c)) return c;
    }
    throw new Error("No Chromium-based browser found. Set BROWSER_BIN.");
}

async function fetchJson(url, timeoutMs = 20000) {
    const start = Date.now();
    let lastErr;
    while (Date.now() - start < timeoutMs) {
        try {
            const res = await fetch(url);
            if (res.ok) return await res.json();
            lastErr = new Error(`HTTP ${res.status}`);
        } catch (e) {
            lastErr = e;
        }
        await sleep(200);
    }
    throw new Error(`Timed out fetching ${url}: ${lastErr}`);
}

async function waitForHttp(url, timeoutMs = 30000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        try {
            const res = await fetch(url);
            if (res.ok) {
                await res.text();
                return;
            }
        } catch {
            // retry
        }
        await sleep(200);
    }
    throw new Error(`Timed out waiting for HTTP ${url}`);
}

function createMockProxy() {
    const mockSource = fs.readFileSync(MOCK_FILE, "utf8");
    const target = `http://127.0.0.1:${VITE_PORT}`;
    const server = http.createServer(async (req, res) => {
        try {
            if (req.url === "/__tauri-mock.js") {
                res.writeHead(200, { "content-type": "application/javascript", "cache-control": "no-store" });
                res.end(mockSource);
                return;
            }
            const upstream = await fetch(`${target}${req.url}`, {
                method: req.method,
                headers: { ...req.headers, host: `127.0.0.1:${VITE_PORT}`, "accept-encoding": "identity" },
            });
            const ct = upstream.headers.get("content-type") || "";
            const buf = Buffer.from(await upstream.arrayBuffer());
            if (ct.includes("text/html")) {
                const html = buf.toString("utf8").replace("<head>", '<head><script src="/__tauri-mock.js"></script>');
                res.writeHead(upstream.status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
                res.end(html);
                return;
            }
            const headers = {};
            upstream.headers.forEach((v, k) => {
                if (!["content-encoding", "content-length", "transfer-encoding", "connection"].includes(k)) {
                    headers[k] = v;
                }
            });
            res.writeHead(upstream.status, headers);
            res.end(buf);
        } catch (err) {
            res.writeHead(502);
            res.end(String(err));
        }
    });
    server.on("upgrade", (_req, socket) => socket.destroy());
    return server;
}

class CdpClient {
    constructor(ws) {
        this.ws = ws;
        this.nextId = 1;
        this.pending = new Map();
        ws.addEventListener("message", (ev) => {
            const msg = JSON.parse(typeof ev.data === "string" ? ev.data : Buffer.from(ev.data).toString("utf8"));
            if (msg.id && this.pending.has(msg.id)) {
                const { resolve, reject } = this.pending.get(msg.id);
                this.pending.delete(msg.id);
                if (msg.error) reject(new Error(`${msg.error.message}: ${msg.error.data ?? ""}`));
                else resolve(msg.result);
            }
        });
    }
    static async connect(url) {
        const ws = new WebSocket(url);
        await new Promise((resolve, reject) => {
            ws.addEventListener("open", resolve, { once: true });
            ws.addEventListener("error", reject, { once: true });
        });
        return new CdpClient(ws);
    }
    send(method, params = {}) {
        const id = this.nextId++;
        const promise = new Promise((resolve, reject) => {
            this.pending.set(id, { resolve, reject });
        });
        this.ws.send(JSON.stringify({ id, method, params }));
        return promise;
    }
    close() {
        try { this.ws.close(); } catch { /* ignore */ }
    }
}

async function main() {
    let viteProc;
    let browserProc;
    let proxy;
    let client;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ec-e2e-"));
    const checks = [];
    let failed = 0;

    const assert = (cond, label, extra) => {
        checks.push({ label, ok: Boolean(cond) });
        if (cond) {
            console.log(`  PASS  ${label}`);
        } else {
            failed++;
            console.error(`  FAIL  ${label}`, extra !== undefined ? `\n        ${JSON.stringify(extra)}` : "");
        }
    };

    try {
        const viteBin = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
        viteProc = spawn(
            process.execPath,
            [viteBin, "--port", String(VITE_PORT), "--strictPort", "--host", "127.0.0.1"],
            { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] },
        );
        let viteLog = "";
        viteProc.stdout.on("data", (d) => { viteLog += d.toString(); });
        viteProc.stderr.on("data", (d) => { viteLog += d.toString(); });

        proxy = createMockProxy();
        await new Promise((resolve) => proxy.listen(PROXY_PORT, "127.0.0.1", resolve));
        await waitForHttp(`http://127.0.0.1:${VITE_PORT}/`, 40000);
        await waitForHttp(`http://127.0.0.1:${PROXY_PORT}/`, 10000);

        const browserBin = findBrowser();
        browserProc = spawn(
            browserBin,
            [
                "--headless=new",
                "--disable-gpu",
                "--no-first-run",
                "--no-default-browser-check",
                "--disable-extensions",
                "--no-sandbox",
                `--remote-debugging-port=${CDP_PORT}`,
                "--remote-allow-origins=*",
                `--user-data-dir=${tmpDir}/profile`,
                "--window-size=1440,1000",
                "about:blank",
            ],
            { stdio: ["ignore", "ignore", "pipe"] },
        );
        let browserErr = "";
        browserProc.stderr.on("data", (d) => { browserErr = (browserErr + d.toString()).slice(-4000); });

        const targets = await fetchJson(`http://127.0.0.1:${CDP_PORT}/json/list`, 30000);
        const page = targets.find((t) => t.type === "page");
        if (!page) throw new Error(`No page target in CDP list: ${JSON.stringify(targets)}`);
        client = await CdpClient.connect(page.webSocketDebuggerUrl);
        await client.send("Page.enable");
        await client.send("Runtime.enable");
        await client.send("Emulation.setDeviceMetricsOverride", {
            width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false,
        });

        // Seed player config BEFORE app scripts run: human White vs Stockfish engine Black.
        await client.send("Page.addScriptToEvaluateOnNewDocument", {
            source: `(() => {
                const enginesDir = "/Users/demo/Library/Application Support/org.encroissant.app/engines";
                const engine = {
                    type: "local", id: "sf", name: "Stockfish", version: "19",
                    path: enginesDir + "/stockfish/stockfish-macos-universal",
                    elo: 3635, loaded: true, go: { t: "Depth", c: 18 },
                    settings: [
                        { name: "Threads", value: 2 },
                        { name: "Hash", value: 256 },
                        { name: "MultiPV", value: 3 }
                    ]
                };
                const tc = { seconds: 180000, increment: 2000 };
                localStorage.setItem("game-player1-settings", JSON.stringify({
                    type: "human", name: "Maciek", timeControl: tc, timeUnit: "m", incrementUnit: "s"
                }));
                localStorage.setItem("game-player2-settings", JSON.stringify({
                    type: "engine", name: "Stockfish", engine, go: { t: "Depth", c: 18 },
                    engineSettings: engine.settings, timeUnit: "m", incrementUnit: "s"
                }));
                localStorage.setItem("game-same-time-control", "false");
            })();`,
        });

        const ev = async (expression) => {
            const res = await client.send("Runtime.evaluate", {
                expression,
                awaitPromise: true,
                returnByValue: true,
            });
            if (res.exceptionDetails) {
                throw new Error(
                    `Page JS exception: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}\nExpression: ${expression.slice(0, 200)}`,
                );
            }
            return res.result?.value;
        };

        const waitFor = async (expr, label, timeoutMs = 30000) => {
            const start = Date.now();
            while (Date.now() - start < timeoutMs) {
                try {
                    if (await ev(expr)) return;
                } catch {
                    // page may be reloading
                }
                await sleep(250);
            }
            const snap = await ev(`document.body ? document.body.innerText.slice(0, 600) : 'no body'`).catch(() => "eval failed");
            throw new Error(`Timeout waiting for ${label}.\nPage text: ${snap}\nVite log tail: ${viteLog.slice(-600)}\nBrowser stderr: ${browserErr.slice(-400)}`);
        };


        const mouse = async (type, x, y, extra = {}) => {
            await client.send("Input.dispatchMouseEvent", { type, x, y, ...extra });
        };
        const resignCenter = async () => {
            const rect = await ev(`(() => { const el = document.querySelector('button[data-testid="resign-hold-button"]'); if(!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; })()`);
            if (!rect) throw new Error("Cannot locate Resign button rect");
            return rect;
        };

        // Install page helpers
        const installHelpers = `(() => {
            const sleep = ms => new Promise(r => setTimeout(r, ms));
            const isVis = el => !!(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
            const allBtns = () => [...document.querySelectorAll('button')].filter(isVis);
            const textBtns = (txt) => allBtns().filter(b => b.getAttribute('role') !== 'tab' && b.innerText.trim() === txt);
            window.__e2e = {
                clickText(txt) {
                    const b = textBtns(txt)[0];
                    if (!b) return false;
                    b.click();
                    return true;
                },
                async quickClick(selectorBtn) {
                    selectorBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
                    await sleep(25);
                    selectorBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
                },
                async holdResign(ms = 900) {
                    const b = textBtns('Resign')[0];
                    if (!b) return false;
                    b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
                    await sleep(ms);
                    b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
                    return true;
                },
                snap() {
                    const tabs = [...document.querySelectorAll('[role="tab"]')].filter(isVis).map(t => ({
                        text: t.innerText.trim(),
                        selected: t.getAttribute('aria-selected') === 'true',
                    }));
                    const details = document.querySelector('section[aria-label="Details"]');
                    const detRect = details ? details.getBoundingClientRect() : null;
                    const navBtns = details
                        ? allBtns().filter(b => {
                            if (b.innerText.trim() !== '') return false;
                            const r = b.getBoundingClientRect();
                            return detRect && r.top > detRect.bottom - 170 && r.bottom < detRect.bottom - 30;
                        }).length
                        : 0;
                    const ng = textBtns('New Game')[0];
                    const ngStyle = ng ? getComputedStyle(ng) : null;
                    const rgbMatch = ngStyle ? (ngStyle.backgroundColor.match(/\\d+/g) || []).map(Number) : [];
                    const enginesTab = [...document.querySelectorAll('[role="tab"]')].filter(isVis).find(t => t.innerText.trim() === 'Engines');
                    const enginesBg = enginesTab ? getComputedStyle(enginesTab).backgroundColor : null;
                    const enginesBorderLeft = enginesTab ? getComputedStyle(enginesTab).borderLeftWidth : null;
                    let dividerOrderOk = null;
                    const dividers = [...document.querySelectorAll('*')].filter(e => e.childElementCount === 0 && e.textContent.trim() === 'Engine Settings');
                    const depthInputs = [...document.querySelectorAll('input')].filter(i => i.offsetParent !== null && i.value === 'Depth');
                    if (dividers.length && depthInputs.length) {
                        const divEl = dividers[0];
                        const depthEl = depthInputs[0];
                        dividerOrderOk = divEl.getBoundingClientRect().top < depthEl.getBoundingClientRect().top;
                    }
                    const sw = details ? [...details.querySelectorAll('input[type="checkbox"]')].find(i => i.offsetParent !== null) : null;
                    const rBtn = [...document.querySelectorAll('button[data-testid="resign-hold-button"]')].find(isVis);
                    const idleLbl = rBtn ? rBtn.querySelector('[data-testid="resign-label-idle"]') : null;
                    const hintLbl = rBtn ? rBtn.querySelector('[data-testid="resign-label-hint"]') : null;
                    return {
                        appTabIds: [...document.querySelectorAll('[class*="tabsHeader"] [data-rfd-draggable-id]')].map(el => el.getAttribute('data-rfd-draggable-id')),
                        resignIdleOpacity: idleLbl ? Number(getComputedStyle(idleLbl).opacity) : null,
                        resignHintOpacity: hintLbl ? Number(getComputedStyle(hintLbl).opacity) : null,
                        tabs: tabs.map(t => t.text),
                        selectedTabs: tabs.filter(t => t.selected).map(t => t.text),
                        hasTabList: !!document.querySelector('[role="tablist"]'),
                        startGame: textBtns('Start game').length,
                        resign: [...document.querySelectorAll('button[data-testid="resign-hold-button"]')].filter(isVis).length,
                        newGame: textBtns('New Game').length,
                        newGameVariant: ng ? ng.getAttribute('data-variant') : null,
                        newGameWhite: !!(rgbMatch.length >= 3 && rgbMatch[0] > 230 && rgbMatch[1] > 230 && rgbMatch[2] > 230),
                        liveTextBtns: textBtns('Live analysis').length,
                        stopLiveBtns: textBtns('Stop live').length,
                        analyzeGameBtns: textBtns('Analyze game').length,
                        analyzeGameHasSvg: textBtns('Analyze game')[0] ? !!textBtns('Analyze game')[0].querySelector('svg') : false,
                        navBtns,
                        detailsText: details ? details.innerText : '',
                        hasMovesSection: !!document.querySelector('section[aria-label="Moves"]'),
                        movesSectionText: document.querySelector('section[aria-label="Moves"]')?.innerText || '',
                        bodyHasPlayChess: document.body.innerText.includes('Play Chess'),
                        bodyHasAnalysisTabs: ['Analysis', 'Database', 'Annotate', 'Info'].every(x => tabs.some(t => t.text === x)),
                        enginesTabVisible: !!enginesTab,
                        enginesBg,
                        enginesBorderLeft,
                        switchChecked: sw ? sw.checked : null,
                        dividerOrderOk,
                        lang: localStorage.getItem('i18nextLng'),
                        telemetryStored: localStorage.getItem('telemetry-enabled'),
                        analyzeCalls: window.__analyzeCalls || [],
                        unhandled: (window.__unhandled || []).slice(-25),
                    };
                }
            };
            return true;
        })()`;

        await client.send("Page.addScriptToEvaluateOnNewDocument", { source: installHelpers });
        await client.send("Page.navigate", { url: `http://127.0.0.1:${PROXY_PORT}/` });
        await waitFor(`!!(window.__e2e && window.__e2e.snap) && document.body && document.body.innerText.includes('Play Chess')`, "Start screen (Play Chess)", 60000);

        // ------------------------------------------------------------------
        // STEP 0: Defaults
        // ------------------------------------------------------------------
        console.log("\n[STEP 0] Default language & telemetry");
        const s0 = await ev(`window.__e2e.snap()`);
        assert(s0.lang === "en-US", `Default language is en-US (got ${s0.lang})`);
        assert(s0.telemetryStored === null || s0.telemetryStored === "false", `Anonymous telemetry disabled by default (stored=${s0.telemetryStored})`);

        // ------------------------------------------------------------------
        // STEP 1: Setup screen & Engine Settings divider position
        // ------------------------------------------------------------------
        console.log("\n[STEP 1] Setup screen (settingUp)");
        await ev(`window.__e2e.clickText('Play Chess')`);
        await waitFor(`window.__e2e && window.__e2e.snap().startGame > 0`, "Start game button on setup", 20000);
        if (!(await ev(`!!(window.__e2e && window.__e2e.snap)`).catch(() => false))) await ev(installHelpers);
        const s1 = await ev(`window.__e2e.snap()`);
        assert(s1.startGame === 1, "Start game button is visible", s1);
        assert(s1.resign === 0 && s1.newGame === 0 && s1.analyzeGameBtns === 0 && s1.liveTextBtns === 0, "No Resign / New Game / Analyze game / Live analysis action buttons during setup", s1);
        assert(s1.dividerOrderOk === true, "Engine Settings divider is above Depth option", { dividerOrderOk: s1.dividerOrderOk });

        // ------------------------------------------------------------------
        // STEP 2: Start game -> playing consistency + Live analysis button
        // ------------------------------------------------------------------
        console.log("\n[STEP 2] Playing state & Live analysis button");
        await ev(`window.__e2e.clickText('Start game')`);
        await waitFor(`window.__e2e && window.__e2e.snap().resign > 0`, "Resign button appears (playing)", 20000);
        await sleep(500);
        let sp = await ev(`window.__e2e.snap()`);
        assert(sp.resign === 1, "Resign button visible while playing", sp);
        assert(sp.startGame === 0 && sp.newGame === 0 && sp.analyzeGameBtns === 0, "No Start game / New Game / bottom Analyze game text buttons while playing", sp);
        assert(sp.tabs.join(",") === "Moves,Live analysis" && sp.selectedTabs.join(",") === "Moves", "Top tabs are Moves (selected) and Live analysis during play", sp.tabs);
        assert(sp.liveTextBtns === 1 && sp.stopLiveBtns === 0, "Bottom Live analysis button is present (and not Stop live yet)", sp);
        assert(sp.navBtns === 4, "4 MoveControls navigation buttons present", sp.navBtns);

        // Click bottom Live analysis -> turns Stockfish live on and opens Live tab
        await ev(`window.__e2e.clickText('Live analysis')`);
        await waitFor(`window.__e2e.snap().selectedTabs.includes('Live analysis')`, "Live analysis tab selected", 10000);
        await sleep(800);
        sp = await ev(`window.__e2e.snap()`);
        assert(sp.stopLiveBtns === 1 && sp.liveTextBtns === 0, "Bottom button switches to Stop live while Stockfish live is on", sp);
        assert(sp.switchChecked === true, "Stockfish toggle switch inside panel is checked on", sp.switchChecked);
        assert(sp.analyzeCalls.some((c) => c.goMode && c.goMode.c === 12), "Full Stockfish live runs at depth 12 when enabled", sp.analyzeCalls.slice(-3));

        // Switch back to Moves tab and stop live via bottom button
        await ev(`(() => { const t=[...document.querySelectorAll('[role="tab"]')].find(t=>t.innerText.trim()==='Moves'); t?.click(); })()`);
        await sleep(400);
        sp = await ev(`window.__e2e.snap()`);
        assert(sp.selectedTabs.join(",") === "Moves", "Moves tab selected after switching back", sp.selectedTabs);
        await ev(`window.__e2e.clickText('Stop live')`);
        await sleep(600);
        sp = await ev(`window.__e2e.snap()`);
        assert(sp.liveTextBtns === 1 && sp.stopLiveBtns === 0, "Bottom button switches back to Live analysis after Stop live", sp);

        // ------------------------------------------------------------------
        // STEP 3: R2 hover hint + quick click ignored + hold 800ms resigns (real CDP mouse)
        // ------------------------------------------------------------------
        console.log("\n[STEP 3] Resign R2 hover label & hold-to-confirm (800ms)");
        await mouse("mouseMoved", 5, 5);
        await sleep(200);
        sp = await ev(`window.__e2e.snap()`);
        assert(sp.resignIdleOpacity === 1, "When not hovered, Resign shows 'Resign' label", { idle: sp.resignIdleOpacity, hint: sp.resignHintOpacity });

        let rc = await resignCenter();
        await mouse("mouseMoved", rc.x, rc.y);
        await sleep(200);
        sp = await ev(`window.__e2e.snap()`);
        assert(sp.resignHintOpacity === 1, "On hover alone (before click), label swaps to 'Hold to resign'", { idle: sp.resignIdleOpacity, hint: sp.resignHintOpacity });

        // Quick click while hovered -> still playing, hint stays
        await mouse("mousePressed", rc.x, rc.y, { button: "left", clickCount: 1 });
        await sleep(40);
        await mouse("mouseReleased", rc.x, rc.y, { button: "left", clickCount: 1 });
        await sleep(250);
        sp = await ev(`window.__e2e.snap()`);
        assert(sp.resign === 1 && sp.newGame === 0, "Quick single click on Resign does NOT end the game", sp);
        assert(sp.resignHintOpacity === 1, "After quick click while still hovered, 'Hold to resign' stays visible", { idle: sp.resignIdleOpacity, hint: sp.resignHintOpacity });

        // Start hold, leave button before 800ms, release outside -> sticky hint shown, expires to Resign
        await mouse("mousePressed", rc.x, rc.y, { button: "left", clickCount: 1 });
        await sleep(100);
        await mouse("mouseMoved", 5, 5);
        await sleep(40);
        await mouse("mouseReleased", 5, 5, { button: "left", clickCount: 1 });
        await sleep(250);
        sp = await ev(`window.__e2e.snap()`);
        assert(sp.resign === 1 && sp.resignHintOpacity === 1, "After early release outside button, sticky hint 'Hold to resign' is shown (2s)", { idle: sp.resignIdleOpacity, hint: sp.resignHintOpacity });
        await sleep(2100);
        sp = await ev(`window.__e2e.snap()`);
        assert(sp.resignIdleOpacity === 1, "After 2s sticky hint expires back to 'Resign' when mouse away", { idle: sp.resignIdleOpacity, hint: sp.resignHintOpacity });

        // Full 800ms hold via real mouse -> resigns (then park mouse away so buttons are measured at rest)
        const holdResignWithMouse = async () => {
            const r = await resignCenter();
            await mouse("mouseMoved", r.x, r.y);
            await sleep(60);
            await mouse("mousePressed", r.x, r.y, { button: "left", clickCount: 1 });
            await sleep(380);
            const midBar = await ev(`(() => {
                const bar = document.querySelector('[data-testid="resign-hold-bar"]');
                const b = document.querySelector('button[data-testid="resign-hold-button"]');
                if (!bar || !b) return null;
                const br = bar.getBoundingClientRect();
                const brect = b.getBoundingClientRect();
                return { w: br.width, h: br.height, btnW: brect.width, bg: getComputedStyle(bar).backgroundColor, pos: getComputedStyle(bar).position };
            })()`);
            assert(
                midBar && midBar.pos === "absolute" && midBar.h >= 2 && midBar.w > midBar.btnW * 0.2 && midBar.w < midBar.btnW * 0.75,
                "Progress bar is visible mid-hold and grows proportionally with time",
                midBar,
            );
            await sleep(570);
            await mouse("mouseReleased", r.x, r.y, { button: "left", clickCount: 1 });
            await sleep(50);
            await mouse("mouseMoved", 30, 320);
        };
        await holdResignWithMouse();
        await waitFor(`window.__e2e.snap().newGame === 1`, "New Game appears after holding Resign 800ms", 10000);
        await sleep(500);

        // ------------------------------------------------------------------
        // STEP 4: gameOver screen consistency
        // ------------------------------------------------------------------
        console.log("\n[STEP 4] gameOver screen consistency");
        const so = await ev(`window.__e2e.snap()`);
        assert(so.resign === 0 && so.liveTextBtns === 0 && so.stopLiveBtns === 0, "gameOver: no Resign and no Live analysis / Stop live action buttons at bottom", so);
        assert(so.newGame === 1 && so.newGameVariant === "filled" && so.newGameWhite, "gameOver: New Game button is white (filled, light background)", { variant: so.newGameVariant, white: so.newGameWhite });
        assert(so.analyzeGameBtns === 1 && so.analyzeGameHasSvg, "gameOver: Analyze game button with icon is shown at bottom", { count: so.analyzeGameBtns, svg: so.analyzeGameHasSvg });
        assert(!so.tabs.includes("Live analysis"), "gameOver: Live analysis tab is NOT present at top of Details", so.tabs);
        assert(so.navBtns === 4, "gameOver: MoveControls navigation still available", so.navBtns);

        // ------------------------------------------------------------------
        // STEP 5: New Game from gameOver returns cleanly to settingUp
        // ------------------------------------------------------------------
        console.log("\n[STEP 5] New Game resets to setup");
        await ev(`window.__e2e.clickText('New Game')`);
        await waitFor(`window.__e2e.snap().startGame === 1`, "Back to Start game (settingUp)", 10000);
        await sleep(400);
        const sn = await ev(`window.__e2e.snap()`);
        assert(sn.newGame === 0 && sn.analyzeGameBtns === 0 && sn.resign === 0, "After New Game: no bottom New Game / Analyze game / Resign buttons in setup", sn);
        assert(!sn.tabs.includes("Live analysis") && !sn.tabs.includes("Moves"), "After New Game: game tabs hidden in setup", sn.tabs);

        // ------------------------------------------------------------------
        // STEP 6: Second game with moves -> resign -> Analyze game classic view
        // ------------------------------------------------------------------
        console.log("\n[STEP 6] Analyze game opens classic BoardAnalysis with moves preserved");
        await ev(`window.__e2e.clickText('Start game')`);
        await waitFor(`window.__e2e.snap().resign === 1`, "Second game playing", 15000);
        await ev(`window.__mockPushMoves(['e2e4', 'e7e5', 'g1f3'])`);
        await sleep(700);
        await holdResignWithMouse();
        await waitFor(`window.__e2e.snap().newGame === 1`, "Second game gameOver", 10000);
        await sleep(300);
        const so2 = await ev(`window.__e2e.snap()`);
        assert(!so2.tabs.includes("Live analysis") && so2.liveTextBtns === 0, "Second gameOver also has no Live analysis (top or bottom)", so2);

        await ev(`window.__e2e.clickText('Analyze game')`);
        await waitFor(`window.__e2e.snap().bodyHasAnalysisTabs`, "Classic BoardAnalysis top tabs appear", 20000);
        await sleep(1200);
        const sa = await ev(`window.__e2e.snap()`);
        assert(sa.bodyHasAnalysisTabs && sa.hasMovesSection, "Classic analysis view has Analysis/Database/Annotate/Info + Moves section panel", { tabs: sa.tabs, hasMovesSection: sa.hasMovesSection });
        assert(!sa.tabs.includes("Live analysis"), "Classic analysis view has no Live analysis tab", sa.tabs);
        assert(sa.analyzeGameBtns === 0 && sa.resign === 0, "Classic analysis view has no stale play buttons (Analyze game / Resign)", sa);
        assert(sa.newGame === 1 && sa.newGameVariant === "filled" && sa.newGameWhite, "Classic analysis view has white 'New Game' button at bottom (N1)", { count: sa.newGame, variant: sa.newGameVariant, white: sa.newGameWhite });
        assert(sa.enginesTabVisible && sa.enginesBg && (sa.enginesBg === "rgba(0, 0, 0, 0)" || sa.enginesBg === "transparent"), "Engines / Report / Logs tabs have no pill background box", sa.enginesBg);
        assert(sa.movesSectionText.includes("e4") && sa.movesSectionText.includes("e5"), "Played moves (e4, e5) are preserved in Moves section notation", sa.movesSectionText.slice(0, 400));
        assert(sa.navBtns >= 4, "Navigation controls available in classic analysis view", sa.navBtns);

        // ------------------------------------------------------------------
        // STEP 7: New Game from analysis opens a new Play Chess tab and preserves analysis
        // ------------------------------------------------------------------
        console.log("\n[STEP 7] Analysis 'New Game' opens new Play Chess tab without losing analysis");
        const idsBefore = await ev(`[...document.querySelectorAll('[class*="tabsHeader"] [data-rfd-draggable-id]')].map(el => el.getAttribute('data-rfd-draggable-id'))`);
        await ev(`window.__e2e.clickText('New Game')`);
        await waitFor(`window.__e2e.snap().startGame === 1`, "New active tab shows Start game (Play Chess setup)", 15000);
        await sleep(700);
        const snt = await ev(`window.__e2e.snap()`);
        assert(snt.appTabIds.length === idsBefore.length + 1, "New app tab added alongside analysis tab (not replacing it)", { before: idsBefore, after: snt.appTabIds });
        assert(idsBefore.every((id) => snt.appTabIds.includes(id)), "Original analysis tab still exists in tab bar", snt.appTabIds);
        assert(snt.startGame === 1 && snt.resign === 0 && snt.newGame === 0, "New tab is fresh 'Play Chess' setup (Start game visible, no Resign/bottom New Game)", snt);

        // Switch back to the first (original analysis) app tab by clicking its tab body
        const firstTabRect = await ev(`(() => { const el = document.querySelectorAll('[class*="tabsHeader"] [data-rfd-draggable-id]')[0]; const r = el.getBoundingClientRect(); return { x: r.left + Math.min(50, r.width / 3), y: r.top + r.height / 2 }; })()`);
        await mouse("mouseMoved", firstTabRect.x, firstTabRect.y);
        await mouse("mousePressed", firstTabRect.x, firstTabRect.y, { button: "left", clickCount: 1 });
        await sleep(40);
        await mouse("mouseReleased", firstTabRect.x, firstTabRect.y, { button: "left", clickCount: 1 });
        await waitFor(`window.__e2e.snap().bodyHasAnalysisTabs`, "Switching back to original analysis tab shows BoardAnalysis", 15000);
        await sleep(700);
        const back = await ev(`window.__e2e.snap()`);
        assert(back.movesSectionText.includes("e4") && back.movesSectionText.includes("e5"), "Original analysis tab preserved its moves after visiting new Play Chess tab", back.movesSectionText.slice(0, 300));
        assert(back.newGame === 1, "Analysis view New Game button is back when returning to analysis tab", back.newGame);

        const total = checks.length;
        const passed = total - failed;
        console.log(`\nE2E SUMMARY: ${passed}/${total} assertions passed (${failed} failed).`);
        if (failed > 0) {
            console.log("Last unhandled commands in mock:", JSON.stringify(sa.unhandled));
            process.exitCode = 1;
        }
    } catch (err) {
        console.error("\nE2E RUN ERROR:", err);
        process.exitCode = 1;
    } finally {
        if (client) client.close();
        if (browserProc && !browserProc.killed) browserProc.kill("SIGKILL");
        if (viteProc && !viteProc.killed) viteProc.kill("SIGKILL");
        if (proxy) proxy.close();
        try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
    }
}

main();
