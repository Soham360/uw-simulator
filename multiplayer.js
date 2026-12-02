// UW Simulator: shared lobbies with live chat.
// Peer-to-peer (WebRTC) via PeerJS. The free public PeerJS matchmaking server only introduces
// players; game and chat data go browser to browser. Nobody runs a game server of their own.
const PEERJS_URL = "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js";
const SEND_HZ = 10;
const MAX_PEERS = 7; // 8 players total, including the host

const { THREE, scene, player, character: localChar, outfitMat } = window.__uw;
const $ = id => document.getElementById(id);

/* ------------------------------ UI ------------------------------ */
const css = document.createElement("style");
css.textContent = `
#mp-btn{position:fixed;top:272px;right:20px;z-index:40;padding:8px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.25);background:rgba(30,20,60,.72);color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer;backdrop-filter:blur(8px);display:none}
#mp-btn.show{display:block}
#mp-btn .dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#888;margin-right:7px}
#mp-btn.on .dot{background:#5be37d}
#mp-modal{position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;background:rgba(10,6,25,.6);font-family:system-ui,sans-serif}
#mp-modal.show{display:flex}
#mp-card{width:min(380px,90vw);background:#1f1638;color:#fff;border:1px solid rgba(255,255,255,.18);border-radius:16px;padding:20px}
#mp-card h3{margin:0 0 12px;font-size:18px}
#mp-card label{display:block;font-size:12px;opacity:.75;margin:10px 0 4px}
#mp-card input{width:100%;box-sizing:border-box;padding:9px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:#fff;font:15px system-ui}
#mp-card .row{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}
#mp-card button{flex:1;padding:10px;border-radius:10px;border:0;background:#4b2e83;color:#fff;font:600 14px system-ui;cursor:pointer}
#mp-card button.alt{background:rgba(255,255,255,.12)}
#mp-status{font-size:12px;margin-top:12px;opacity:.85;min-height:16px}
#mp-chat{position:fixed;left:14px;bottom:14px;width:min(320px,70vw);z-index:35;display:none;font:13px system-ui,sans-serif;color:#fff}
#mp-chat.show{display:block}
#mp-log{max-height:170px;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;gap:3px;margin-bottom:6px;pointer-events:none}
#mp-log div{background:rgba(20,12,40,.65);padding:4px 8px;border-radius:8px;line-height:1.3;word-break:break-word;transition:opacity 1s}
#mp-log div.old{opacity:0}
#mp-log b{color:#e8d3a2}
#mp-log div.sys{opacity:.8;font-style:italic}
#mp-input{width:100%;box-sizing:border-box;padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:rgba(20,12,40,.8);color:#fff;font:14px system-ui}
@media (pointer:coarse){#mp-chat{bottom:auto;top:60px}}
`;
document.head.appendChild(css);

const btn = document.createElement("button");
btn.id = "mp-btn";
btn.innerHTML = '<span class="dot"></span><span id="mp-btn-text">Multiplayer</span>';
document.body.appendChild(btn);

const modal = document.createElement("div");
modal.id = "mp-modal";
modal.innerHTML = `<div id="mp-card">
<h3>Multiplayer lobby</h3>
<label>Your name</label><input id="mp-name" maxlength="16" placeholder="Husky" autocomplete="off">
<label>You join the public lobby by default. Enter a code, or make a private lobby and share its link.</label><input id="mp-code" maxlength="24" placeholder="e.g. quad42" autocomplete="off">
<div class="row"><button id="mp-join">Join lobby</button><button id="mp-public" class="alt">Public lobby</button></div>
<div class="row"><button id="mp-private" class="alt">New private lobby + copy link</button></div>
<div class="row"><button id="mp-copy" class="alt">Copy invite link</button><button id="mp-leave" class="alt">Leave</button><button id="mp-close" class="alt">Close</button></div>
<div id="mp-status"></div></div>`;
document.body.appendChild(modal);

const chat = document.createElement("div");
chat.id = "mp-chat";
chat.innerHTML = '<div id="mp-log"></div><input id="mp-input" maxlength="200" placeholder="Press Enter to chat" autocomplete="off">';
document.body.appendChild(chat);
const logEl = $("mp-log"), inputEl = $("mp-input");

for (const el of [modal, inputEl, $("mp-name"), $("mp-code")]) {
    // Keep typing away from the game's key handlers.
    el.addEventListener("keydown", e => e.stopPropagation());
    el.addEventListener("keyup", e => e.stopPropagation());
}

const clean = (s, n) => String(s || "").replace(/[^\w \-.]/g, "").trim().slice(0, n);
const gameRunning = () => !$("hud").classList.contains("hidden");
$("mp-name").value = clean(localStorage.getItem("uw-name"), 16) || "Husky" + Math.floor(Math.random() * 90 + 10);

function setStatus(t) { $("mp-status").textContent = t; }
function sys(text) { addLine(null, text); }
function addLine(name, text) {
    const d = document.createElement("div");
    if (name === null) { d.className = "sys"; d.textContent = text; }
    else { const b = document.createElement("b"); b.textContent = name + ": "; d.append(b, document.createTextNode(text)); }
    logEl.appendChild(d);
    while (logEl.children.length > 8) logEl.removeChild(logEl.firstChild);
    setTimeout(() => d.classList.add("old"), 12000);
    setTimeout(() => d.remove(), 13500);
}

/* ------------------------- remote players ------------------------- */
const remotes = new Map();
const remoteRoot = new THREE.Group();
scene.add(remoteRoot);

function nameSprite(name) {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 64;
    const g = c.getContext("2d");
    g.font = "bold 30px system-ui, sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = "rgba(20,12,40,.7)";
    const w = Math.min(250, g.measureText(name).width + 28);
    g.beginPath(); g.roundRect((256 - w) / 2, 8, w, 48, 20); g.fill();
    g.fillStyle = "#fff"; g.fillText(name, 128, 33);
    const tex = new THREE.CanvasTexture(c);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    s.scale.set(2.4, 0.6, 1); s.renderOrder = 10;
    return s;
}

function makeRemote(id, name) {
    const root = new THREE.Group();
    root.scale.setScalar(player.scale.x);
    const ch = localChar.clone(true);
    ch.rotation.set(0, 0, 0);
    ch.position.set(0, 0, 0);
    const mat = outfitMat.clone();
    ch.traverse(o => {
        if (o.isMesh) { if (o.material === outfitMat) o.material = mat; o.castShadow = true; }
    });
    const arms = [], legs = [];
    for (const c of ch.children) if (c.isGroup) (c.position.y > 1.5 ? arms : legs).push(c);
    root.add(ch);
    const tag = nameSprite(name);
    tag.position.set(0, 3.4, 0);
    root.add(tag);
    remoteRoot.add(root);
    const r = { id, name, root, ch, mat, arms, legs, tag, tx: 0, ty: 0, tz: 0, tr: 0, t: 0, first: true, last: performance.now() };
    remotes.set(id, r);
    return r;
}

function applyState(id, s) {
    if (![s.x, s.y, s.z, s.r].every(Number.isFinite)) return;
    let r = remotes.get(id);
    const name = clean(s.n, 16) || "Player";
    if (!r) r = makeRemote(id, name);
    else if (r.name !== name) {
        r.root.remove(r.tag); r.tag.material.map.dispose(); r.tag.material.dispose();
        r.name = name; r.tag = nameSprite(name); r.tag.position.set(0, 3.4, 0); r.root.add(r.tag);
    }
    if (/^#?[0-9a-f]{6}$/i.test(s.c || "")) r.mat.color.set("#" + String(s.c).replace("#", ""));
    r.tx = s.x; r.ty = s.y; r.tz = s.z; r.tr = s.r || 0; r.last = performance.now();
    if (r.first) { r.root.position.set(s.x, s.y, s.z); r.first = false; }
}

function dropRemote(id) {
    const r = remotes.get(id);
    if (!r) return;
    remoteRoot.remove(r.root);
    r.tag.material.map.dispose();
    r.tag.material.dispose();
    r.mat.dispose();
    remotes.delete(id);
    updateCount();
}

function angDiff(a, b) { return Math.atan2(Math.sin(b - a), Math.cos(b - a)); }

function updateRemotes(dt) {
    for (const r of remotes.values()) {
        const p = r.root.position;
        const px = p.x, pz = p.z;
        const k = 1 - Math.exp(-dt * 12);
        p.x += (r.tx - p.x) * k; p.y += (r.ty - p.y) * k; p.z += (r.tz - p.z) * k;
        r.ch.rotation.y += angDiff(r.ch.rotation.y, r.tr) * k;
        const speed = Math.hypot(p.x - px, p.z - pz) / Math.max(dt, 0.001);
        const moving = speed > 0.6;
        r.t += dt * Math.min(speed, 9) * 1.4;
        const sw = moving ? Math.sin(r.t) * 0.7 : 0;
        if (r.legs[0]) { r.legs[0].rotation.x = sw; r.legs[1].rotation.x = -sw; }
        if (r.arms[0]) { r.arms[0].rotation.x = -sw * 0.8; r.arms[1].rotation.x = sw * 0.8; }
    }
}

/* ----------------------------- network ----------------------------- */
// Star topology over PeerJS (WebRTC). The first player in a lobby code becomes the host and
// relays for everyone else. If the host leaves, the others re-form the lobby automatically.
let role = null, hostPeer = null, selfPeer = null, hostConn = null, lobby = "", joining = false, gen = 0;
const conns = new Map(); // host only: peerId -> connection
const lastStates = new Map(); // host only: peerId -> last state
let joinTimeout;

function loadPeerJS() {
    if (window.Peer) return Promise.resolve();
    return new Promise((res, rej) => {
        const s = document.createElement("script");
        s.src = PEERJS_URL; s.onload = res; s.onerror = () => rej(new Error("PeerJS failed to load"));
        document.head.appendChild(s);
    });
}

function me() {
    const p = player.position;
    return { t: "s", x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), r: +localChar.rotation.y.toFixed(2), n: clean($("mp-name").value, 16) || "Husky", c: outfitMat.color.getHexString() };
}

const connected = () => role === "host" || (role === "client" && hostConn && hostConn.open);

function updateCount() {
    const on = !!role && connected();
    $("mp-btn-text").textContent = on ? `Lobby ${lobby} \u00b7 ${remotes.size + 1} online` : (joining || role ? "Connecting..." : "Multiplayer");
    btn.classList.toggle("on", on);
}

function broadcast(msg, exceptId) {
    for (const [id, c] of conns) if (id !== exceptId && c.open) c.send(msg);
}

function handle(msg, fromId) {
    // fromId is set by the host for client messages; clients trust the id in relayed messages.
    if (!msg || typeof msg !== "object") return;
    if (msg.t === "full" && role === "client") {
        const pm = /^public(?:-(\d+))?$/.exec(lobby);
        if (pm) { // public lobby full: roll over to the next public lobby
            const next = "public-" + ((pm[1] ? +pm[1] : 1) + 1);
            leave(true).then(() => { setStatus("Public lobby was full, joining another."); join(next, true); });
            return;
        }
        setStatus("This lobby is full (8 players max).");
        leave(true);
        return;
    }
    const id = role === "host" ? fromId : String(msg.id || "");
    if (!id || id === selfPeer) return;
    if (msg.t === "s") {
        const known = remotes.has(id);
        applyState(id, msg);
        const remote = remotes.get(id);
        if (!remote) return;
        if (!known) sys(remote.name + " joined");
        if (role === "host") {
            lastStates.set(id, msg);
            broadcast({ ...msg, id }, id);
        }
    } else if (msg.t === "c") {
        const name = remotes.get(id)?.name || clean(msg.n, 16) || "Player";
        const text = String(msg.m || "").slice(0, 200);
        addLine(name, text);
        if (role === "host") broadcast({ t: "c", id, n: name, m: text }, id);
    } else if (msg.t === "l" && role === "client") {
        const r = remotes.get(id);
        if (r) sys(r.name + " left");
        dropRemote(id);
    }
    updateCount();
}

function setupHost(peer, myGen) {
    clearTimeout(joinTimeout);
    joining = false;
    role = "host";
    peer.on("connection", c => {
        if (myGen !== gen) return c.close();
        c.on("open", () => {
            if (myGen !== gen) return c.close();
            if (conns.size >= MAX_PEERS) { c.send({ t: "full" }); setTimeout(() => c.close(), 200); return; }
            conns.set(c.peer, c);
            c.send({ ...me(), id: "host" });
            for (const [id, st] of lastStates) c.send({ ...st, id });
        });
        c.on("data", d => { if (conns.get(c.peer) === c && myGen === gen) handle(d, c.peer); });
        const gone = () => {
            if (myGen !== gen || conns.get(c.peer) !== c) return;
            conns.delete(c.peer);
            lastStates.delete(c.peer);
            const remote = remotes.get(c.peer);
            if (remote) sys(remote.name + " left");
            dropRemote(c.peer);
            broadcast({ t: "l", id: c.peer });
        };
        c.on("close", gone);
        c.on("error", gone);
    });
    setStatus(`In lobby "${lobby}" (you are the host). Share the invite link.`);
    sys(`Joined lobby ${lobby}`);
    updateCount();
}

function setupClient(peer, myGen) {
    role = "client";
    const c = peer.connect(hostPeer, { reliable: true, serialization: "json" });
    hostConn = c;
    c.on("open", () => {
        if (myGen !== gen) return c.close();
        clearTimeout(joinTimeout);
        joining = false;
        setStatus(`In lobby "${lobby}". Share the invite link.`);
        sys(`Joined lobby ${lobby}`);
        c.send(me());
        updateCount();
    });
    c.on("data", d => { if (myGen === gen) handle(d); });
    c.on("close", () => {
        if (myGen === gen) retryLobby("Host disconnected. Rejoining...");
    });
    c.on("error", () => {
        if (myGen === gen) failJoin("Could not connect to the host. Try joining again.");
    });
}

function failJoin(message) {
    teardown();
    setStatus(message);
    updateCount();
}

function retryLobby(message) {
    const code = lobby;
    teardown();
    const retryGen = gen;
    setStatus(message);
    updateCount();
    setTimeout(() => {
        if (retryGen === gen) join(code, true);
    }, 500 + Math.random() * 1500);
}

function teardown() {
    gen++;
    clearTimeout(joinTimeout);
    joining = false;
    try { hostConn && hostConn.close(); } catch (e) {}
    for (const c of conns.values()) try { c.close(); } catch (e) {}
    conns.clear(); lastStates.clear();
    try { peerObj && peerObj.destroy(); } catch (e) {}
    peerObj = null; selfPeer = null; hostConn = null; role = null;
    for (const id of remotes.keys()) dropRemote(id);
}
let peerObj = null;

const isPublic = c => /^public(-\d+)?$/.test(c);
async function join(code, quiet) {
    code = clean(code, 24).replace(/ /g, "-").toLowerCase();
    if (!code) { setStatus("Enter a lobby code first."); return; }
    teardown();
    joining = true;
    const myGen = ++gen;
    if (!quiet) setStatus("Connecting...");
    updateCount();
    joinTimeout = setTimeout(() => failJoin("Multiplayer timed out. Try joining again."), 15000);
    try {
        await loadPeerJS();
        if (myGen !== gen) return;
        lobby = code;
        hostPeer = "uwsim-soham360-" + code;
        const peer = new window.Peer(hostPeer, { debug: 0 });
        peerObj = peer;
        let settled = false;
        peer.on("open", id => { if (myGen !== gen) return; settled = true; selfPeer = id; setupHost(peer, myGen); });
        peer.on("error", err => {
            if (myGen !== gen) return;
            if (err.type === "unavailable-id" && !settled) {
                // Someone already hosts this lobby: join as a client.
                peer.destroy();
                const cp = new window.Peer({ debug: 0 });
                peerObj = cp;
                cp.on("open", id => { if (myGen !== gen) return; selfPeer = id; setupClient(cp, myGen); });
                cp.on("error", e2 => {
                    if (myGen !== gen) return;
                    if (e2.type === "peer-unavailable") retryLobby("Host is unavailable. Rejoining...");
                    else if (!connected()) failJoin("Could not join the lobby: " + e2.type);
                });
                cp.on("disconnected", () => {
                    if (myGen === gen && !cp.destroyed) cp.reconnect();
                });
            } else if (!settled) {
                failJoin("Could not reach the matchmaking server. Try again in a moment.");
            }
        });
        peer.on("disconnected", () => {
            if (myGen === gen && !peer.destroyed) peer.reconnect();
        });
        localStorage.setItem("uw-name", clean($("mp-name").value, 16));
        if (isPublic(code)) history.replaceState(null, "", location.pathname + location.search);
        else history.replaceState(null, "", "#lobby=" + code);
    } catch (e) {
        console.warn("multiplayer join failed", e);
        if (myGen !== gen) return;
        failJoin("Could not connect. Check your connection and try again.");
    }
    updateCount();
}

async function leave(silent) {
    if (connected()) { if (role === "host") broadcast({ t: "l", id: "host" }); }
    teardown();
    if (!silent) { sys("Left the lobby"); setStatus("Left the lobby."); }
    history.replaceState(null, "", location.pathname + location.search);
    updateCount();
}

function say() {
    const t = inputEl.value.trim().slice(0, 200);
    inputEl.value = "";
    if (!t || !connected()) return;
    const n = clean($("mp-name").value, 16) || "Me";
    if (role === "host") broadcast({ t: "c", id: "host", n, m: t });
    else hostConn.send({ t: "c", n, m: t });
    addLine(n, t);
}

/* ------------------------------ wiring ------------------------------ */
btn.addEventListener("click", () => { modal.classList.add("show"); $("mp-code").value = lobby; });
$("mp-close").addEventListener("click", () => modal.classList.remove("show"));
$("mp-join").addEventListener("click", () => join($("mp-code").value));
$("mp-public").addEventListener("click", () => { $("mp-code").value = "public"; join("public"); });
$("mp-private").addEventListener("click", async () => {
    const chars = "abcdefghjkmnpqrstuvwxyz23456789";
    let code = "p-";
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    $("mp-code").value = code;
    join(code);
    const url = location.origin + location.pathname + "#lobby=" + code;
    try { await navigator.clipboard.writeText(url); sys("Invite link copied."); }
    catch (e) { $("mp-code").value = code; setStatus("Share this link: " + url); }
});
$("mp-leave").addEventListener("click", () => leave(false));
$("mp-copy").addEventListener("click", async () => {
    if (!lobby) { setStatus("Join a lobby first."); return; }
    if (isPublic(lobby)) { setStatus("You are in the public lobby. Tap \"New private lobby\" to get a link for just your friends."); return; }
    const url = location.origin + location.pathname + "#lobby=" + lobby;
    try { await navigator.clipboard.writeText(url); setStatus("Invite link copied."); }
    catch (e) { setStatus(url); }
});
inputEl.addEventListener("keydown", e => {
    if (e.code === "Enter") { say(); inputEl.blur(); }
    else if (e.code === "Escape") { inputEl.value = ""; inputEl.blur(); }
});
window.addEventListener("keydown", e => {
    if (e.code === "Enter" && connected() && gameRunning() && document.activeElement !== inputEl && !modal.classList.contains("show")) {
        e.preventDefault();
        inputEl.focus();
    }
});
window.addEventListener("beforeunload", () => { try { teardown(); } catch (e) {} });

// Tap the chat box on phones to type.
let last = performance.now();
function tick() {
    requestAnimationFrame(tick);
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    const run = gameRunning();
    btn.classList.toggle("show", true);
    btn.style.display = run || !$("title-screen").classList.contains("hidden") ? "block" : "none";
    chat.classList.toggle("show", !!role && run);
    if (connected()) {
        remoteRoot.visible = true;
        updateRemotes(dt);
        // Drop players who went silent for 15 seconds.
        for (const r of [...remotes.values()]) if (now - r.last > 30000) dropRemote(r.id);
    }
}
tick();
// Timer based so a backgrounded tab keeps sending (about once a second while hidden).
setInterval(() => {
    if (!connected()) return;
    if (role === "host") broadcast({ ...me(), id: "host" });
    else if (hostConn && hostConn.open) hostConn.send(me());
}, 1000 / SEND_HZ);

const m = /#lobby=([\w-]{1,24})/.exec(location.hash);
// Public lobby by default; an invite link (#lobby=CODE) goes to that private lobby instead.
if (m) { $("mp-code").value = m[1]; join(m[1]); }
else { $("mp-code").value = "public"; join("public", true); }
window.__mp = { join, leave, remotes, say, get role() { return role; } };
