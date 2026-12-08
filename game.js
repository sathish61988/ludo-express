// Ludo Express — Clean Unified Turn State Machine, Smart AI, 3D Board & TapZone Economy
(function (global) {
  "use strict";

  try { window.Telegram?.WebApp?.ready(); } catch (_) {}

  const ALL_COLORS = ["red", "green", "yellow", "blue"];
  const COLOR_NAMES = { red: "Red", green: "Green", yellow: "Yellow", blue: "Blue" };
  const COLOR_HEX = { red: "#e11d48", green: "#16a34a", yellow: "#eab308", blue: "#2563eb" };

  // 52-cell clockwise outer track [row, col] on 15x15 grid
  const TRACK = [
    [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
    [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
    [0, 7], [0, 8],
    [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
    [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
    [7, 14], [8, 14],
    [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
    [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
    [14, 7], [14, 6],
    [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
    [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
    [7, 0], [6, 0],
  ];

  const START_INDEX = { red: 0, green: 13, yellow: 26, blue: 39 };
  const SAFE_TRACK_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
  const STAR_ONLY_INDICES = new Set([8, 21, 34, 47]);

  const HOME_STRETCH = {
    red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
    green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
    yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
    blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
  };

  const BASE_SLOT_PCT = {
    red: [[13, 13], [27, 13], [13, 27], [27, 27]],
    green: [[73, 13], [87, 13], [73, 27], [87, 27]],
    yellow: [[73, 73], [87, 73], [73, 87], [87, 87]],
    blue: [[13, 73], [27, 73], [13, 87], [27, 87]],
  };

  const CENTER_HOME_PCT = {
    red: [44, 50],
    green: [50, 44],
    yellow: [56, 50],
    blue: [50, 56],
  };

  // ==================== Pure Turn Engine (Test-Friendly) ====================
  function seatColorsForCount(count) {
    if (count === 2) return ["red", "yellow"];
    if (count === 3) return ["red", "green", "yellow"];
    return ["red", "green", "yellow", "blue"];
  }

  function getGlobalTrackIndex(color, progress) {
    if (progress < 0 || progress > 50) return null;
    return (START_INDEX[color] + progress) % 52;
  }

  function createMatchState({ modeKey, playerCount, playerNames, botFlags, quickLudo = false }) {
    const activeColors = seatColorsForCount(playerCount);
    const players = activeColors.map((color, idx) => ({
      color,
      name: (playerNames && playerNames[idx]) || (botFlags && botFlags[idx] ? `Bot ${COLOR_NAMES[color]}` : COLOR_NAMES[color]),
      isBot: Boolean(botFlags && botFlags[idx]),
    }));
    const pawns = {};
    for (const c of ALL_COLORS) {
      pawns[c] = quickLudo ? [0, 0, 56, 56] : [-1, -1, -1, -1];
    }
    return {
      modeKey, // "free" | "solo" | "duel" | "tournament"
      quickLudo,
      activeColors,
      players,
      pawns,
      turnIndex: 0,
      turnState: "WAIT_ROLL", // 'WAIT_ROLL' | 'ROLLING' | 'WAIT_MOVE' | 'ANIMATING' | 'BOT_THINKING' | 'GAME_OVER'
      dice: null,
      consecutiveSixes: 0,
      rerollUsed: false,
      rankings: [],
    };
  }

  function canPawnMove(state, color, pawnIdx, diceVal) {
    const pos = state.pawns[color][pawnIdx];
    if (pos === -1) return diceVal === 6;
    if (pos >= 0 && pos < 56) return pos + diceVal <= 56;
    return false;
  }

  function getMovablePawns(state, color, diceVal) {
    const list = [];
    for (let i = 0; i < 4; i++) {
      if (canPawnMove(state, color, i, diceVal)) list.push(i);
    }
    return list;
  }

  function chooseBestBotPawn(state, color, diceVal) {
    const movable = getMovablePawns(state, color, diceVal);
    if (movable.length === 0) return null;
    if (movable.length === 1) return movable[0];

    let bestIdx = movable[0];
    let bestScore = -Infinity;

    for (const idx of movable) {
      const curPos = state.pawns[color][idx];
      const nextPos = curPos === -1 ? 0 : curPos + diceVal;
      let score = nextPos * 1.4;

      if (nextPos === 56) score += 160; // Home entry
      if (curPos === -1) score += 85;   // Bring pawn out on 6

      if (nextPos >= 0 && nextPos <= 50) {
        const gIdx = getGlobalTrackIndex(color, nextPos);
        if (SAFE_TRACK_INDICES.has(gIdx)) {
          score += 55;
        } else {
          for (const opp of state.activeColors) {
            if (opp === color) continue;
            for (let oi = 0; oi < 4; oi++) {
              const op = state.pawns[opp][oi];
              if (op >= 0 && op <= 50 && getGlobalTrackIndex(opp, op) === gIdx) {
                score += 220; // Capture priority
              }
            }
          }
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    }
    return bestIdx;
  }

  // Expose pure engine for Node.js automated turn simulation
  const LudoEngineExports = {
    ALL_COLORS,
    seatColorsForCount,
    getGlobalTrackIndex,
    createMatchState,
    canPawnMove,
    getMovablePawns,
    chooseBestBotPawn,
  };
  global.LudoEngine = LudoEngineExports;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = LudoEngineExports;
  }
  if (typeof window === "undefined") return;

  // ==================== Browser Game Controller ====================
  const tg = global.Telegram && global.Telegram.WebApp;
  const FIREBASE_DB_URL = "https://tapzone-arcade-default-rtdb.asia-southeast1.firebasedatabase.app";
  const FIREBASE_APP_CDN = "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js";
  const FIREBASE_DB_CDN = "https://www.gstatic.com/firebasejs/10.12.2/firebase-database-compat.js";

  const MAX_SOLO_WINS = 5;
  const MAX_TOURNEY_WINS = 2;

  function resolveIdentity() {
    let uid = "";
    let name = "";
    try {
      const u = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
      if (u && u.id) {
        uid = String(u.id);
        name = (u.first_name || u.username || "").trim();
        if (uid) localStorage.setItem("tz_verified_uid", uid);
        if (name) localStorage.setItem("tz_verified_name", name);
      }
    } catch (_) {}

    if (!uid) {
      try {
        const qUid = new URLSearchParams(global.location.search).get("uid");
        if (qUid && qUid.trim() && qUid.trim() !== "guest_browser") {
          uid = qUid.trim();
          try { localStorage.setItem("tz_uid", uid); } catch (_) {}
        }
      } catch (_) {}
    }
    if (!uid) {
      try {
        const verified = (localStorage.getItem("tz_verified_uid") || "").trim();
        const stored = (localStorage.getItem("tz_uid") || "").trim();
        uid = (verified && verified !== "guest_browser" ? verified : "") || (stored && stored !== "guest_browser" ? stored : "");
      } catch (_) {}
    }
    if (!uid) {
      try {
        let g = (localStorage.getItem("tz_uid") || "").trim();
        if (!g || g === "guest_browser") {
          g = "web_" + Math.random().toString(36).slice(2, 10);
          localStorage.setItem("tz_uid", g);
        }
        uid = g;
      } catch (_) {
        uid = "web_" + Math.random().toString(36).slice(2, 10);
      }
    }
    if (!name) {
      try { name = localStorage.getItem("tz_verified_name") || ""; } catch (_) {}
    }
    return { uid, name: (name || "You").slice(0, 14) };
  }

  const identity = resolveIdentity();
  const userState = {
    uid: identity.uid,
    name: identity.name,
    coins: 100,
    wallet: 0,
    soloDate: "",
    soloWins: 0,
    tourneyDate: "",
    tourneyWins: 0,
  };

  function getTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  let fbDb = null;
  let isFirebaseCoinsLoaded = false;
  let serverCoins = 0;

  function writeLastCoinSource(targetUid, delta, before, after) {
    try {
      if (!targetUid) return;
      fetch(`${FIREBASE_DB_URL}/users/${encodeURIComponent(targetUid)}/lastCoinSource.json`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repo: "ludo-express-repo", delta, before, after, ts: Date.now() }),
        keepalive: true,
      }).catch(() => {});
    } catch (_) {}
  }
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) return resolve();
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Load failed"));
      document.head.appendChild(s);
    });
  }

  async function getDb() {
    if (fbDb) return fbDb;
    if (!global.firebase?.initializeApp) await loadScript(FIREBASE_APP_CDN);
    if (!global.firebase?.database) await loadScript(FIREBASE_DB_CDN);
    const fb = global.firebase;
    const app = fb.apps.find((a) => a.name === "tapzone-ludo-econ") || fb.initializeApp({ databaseURL: FIREBASE_DB_URL }, "tapzone-ludo-econ");
    fbDb = fb.database(app);
    return fbDb;
  }

  async function initEconomySync() {
    renderEconomyHud();
    try {
      const db = await getDb();
      const ref = db.ref(`users/${userState.uid}`);
      ref.on("value", (snap) => {
        const v = snap.val();
        if (!v) {
          serverCoins = 100;
          isFirebaseCoinsLoaded = true;
          ref.set({ coins: 100, wallet: 0, matchesPlayed: 0, referralRewarded: false }).catch(() => {});
          return;
        }
        serverCoins = typeof v.coins === "number" ? Math.max(0, Math.floor(v.coins)) : 0;
        userState.coins = serverCoins;
        isFirebaseCoinsLoaded = true;
        userState.wallet = typeof v.wallet === "number" ? Math.max(0, Number(v.wallet)) : 0;
        userState.soloDate = v.ludoSoloDate || v.soloPrizeDate || "";
        userState.soloWins = typeof v.ludoSoloWins === "number" ? v.ludoSoloWins : (typeof v.soloPrizeWins === "number" ? v.soloPrizeWins : 0);
        userState.tourneyDate = v.ludoTourneyDate || "";
        userState.tourneyWins = typeof v.ludoTourneyWins === "number" ? v.ludoTourneyWins : 0;
        renderEconomyHud();
      });
    } catch (_) {}
  }

  async function deductCoinsTx(cost) {
    if (cost <= 0) return true;
    if (!isFirebaseCoinsLoaded) return false;
    const db = await getDb();
    let beforeVal = serverCoins;
    const res = await db.ref(`users/${userState.uid}/coins`).transaction((curr) => {
      const val = typeof curr === "number" ? curr : serverCoins;
      beforeVal = val;
      if (val < cost) return;
      return val - cost;
    });
    if (res.committed) {
      const afterVal = Math.max(0, Math.floor(Number(res.snapshot.val() || 0)));
      serverCoins = afterVal;
      writeLastCoinSource(userState.uid, -cost, beforeVal, afterVal);
    }
    return res.committed;
  }

  const WINNERS_RTDB_URL = "https://tapzone-arcade-default-rtdb.asia-southeast1.firebasedatabase.app/winners.json";
  const _reportedWinKeys = new Set();
  function getPlayerDisplayName() {
    try {
      const q = new URLSearchParams(window.location.search).get("uname");
      if (q && q.trim()) {
        const clean = q.trim().slice(0, 24);
        try { localStorage.setItem("tz_verified_name", clean); } catch (_) {}
        return clean;
      }
    } catch (_) {}
    try {
      const tgFirst = window.Telegram?.WebApp?.initDataUnsafe?.user?.first_name;
      if (tgFirst && String(tgFirst).trim()) return String(tgFirst).trim().slice(0, 24);
    } catch (_) {}
    try {
      const lsName = localStorage.getItem("tz_verified_name");
      if (lsName && lsName.trim() && lsName.trim() !== "Explorer") return lsName.trim().slice(0, 24);
    } catch (_) {}
    return "Player";
  }
  function reportLiveWinner(gameTitle, rewardText, eventKey) {
    try {
      if (!rewardText) return;
      if (eventKey) {
        if (_reportedWinKeys.has(eventKey)) return;
        _reportedWinKeys.add(eventKey);
      }
      fetch(WINNERS_RTDB_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: getPlayerDisplayName(),
          game: gameTitle,
          reward: String(rewardText).trim(),
          uid: (typeof userState !== "undefined" && userState.uid) ? String(userState.uid) : "",
          ts: Date.now(),
        }),
        keepalive: true,
      }).catch(() => {});
    } catch (_) {}
  }

  async function settleEconomyMatch(modeKey, won, tourneyChampion) {
    const today = getTodayStr();
    let rewardLabel = "";
    try {
      const db = await getDb();
      if (won && modeKey === "free") {
        if (isFirebaseCoinsLoaded) {
          const earnedDelta = 15;
          if (earnedDelta > 0 && earnedDelta <= 600) {
            const cSnap = await db.ref(`users/${userState.uid}/coins`).once("value");
            const latestServerCoins = typeof cSnap.val() === "number" ? Math.max(0, Math.floor(cSnap.val())) : serverCoins;
            const nextCoins = latestServerCoins + earnedDelta;
            await db.ref(`users/${userState.uid}/coins`).set(nextCoins);
            serverCoins = nextCoins;
            writeLastCoinSource(userState.uid, earnedDelta, latestServerCoins, nextCoins);
            rewardLabel = "+15 Coins!";
            reportLiveWinner("Ludo Express", "+15 🪙", `ludo_free_${Date.now()}`);
          }
        }
      } else if (won && modeKey === "solo") {
        const winsToday = userState.soloDate === today ? userState.soloWins : 0;
        if (winsToday < MAX_SOLO_WINS) {
          await db.ref(`users/${userState.uid}`).update({ ludoSoloDate: today, ludoSoloWins: winsToday + 1 });
          await db.ref(`users/${userState.uid}/wallet`).transaction((w) => Math.round(((typeof w === "number" ? w : 0) + 0.25) * 100) / 100);
          rewardLabel = "+₹0.25 Wallet!";
          reportLiveWinner("Ludo Express", "₹0.25", `ludo_solo_${today}_${winsToday + 1}`);
        }
      } else if (won && modeKey === "tournament" && tourneyChampion) {
        const tWins = userState.tourneyDate === today ? userState.tourneyWins : 0;
        if (tWins < MAX_TOURNEY_WINS) {
          await db.ref(`users/${userState.uid}`).update({ ludoTourneyDate: today, ludoTourneyWins: tWins + 1 });
          await db.ref(`users/${userState.uid}/wallet`).transaction((w) => Math.round(((typeof w === "number" ? w : 0) + 0.75) * 100) / 100);
          rewardLabel = "+₹0.75 Wallet!";
          reportLiveWinner("Ludo Express", "₹0.75", `ludo_tourney_${today}_${tWins + 1}`);
        }
      }

      // Standard Referral Reward Check
      const mpTx = await db.ref(`users/${userState.uid}/matchesPlayed`).transaction((m) => (typeof m === "number" ? m : 0) + 1);
      const newMatches = mpTx.snapshot.val() || 0;
      const uSnap = await db.ref(`users/${userState.uid}`).once("value");
      const u = uSnap.val() || {};
      if (u.referredBy && u.referredBy !== userState.uid && u.referralRewarded !== true && newMatches >= 2) {
        const refTx = await db.ref(`users/${userState.uid}/referralRewarded`).transaction((f) => (f === true ? undefined : true));
        if (refTx.committed) {
          const refCoinTx = await db.ref(`users/${u.referredBy}/coins`).transaction((c) => (typeof c === "number" ? c : 0) + 250);
          if (refCoinTx && refCoinTx.committed) {
            const afterRef = Math.max(0, Math.floor(Number(refCoinTx.snapshot.val() || 0)));
            writeLastCoinSource(u.referredBy, 250, Math.max(0, afterRef - 250), afterRef);
          }
          await db.ref(`users/${u.referredBy}/referralsCount`).transaction((n) => (typeof n === "number" ? n : 0) + 1);
        }
      }
    } catch (_) {}
    return rewardLabel;
  }

  // ==================== Procedural Web Audio SFX & BGM ====================
  let audioCtx = null;
  let bgmMaster = null;
  let bgmMuted = false;
  let sfxMuted = false;
  let paused = false;
  let bgmTimer = null;
  let bgmStep = 0;

  try {
    if (localStorage.getItem("tz_ludo_bgm_v2") === null) {
      localStorage.setItem("tz_ludo_bgm_v2", "on");
    }
    bgmMuted = localStorage.getItem("tz_ludo_bgm_v2") === "off";
    sfxMuted = localStorage.getItem("ludo_sfx_muted") === "1";
  } catch (_) {}

  function ensureAudio() {
    if (!audioCtx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (AC) {
        audioCtx = new AC();
        bgmMaster = audioCtx.createGain();
        bgmMaster.gain.setValueAtTime(0.20, audioCtx.currentTime);
        bgmMaster.connect(audioCtx.destination);
      }
    }
    if (audioCtx && !paused && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, dur, type = "sine", vol = 0.12, delay = 0) {
    if (sfxMuted || paused) return;
    const c = ensureAudio();
    if (!c || c.state !== "running") return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playDiceSfx() {
    playTone(320, 0.05, "triangle", 0.1, 0);
    playTone(460, 0.05, "triangle", 0.1, 0.07);
    playTone(580, 0.06, "triangle", 0.12, 0.14);
  }

  function playHopSfx() { playTone(520, 0.055, "sine", 0.1); }
  function playCaptureSfx() { playTone(220, 0.14, "sawtooth", 0.14); playTone(150, 0.18, "triangle", 0.14, 0.08); }
  function playHomeSfx() { playTone(587, 0.1, "triangle", 0.14); playTone(880, 0.18, "triangle", 0.15, 0.08); }
  function playWinSfx() { [523, 659, 784, 1046].forEach((f, i) => playTone(f, 0.22, "triangle", 0.15, i * 0.09)); }
  function playPokeBoing() {
    playTone(360, 0.08, "triangle", 0.12, 0);
    playTone(540, 0.11, "sine", 0.12, 0.05);
  }

  // Royal Arcade Marimba & Warm Bass procedural loop (C-major -> G-major -> A-minor -> F-major)
  const BGM_CHORDS = [
    { bass: 130.81, arp: [523.25, 659.25, 783.99, 659.25] }, // C major (C3 / C5-E5-G5-E5)
    { bass: 98.00,  arp: [493.88, 587.33, 783.99, 587.33] }, // G major (G2 / B4-D5-G5-D5)
    { bass: 110.00, arp: [523.25, 659.25, 880.00, 659.25] }, // A minor (A2 / C5-E5-A5-E5)
    { bass: 87.31,  arp: [440.00, 523.25, 698.46, 523.25] }, // F major (F2 / A4-C5-F5-C5)
  ];

  function playMarimbaNote(freq, dur, vol) {
    if (!audioCtx || !bgmMaster) return;
    const now = audioCtx.currentTime;
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc1.type = "triangle";
    osc1.frequency.setValueAtTime(freq, now);
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(freq * 2, now);
    const g2 = audioCtx.createGain();
    g2.gain.setValueAtTime(0.28, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc1.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(bgmMaster);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.02);
    osc2.stop(now + dur + 0.02);
  }

  function playWarmBass(freq, dur, vol) {
    if (!audioCtx || !bgmMaster) return;
    const now = audioCtx.currentTime;
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc1.type = "triangle";
    osc1.frequency.setValueAtTime(freq, now);
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(freq * 0.5, now);
    const g2 = audioCtx.createGain();
    g2.gain.setValueAtTime(0.45, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc1.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(bgmMaster);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.02);
    osc2.stop(now + dur + 0.02);
  }

  function tickBgm() {
    if (bgmTimer) clearTimeout(bgmTimer);
    bgmTimer = setTimeout(() => {
      if (!bgmMuted && !paused && audioCtx && audioCtx.state === "running") {
        const barIdx = Math.floor(bgmStep / 4) % BGM_CHORDS.length;
        const beatInBar = bgmStep % 4;
        const chord = BGM_CHORDS[barIdx];
        playMarimbaNote(chord.arp[beatInBar], 0.24, 0.52);
        if (beatInBar === 0 || beatInBar === 2) {
          playWarmBass(chord.bass, 0.38, beatInBar === 0 ? 0.55 : 0.38);
        }
        bgmStep++;
      }
      tickBgm();
    }, 240);
  }

  ["pointerdown", "touchstart", "click", "keydown"].forEach((evt) => {
    global.addEventListener(evt, () => {
      ensureAudio();
      if (!bgmTimer) tickBgm();
    }, { once: true, passive: true });
  });

  // ==================== DOM & State ====================
  const el = {
    hudName: document.getElementById("hud-player-name"),
    hudCoins: document.getElementById("hud-coins"),
    hudWallet: document.getElementById("hud-wallet"),
    btnMusic: document.getElementById("btn-music"),
    btnSound: document.getElementById("btn-sound"),
    btnPause: document.getElementById("btnPauseGame"),
    btnModesTop: document.getElementById("btn-modes-top"),
    screenLobby: document.getElementById("screen-lobby"),
    screenGame: document.getElementById("screen-game"),
    lblSoloCap: document.getElementById("lbl-solo-cap"),
    lblTourneyCap: document.getElementById("lbl-tourney-cap"),
    playersHud: document.getElementById("players-hud"),
    boardFrame: document.getElementById("board-frame"),
    ludoBoard: document.getElementById("ludo-board"),
    turnDot: document.getElementById("turn-dot"),
    turnText: document.getElementById("turn-text"),
    shotClock: document.getElementById("turn-shot-clock"),
    matchClock: document.getElementById("match-clock"),
    diceTray: document.getElementById("dice-tray"),
    diceCube: document.getElementById("dice-cube"),
    diceLabel: document.getElementById("dice-label"),
    btnRerollAd: document.getElementById("btn-reroll-ad"),
    modalBracket: document.getElementById("modal-bracket"),
    modalVictory: document.getElementById("modal-victory"),
    modalAd: document.getElementById("modal-ad"),
    modalOnline: document.getElementById("modal-online"),
    onlineModalBadge: document.getElementById("online-badge"),
    onlineModalTitle: document.getElementById("online-title"),
    onlineModalSub: document.getElementById("online-sub"),
    onlineSetupView: document.getElementById("online-setup-view"),
    onlineWaitView: document.getElementById("online-wait-view"),
    inputRoomCode: document.getElementById("input-room-code"),
    lblRoomCode: document.getElementById("lbl-room-code"),
    onlineSeatsList: document.getElementById("online-seats-list"),
    onlineWaitStatus: document.getElementById("online-wait-status"),
    btnOnlineStartNow: document.getElementById("btn-online-start-now"),
    modalTourneyChoice: document.getElementById("modal-tourney-choice"),
    pokePopover: document.getElementById("poke-popover"),
    pokeBubble: document.getElementById("poke-bubble"),
    toast: document.getElementById("toast"),
  };

  let match = null;
  let pawnElements = {};
  let hasMadeFirstMove = false;
  let matchElapsedSec = 0;
  let shotClockSec = 15;
  let clockInterval = null;
  let botTimer = null;
  let botWatchdogTimer = null;
  let adBusy = false;
  let tourney = { active: false, round: 1, sf2Winner: "Bot Sapphire" };

  const onlineRoom = {
    active: false,
    kind: "duel",
    dbPath: "",
    code: "",
    isHost: false,
    myColor: "red",
    ref: null,
    listener: null,
    disconnectRef: null,
    lastEventId: "",
    lastPokeId: "",
    started: false,
  };

  function isLocalHumanTurn(player) {
    if (!player || player.isBot) return false;
    if (onlineRoom.active) return player.color === onlineRoom.myColor;
    return true;
  }

  let toastTimer = null;
  function showToast(msg) {
    if (!el.toast) return;
    el.toast.textContent = msg;
    el.toast.classList.remove("hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.add("hidden"), 2500);
  }

  function renderEconomyHud() {
    el.hudName.textContent = userState.name;
    el.hudCoins.textContent = userState.coins.toLocaleString("en-IN");
    el.hudWallet.textContent = `₹${userState.wallet.toFixed(2)}`;
    const today = getTodayStr();
    const sWins = userState.soloDate === today ? userState.soloWins : 0;
    const tWins = userState.tourneyDate === today ? userState.tourneyWins : 0;
    if (el.lblSoloCap) el.lblSoloCap.textContent = `2P vs Bot • Win +₹0.25 Wallet • Today: ${sWins}/${MAX_SOLO_WINS}`;
    if (el.lblTourneyCap) el.lblTourneyCap.textContent = `2-Pawn Quick • +₹0.75 Wallet • Today: ${tWins}/${MAX_TOURNEY_WINS}`;
  }

  // ==================== Board DOM & Rendering ====================
  function buildBoardDom() {
    el.ludoBoard.innerHTML = "";
    const coordCellMap = new Map();
    TRACK.forEach(([r, c], idx) => coordCellMap.set(`${r},${c}`, { type: "track", idx }));
    for (const c of ALL_COLORS) {
      HOME_STRETCH[c].forEach(([r, col]) => coordCellMap.set(`${r},${col}`, { type: "stretch", color: c }));
    }

    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        const cell = document.createElement("div");
        cell.className = "cell";
        const info = coordCellMap.get(`${r},${c}`);
        if (info?.type === "track") {
          for (const col of ALL_COLORS) {
            if (START_INDEX[col] === info.idx) {
              cell.classList.add(`start-${col}`);
              cell.textContent = "★";
            }
          }
          if (STAR_ONLY_INDICES.has(info.idx)) {
            cell.classList.add("safe-star");
            cell.textContent = "★";
          }
        } else if (info?.type === "stretch") {
          cell.classList.add(`track-${info.color}`);
        }
        el.ludoBoard.appendChild(cell);
      }
    }

    for (const color of ALL_COLORS) {
      const base = document.createElement("div");
      base.className = `home-base ${color}`;
      const inner = document.createElement("div");
      inner.className = "base-inner";
      for (let i = 0; i < 4; i++) {
        const slot = document.createElement("div");
        slot.className = "base-slot";
        inner.appendChild(slot);
      }
      base.appendChild(inner);
      el.ludoBoard.appendChild(base);
    }

    const center = document.createElement("div");
    center.className = "center-home";
    center.textContent = "👑";
    el.ludoBoard.appendChild(center);

    const pawnsLayer = document.createElement("div");
    pawnsLayer.className = "pawns-layer";
    pawnElements = {};
    for (const color of ALL_COLORS) {
      for (let i = 0; i < 4; i++) {
        const p = document.createElement("button");
        p.type = "button";
        p.className = `pawn ${color}`;
        p.setAttribute("aria-label", `${COLOR_NAMES[color]} pawn ${i + 1}`);
        p.innerHTML = `<span class="pawn-head" aria-hidden="true"></span><span class="pawn-base" aria-hidden="true"></span>`;
        p.addEventListener("click", () => onHumanPawnClick(color, i));
        pawnsLayer.appendChild(p);
        pawnElements[`${color}-${i}`] = p;
      }
    }
    el.ludoBoard.appendChild(pawnsLayer);
  }

  function spawnFxBurst(xPct, yPct, colorHex) {
    const layer = el.ludoBoard?.querySelector(".pawns-layer");
    if (!layer) return;
    for (let i = 0; i < 12; i++) {
      const dot = document.createElement("span");
      dot.className = "fx-particle";
      const ang = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.3;
      const dist = 16 + Math.random() * 24;
      dot.style.left = `${xPct}%`;
      dot.style.top = `${yPct}%`;
      dot.style.background = i % 2 === 0 ? "#fde047" : colorHex;
      dot.style.setProperty("--tx", `${Math.cos(ang) * dist}px`);
      dot.style.setProperty("--ty", `${Math.sin(ang) * dist}px`);
      layer.appendChild(dot);
      setTimeout(() => dot.remove(), 580);
    }
  }

  function getPawnPct(color, idx, pos) {
    if (pos === -1) return BASE_SLOT_PCT[color][idx];
    if (pos === 56) return CENTER_HOME_PCT[color];
    if (pos <= 50) {
      const [r, c] = TRACK[getGlobalTrackIndex(color, pos)];
      return [c * (100 / 15) + 100 / 30, r * (100 / 15) + 100 / 30];
    }
    const [r, c] = HOME_STRETCH[color][pos - 51];
    return [c * (100 / 15) + 100 / 30, r * (100 / 15) + 100 / 30];
  }

  function renderAll() {
    if (!match) return;
    const curPlayer = match.players[match.turnIndex];

    // 1. 4 Player Status Pills
    el.playersHud.innerHTML = "";
    for (const color of ALL_COLORS) {
      const pObj = match.players.find((p) => p.color === color);
      const chip = document.createElement("div");
      chip.className = "hud-chip";
      if (!pObj) {
        chip.classList.add("inactive");
        chip.innerHTML = `<span class="hud-chip-name">${COLOR_NAMES[color]}</span><span class="hud-chip-score">—</span>`;
      } else {
        if (curPlayer.color === color && match.turnState !== "GAME_OVER") chip.classList.add("active");
        const homeCnt = match.pawns[color].filter((x) => x === 56).length;
        const scoreStr = match.quickLudo ? `${Math.max(0, homeCnt - 2)}/2 🏠` : `${homeCnt}/4 🏠`;
        const canPoke = onlineRoom.active ? pObj.color !== onlineRoom.myColor : pObj.isBot;
        const pokeBadge = canPoke ? `<span class="hud-poke-badge" aria-hidden="true">💬</span>` : "";
        chip.innerHTML = `${pokeBadge}<span class="hud-chip-name">${pObj.isBot ? "🤖 " : ""}${pObj.name}</span><span class="hud-chip-score">${scoreStr}</span>`;
        if (canPoke) {
          chip.classList.add("pokeable");
          chip.addEventListener("click", (e) => openPokeMenu(pObj, e.currentTarget));
        }
      }
      el.playersHud.appendChild(chip);
    }

    // 2. Pawns
    const movableSet =
      match.turnState === "WAIT_MOVE" && isLocalHumanTurn(curPlayer)
        ? new Set(getMovablePawns(match, curPlayer.color, match.dice))
        : new Set();

    for (const color of ALL_COLORS) {
      const isActive = match.activeColors.includes(color);
      for (let i = 0; i < 4; i++) {
        const pEl = pawnElements[`${color}-${i}`];
        if (!pEl) continue;
        if (!isActive) {
          pEl.classList.add("hidden");
          continue;
        }
        pEl.classList.remove("hidden");
        const [x, y] = getPawnPct(color, i, match.pawns[color][i]);
        pEl.style.left = `${x}%`;
        pEl.style.top = `${y}%`;
        pEl.classList.toggle("movable", color === curPlayer.color && movableSet.has(i));
      }
    }

    // 3. Controls & Visible Dice Tray
    el.turnDot.style.background = COLOR_HEX[curPlayer.color];
    el.diceTray.style.display = "grid";
    el.diceTray.style.opacity = "1";
    el.diceTray.style.visibility = "visible";

    const humanCanRoll = match.turnState === "WAIT_ROLL" && isLocalHumanTurn(curPlayer) && !paused && !adBusy;
    el.diceTray.classList.toggle("can-roll", humanCanRoll);
    el.diceTray.classList.toggle("is-rolling", match.turnState === "ROLLING");
    if (el.diceLabel) {
      el.diceLabel.textContent =
        match.turnState === "ROLLING"
          ? "ROLLING..."
          : humanCanRoll
          ? "TAP DICE"
          : curPlayer.isBot
          ? "BOT TURN"
          : `ROLLED ${match.dice || ""}`;
    }
    el.btnRerollAd.disabled = !(
      (match.turnState === "WAIT_MOVE" || match.turnState === "WAIT_ROLL") &&
      isLocalHumanTurn(curPlayer) &&
      !match.rerollUsed &&
      match.dice !== null
    );

    if (match.dice) el.diceCube.setAttribute("data-face", String(match.dice));

    if (match.turnState === "GAME_OVER") {
      el.turnText.textContent = "Match Complete!";
    } else if (match.turnState === "WAIT_ROLL") {
      el.turnText.textContent = isLocalHumanTurn(curPlayer) ? `${curPlayer.name} — Roll Dice!` : `Waiting for ${curPlayer.name}...`;
    } else if (match.turnState === "BOT_THINKING") {
      el.turnText.textContent = `🤖 ${curPlayer.name} is thinking...`;
    } else if (match.turnState === "ROLLING") {
      el.turnText.textContent = `${curPlayer.isBot ? "🤖 " : ""}${curPlayer.name} is rolling...`;
    } else if (match.turnState === "WAIT_MOVE") {
      el.turnText.textContent = curPlayer.isBot
        ? `🤖 ${curPlayer.name} rolled ${match.dice} — moving pawn!`
        : `${curPlayer.name} rolled ${match.dice} — Tap a glowing pawn!`;
    } else if (match.turnState === "ANIMATING") {
      el.turnText.textContent = `${curPlayer.isBot ? "🤖 " : ""}${curPlayer.name} moving...`;
    }

    // Clocks
    const mins = Math.floor(matchElapsedSec / 60);
    const secs = matchElapsedSec % 60;
    el.matchClock.textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    if (match.quickLudo && match.turnState !== "GAME_OVER") {
      el.shotClock.classList.remove("hidden");
      el.shotClock.textContent = hasMadeFirstMove ? `⏱ ${shotClockSec}s` : "⏱ READY";
      el.shotClock.classList.toggle("urgent", hasMadeFirstMove && shotClockSec <= 5);
    } else {
      el.shotClock.classList.add("hidden");
    }
  }

  // ==================== Unified Turn Pipeline ====================
  function clearBotTimers() {
    clearTimeout(botTimer);
    clearTimeout(botWatchdogTimer);
    botTimer = null;
    botWatchdogTimer = null;
  }

  function makeEventId() {
    return `${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
  }

  function pushOnlineGameState(eventType, eventActor, extra = {}) {
    if (!onlineRoom.active || !onlineRoom.ref || !match) return;
    const eid = makeEventId();
    onlineRoom.lastEventId = eid;
    const payload = {
      turnIndex: match.turnIndex,
      turnState: match.turnState,
      dice: match.dice,
      consecutiveSixes: match.consecutiveSixes,
      pawns: match.pawns,
      rankings: match.rankings,
      hasMadeFirstMove,
      eventId: eid,
      eventType,
      eventActor,
      eventDice: extra.eventDice ?? match.dice,
      eventPawn: extra.eventPawn ?? null,
      eventToast: extra.eventToast ?? "",
    };
    onlineRoom.ref.child("game").set(payload).catch(() => {});
    if (match.turnState === "GAME_OVER") {
      onlineRoom.ref.child("status").set("finished").catch(() => {});
    }
  }

  function scheduleBotIfNeeded() {
    clearBotTimers();
    if (!match || match.turnState === "GAME_OVER" || paused) return;
    if (onlineRoom.active && !onlineRoom.isHost) return;
    const cur = match.players[match.turnIndex];
    if (!cur || !cur.isBot) return;

    if (match.turnState === "WAIT_ROLL") {
      match.turnState = "BOT_THINKING";
      renderAll();
      botTimer = setTimeout(() => {
        if (!match || paused || match.turnState !== "BOT_THINKING") return;
        performDiceRoll(cur.color, true);
      }, 650);
    } else if (match.turnState === "WAIT_MOVE") {
      botTimer = setTimeout(() => {
        if (!match || paused || match.turnState !== "WAIT_MOVE") return;
        const bestIdx = chooseBestBotPawn(match, cur.color, match.dice);
        if (bestIdx !== null) performPawnMove(cur.color, bestIdx);
        else advanceTurn();
      }, 550);
    }

    // 2.5s Bulletproof Watchdog Failsafe
    botWatchdogTimer = setTimeout(() => {
      if (!match || match.turnState === "GAME_OVER" || paused) return;
      const active = match.players[match.turnIndex];
      if (!active || !active.isBot) return;
      if (match.turnState === "BOT_THINKING" || match.turnState === "WAIT_ROLL") {
        performDiceRoll(active.color, true);
      } else if (match.turnState === "WAIT_MOVE") {
        const bestIdx = chooseBestBotPawn(match, active.color, match.dice);
        if (bestIdx !== null) performPawnMove(active.color, bestIdx);
        else advanceTurn();
      }
    }, 2500);
  }

  function advanceTurn(fromMove = false, movedPawn = null, moveToast = "") {
    clearBotTimers();
    if (!match || match.turnState === "GAME_OVER") return;
    const prevColor = match.players[match.turnIndex]?.color || "red";
    let next = (match.turnIndex + 1) % match.players.length;
    let guard = 0;
    while (match.rankings.includes(match.activeColors[next]) && guard < 4) {
      next = (next + 1) % match.players.length;
      guard++;
    }
    match.turnIndex = next;
    match.turnState = "WAIT_ROLL";
    match.dice = null;
    match.consecutiveSixes = 0;
    match.rerollUsed = false;
    shotClockSec = 15;
    if (onlineRoom.active) {
      pushOnlineGameState(fromMove ? "move" : "pass", prevColor, {
        eventPawn: movedPawn,
        eventToast: moveToast,
      });
    }
    renderAll();
    scheduleBotIfNeeded();
  }

  function performDiceRoll(actorColor, isBotCall = false) {
    if (!match || paused || match.turnState === "GAME_OVER") return;
    const cur = match.players[match.turnIndex];
    if (cur.color !== actorColor) return;
    if (!isBotCall && (!isLocalHumanTurn(cur) || match.turnState !== "WAIT_ROLL")) return;
    if (isBotCall && match.turnState !== "BOT_THINKING" && match.turnState !== "WAIT_ROLL") return;

    if (!cur.isBot && !hasMadeFirstMove) {
      hasMadeFirstMove = true;
    }

    match.turnState = "ROLLING";
    const rollVal = Math.floor(Math.random() * 6) + 1;
    playDiceSfx();
    renderAll();

    setTimeout(() => {
      if (!match || match.turnState === "GAME_OVER") return;
      match.dice = rollVal;

      if (rollVal === 6) {
        match.consecutiveSixes += 1;
        if (match.consecutiveSixes >= 3) {
          const msg = `Three 6s! ${cur.name} forfeits turn.`;
          showToast(msg);
          match.turnState = "ANIMATING";
          if (onlineRoom.active) pushOnlineGameState("roll", cur.color, { eventDice: rollVal, eventToast: msg });
          renderAll();
          setTimeout(() => advanceTurn(false, null, msg), 750);
          return;
        }
      } else {
        match.consecutiveSixes = 0;
      }

      const movable = getMovablePawns(match, cur.color, rollVal);
      if (movable.length === 0) {
        el.turnText.textContent = `${cur.isBot ? "🤖 " : ""}${cur.name} rolled ${rollVal} — No moves`;
        match.turnState = "ANIMATING";
        el.diceCube.setAttribute("data-face", String(rollVal));
        if (onlineRoom.active) pushOnlineGameState("roll", cur.color, { eventDice: rollVal });
        setTimeout(() => advanceTurn(false, null), 700);
        return;
      }

      match.turnState = "WAIT_MOVE";
      if (onlineRoom.active) pushOnlineGameState("roll", cur.color, { eventDice: rollVal });
      renderAll();
      if (cur.isBot) {
        scheduleBotIfNeeded();
      }
    }, 450);
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function performPawnMove(color, pawnIdx) {
    if (!match || match.turnState === "GAME_OVER") return;
    clearBotTimers();
    match.turnState = "ANIMATING";
    renderAll();

    const pEl = pawnElements[`${color}-${pawnIdx}`];
    const cur = match.players[match.turnIndex];
    let bonusTurn = match.dice === 6;
    let moveToast = "";

    try {
      if (pEl && cur.isBot) pEl.classList.add("bot-moving");
      const startPos = match.pawns[color][pawnIdx];
      const diceVal = match.dice;

      if (startPos === -1) {
        match.pawns[color][pawnIdx] = 0;
        if (pEl) pEl.classList.add("hopping");
        playHopSfx();
        renderAll();
        await sleep(170);
        if (pEl) pEl.classList.remove("hopping");
      } else {
        for (let s = 1; s <= diceVal; s++) {
          match.pawns[color][pawnIdx] = startPos + s;
          if (pEl) pEl.classList.add("hopping");
          playHopSfx();
          renderAll();
          await sleep(140);
          if (pEl) pEl.classList.remove("hopping");
        }
      }

      const endPos = match.pawns[color][pawnIdx];
      // Capture check on outer track (0..50)
      if (endPos >= 0 && endPos <= 50) {
        const gIdx = getGlobalTrackIndex(color, endPos);
        if (!SAFE_TRACK_INDICES.has(gIdx)) {
          for (const opp of match.activeColors) {
            if (opp === color) continue;
            for (let oi = 0; oi < 4; oi++) {
              const op = match.pawns[opp][oi];
              if (op >= 0 && op <= 50 && getGlobalTrackIndex(opp, op) === gIdx) {
                match.pawns[opp][oi] = -1;
                bonusTurn = true;
                playCaptureSfx();
                const [fxX, fxY] = getPawnPct(color, pawnIdx, endPos);
                spawnFxBurst(fxX, fxY, COLOR_HEX[opp]);
                el.boardFrame?.classList.remove("shake");
                void el.boardFrame?.offsetWidth;
                el.boardFrame?.classList.add("shake");
                moveToast = `💥 ${COLOR_NAMES[color]} captured ${COLOR_NAMES[opp]}!`;
                showToast(moveToast);
              }
            }
          }
        }
      }

      // Home center check
      if (endPos === 56) {
        bonusTurn = true;
        playHomeSfx();
        const [hx, hy] = getPawnPct(color, pawnIdx, 56);
        spawnFxBurst(hx, hy, COLOR_HEX[color]);
        if (!moveToast) moveToast = `👑 ${COLOR_NAMES[color]} pawn reached Home!`;
        showToast(`👑 ${COLOR_NAMES[color]} pawn reached Home!`);
        if (match.pawns[color].every((x) => x === 56) && !match.rankings.includes(color)) {
          match.rankings.push(color);
          if (match.rankings.length >= match.activeColors.length - 1) {
            for (const c of match.activeColors) {
              if (!match.rankings.includes(c)) match.rankings.push(c);
            }
            match.turnState = "GAME_OVER";
            if (onlineRoom.active) pushOnlineGameState("move", color, { eventPawn: pawnIdx, eventToast: moveToast });
            renderAll();
            finishMatch();
            return;
          }
        }
      }
    } finally {
      if (pEl) pEl.classList.remove("bot-moving");
    }

    if (bonusTurn && !match.rankings.includes(color)) {
      match.turnState = "WAIT_ROLL";
      match.dice = null;
      match.rerollUsed = false;
      shotClockSec = 15;
      if (onlineRoom.active) pushOnlineGameState("move", color, { eventPawn: pawnIdx, eventToast: moveToast });
      renderAll();
      scheduleBotIfNeeded();
    } else {
      advanceTurn(true, pawnIdx, moveToast);
    }
  }

  function onHumanPawnClick(color, pawnIdx) {
    ensureAudio();
    if (!match || paused || match.turnState !== "WAIT_MOVE") return;
    const cur = match.players[match.turnIndex];
    if (!isLocalHumanTurn(cur) || cur.color !== color) return;
    if (!canPawnMove(match, color, pawnIdx, match.dice)) return;
    performPawnMove(color, pawnIdx);
  }

  // ==================== Match Start, Tournament & Victory ====================
  function showScreen(name) {
    const isGame = name === "game";
    el.screenLobby.classList.toggle("hidden", isGame);
    el.screenGame.classList.toggle("hidden", !isGame);
    el.btnPause.classList.toggle("hidden", !isGame);
    el.btnModesTop.classList.toggle("hidden", !isGame);
  }

  function startMatch({ modeKey, playerCount, playerNames, botFlags, quickLudo = false }) {
    clearBotTimers();
    clearInterval(clockInterval);
    paused = false;
    hasMadeFirstMove = false;
    matchElapsedSec = 0;
    shotClockSec = 15;
    el.modalVictory.classList.add("hidden");
    el.modalBracket.classList.add("hidden");

    match = createMatchState({ modeKey, playerCount, playerNames, botFlags, quickLudo });
    buildBoardDom();
    showScreen("game");
    renderAll();

    clockInterval = setInterval(() => {
      if (!match || paused || match.turnState === "GAME_OVER" || !hasMadeFirstMove || adBusy) return;
      matchElapsedSec += 1;
      if (match.quickLudo) {
        shotClockSec = Math.max(0, shotClockSec - 1);
        if (shotClockSec <= 0) {
          const cur = match.players[match.turnIndex];
          if (isLocalHumanTurn(cur)) {
            if (match.turnState === "WAIT_ROLL") performDiceRoll(cur.color, false);
            else if (match.turnState === "WAIT_MOVE") {
              const m = getMovablePawns(match, cur.color, match.dice);
              if (m.length > 0) performPawnMove(cur.color, m[0]);
            }
          }
          shotClockSec = 15;
        }
      }
      renderAll();
    }, 1000);

    scheduleBotIfNeeded();
  }

  function spawnConfetti() {
    const cols = ["#fcd34d", "#f59e0b", "#00f0ff", "#34d399", "#f8fafc"];
    for (let i = 0; i < 28; i++) {
      const c = document.createElement("span");
      c.className = "ludo-confetti";
      c.style.left = `${Math.random() * 100}vw`;
      c.style.background = cols[i % cols.length];
      c.style.animationDelay = `${Math.random() * 0.45}s`;
      c.style.animationDuration = `${1.6 + Math.random()}s`;
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 2800);
    }
  }

  async function finishMatch() {
    clearBotTimers();
    clearInterval(clockInterval);
    playWinSfx();

    const winnerColor = match.rankings[0];
    const winnerObj = match.players.find((p) => p.color === winnerColor);
    const localWon = Boolean(
      winnerObj &&
      !winnerObj.isBot &&
      (!onlineRoom.active || winnerObj.color === onlineRoom.myColor)
    );

    if (tourney.active && tourney.round === 1 && localWon) {
      showLevelTransitionAd("Advancing to Tournament Final...", () => {
        openBracketModal(2);
      });
      return;
    }

    const isChamp = (tourney.active && tourney.round === 2 && localWon) || (onlineRoom.active && onlineRoom.kind === "tourney" && localWon);
    if (isChamp) spawnConfetti();
    tourney.active = false;

    const rewardPill = document.getElementById("victory-reward-pill");
    const trophy = document.getElementById("victory-trophy");
    const title = document.getElementById("victory-title");
    const sub = document.getElementById("victory-sub");
    const ranks = document.getElementById("victory-rankings");

    trophy.textContent = localWon ? "🏆" : "🎲";
    title.textContent = isChamp ? "Tournament Champion!" : localWon ? "Victory!" : `${winnerObj?.name || "Bot"} Wins!`;
    sub.textContent = onlineRoom.active
      ? (onlineRoom.kind === "duel" ? "Online 1v1 Duel Complete" : "Online 4P Tournament Complete")
      : (match.modeKey === "duel" ? "Local Duel Complete" : "Match Complete");
    rewardPill.classList.add("hidden");

    ranks.innerHTML = match.rankings
      .map((c, idx) => {
        const p = match.players.find((x) => x.color === c);
        const medals = ["🥇", "🥈", "🥉", "4️⃣"];
        return `<div class="rank-row"><span>${medals[idx] || ""} ${p?.name || COLOR_NAMES[c]}</span><span style="color:${COLOR_HEX[c]}">${COLOR_NAMES[c]}</span></div>`;
      })
      .join("");

    el.modalVictory.classList.remove("hidden");

    const reward = await settleEconomyMatch(match.modeKey, localWon, isChamp);
    if (reward) {
      rewardPill.textContent = reward;
      rewardPill.classList.remove("hidden");
      showToast(`🎉 ${reward}`);
    }
  }

  function openBracketModal(round) {
    tourney.active = true;
    tourney.round = round;
    const sf1p1 = document.getElementById("br-sf1-p1");
    const finp1 = document.getElementById("br-fin-p1");
    const finp2 = document.getElementById("br-fin-p2");
    const goBtn = document.getElementById("btn-bracket-go");
    sf1p1.textContent = `👑 ${userState.name}`;
    if (round === 1) {
      tourney.sf2Winner = Math.random() < 0.5 ? "Bot Sapphire" : "Bot Amber";
      finp1.textContent = "TBD";
      finp2.textContent = "TBD";
      goBtn.textContent = "▶ Start Semifinal";
    } else {
      finp1.textContent = `👑 ${userState.name}`;
      finp2.textContent = `🤖 ${tourney.sf2Winner}`;
      goBtn.textContent = "🏆 Play Final";
    }
    el.modalBracket.classList.remove("hidden");
  }

  // ==================== AdsGram Integration (Transitions & Rewarded Only) ====================
  const ADSGRAM_BLOCK_ID = "64076";

  function getAdsgramBlockId() {
    if (window.__tzAdsgram && typeof window.__tzAdsgram.getBlockId === "function") {
      return window.__tzAdsgram.getBlockId(ADSGRAM_BLOCK_ID);
    }
    try {
      const qBlock = new URLSearchParams(window.location.search).get("blockId");
      if (qBlock && /^\d+$/.test(qBlock.trim())) return String(qBlock.trim());
    } catch (_) {}
    return String(ADSGRAM_BLOCK_ID);
  }

  async function showRewardedAd(onReward, onError) {
    if (window.__tzAdsgram) window.__tzAdsgram.hydrateHash();
    if (window.__tzAdsgram && !window.__tzAdsgram.isInsideTelegram()) {
      showToast("Open inside Telegram to watch rewarded ads.");
      if (typeof onError === "function") onError(new Error("outside_telegram"));
      return false;
    }
    const sdk = window.__tzAdsgram
      ? await window.__tzAdsgram.waitForSdk(3000)
      : (window.Adsgram && typeof window.Adsgram.init === "function" ? window.Adsgram : null);
    if (!sdk) {
      showToast("Ad SDK still loading. Try again.");
      if (typeof onError === "function") onError(new Error("adsgram_unavailable"));
      return false;
    }
    const blockId = getAdsgramBlockId();
    try {
      const controller = sdk.init({ blockId: blockId });
      if (!controller || typeof controller.show !== "function") {
        throw new Error("adsgram_controller_invalid");
      }
      const result = await controller.show();
      if (result && result.done === false) {
        if (typeof onError === "function") onError(new Error("ad_skipped"));
        return false;
      }
      if (typeof onReward === "function") onReward(result);
      return true;
    } catch (err) {
      console.error("[AdsGram Error]", blockId, err);
      const msg = (err && (err.description || err.message)) || "Ad not filled right now, try again.";
      showToast(msg);
      if (typeof onError === "function") onError(err);
      return false;
    }
  }

  function showLevelTransitionAd(label, onComplete) {
    if (adBusy) return;
    adBusy = true;
    let done = false;
    let timer = null;

    function finish() {
      if (done) return;
      done = true;
      clearTimeout(timer);
      el.modalAd.classList.add("hidden");
      adBusy = false;
      onComplete?.();
    }

    if (window.__tzAdsgram) window.__tzAdsgram.hydrateHash();
      if ((window.__tzAdsgram && !window.__tzAdsgram.isInsideTelegram()) || !window.Adsgram || typeof window.Adsgram.init !== "function") {
      finish();
      return;
    }

    timer = setTimeout(finish, 5000);
    try {
      const adController = window.Adsgram.init({ blockId: getAdsgramBlockId() });
      if (adController && typeof adController.show === "function") {
        adController.show().then(finish).catch(finish);
        return;
      }
    } catch (_) {}
    finish();
  }

  // ==================== Poke Banter ====================
  const POKES = ["Hurry up! ⏳", "Nice roll! 🎲", "Watch out! 🔥", "Boom! 💥"];
  const BOT_REPLIES = ["Bring it on! 😎", "Watch me win! 🏆", "Too fast for you! ⚡", "Haha! 🎲"];
  function openPokeMenu(targetPlayer, anchor) {
    el.pokePopover.innerHTML = "";
    POKES.forEach((phrase) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "poke-phrase-btn";
      b.textContent = phrase;
      b.addEventListener("click", () => {
        el.pokePopover.classList.add("hidden");
        playPokeBoing();
        anchor.classList.remove("poked");
        void anchor.offsetWidth;
        anchor.classList.add("poked");
        el.pokeBubble.textContent = `${userState.name} → ${targetPlayer.name}: ${phrase}`;
        el.pokeBubble.classList.remove("hidden");
        if (onlineRoom.active && onlineRoom.ref) {
          const pid = makeEventId();
          onlineRoom.lastPokeId = pid;
          onlineRoom.ref.child("poke").set({
            id: pid,
            from: userState.name,
            to: targetPlayer.name,
            phrase,
          }).catch(() => {});
          setTimeout(() => el.pokeBubble.classList.add("hidden"), 2000);
          return;
        }
        setTimeout(() => {
          if (!match || match.turnState === "GAME_OVER") return;
          const reply = BOT_REPLIES[Math.floor(Math.random() * BOT_REPLIES.length)];
          el.pokeBubble.textContent = `🤖 ${targetPlayer.name}: ${reply}`;
          playPokeBoing();
          setTimeout(() => el.pokeBubble.classList.add("hidden"), 1800);
        }, 900);
      });
      el.pokePopover.appendChild(b);
    });
    const rect = anchor.getBoundingClientRect();
    el.pokePopover.style.top = `${rect.bottom + 6}px`;
    el.pokePopover.style.left = `${Math.min(global.innerWidth - 190, Math.max(8, rect.left))}px`;
    el.pokePopover.classList.remove("hidden");
  }

  // ==================== Online Multiplayer (Firebase RTDB) ====================
  function genRoomCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let out = "";
    for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function getOnlineInviteLink(kind, code) {
    const param = kind === "tourney" ? `tourn_${code}` : `room_${code}`;
    return `https://t.me/TapZoneArcadeBot/ludoexpress?startapp=${param}`;
  }

  function leaveOnlineRoom() {
    if (onlineRoom.disconnectRef) {
      try { onlineRoom.disconnectRef.cancel(); } catch (_) {}
      onlineRoom.disconnectRef = null;
    }
    if (onlineRoom.ref && onlineRoom.listener) {
      try { onlineRoom.ref.off("value", onlineRoom.listener); } catch (_) {}
    }
    if (onlineRoom.ref && !onlineRoom.started && onlineRoom.myColor) {
      try { onlineRoom.ref.child(`seats/${onlineRoom.myColor}/connected`).set(false); } catch (_) {}
    }
    onlineRoom.active = false;
    onlineRoom.ref = null;
    onlineRoom.listener = null;
    onlineRoom.started = false;
    onlineRoom.lastEventId = "";
    onlineRoom.lastPokeId = "";
  }

  function openOnlineModal(kind) {
    leaveOnlineRoom();
    onlineRoom.kind = kind;
    if (el.onlineModalBadge) {
      el.onlineModalBadge.textContent = kind === "tourney" ? "🏆 ONLINE 4P TOURNAMENT" : "⚔️ ONLINE 1V1 DUEL";
    }
    if (el.onlineModalTitle) {
      el.onlineModalTitle.textContent = kind === "tourney" ? "4P Online Tournament" : "Play With Friend";
    }
    if (el.onlineModalSub) {
      el.onlineModalSub.textContent = kind === "tourney"
        ? "-250 Coins Entry • +₹0.75 Wallet Champion Prize"
        : "Create a room or enter a 6-char code";
    }
    el.onlineSetupView?.classList.remove("hidden");
    el.onlineWaitView?.classList.add("hidden");
    if (el.inputRoomCode) el.inputRoomCode.value = "";
    el.modalOnline?.classList.remove("hidden");
  }

  function renderOnlineWaitRoom(room) {
    const seatColors = onlineRoom.kind === "tourney" ? ["red", "green", "yellow", "blue"] : ["red", "yellow"];
    el.lblRoomCode.textContent = onlineRoom.code;
    const seats = room?.seats || {};
    let filledCount = 0;
    el.onlineSeatsList.innerHTML = seatColors.map((c) => {
      const s = seats[c];
      if (s) filledCount++;
      const label = s ? `${s.isBot ? "🤖 " : "👤 "}${s.name}` : "Waiting...";
      return `<div class="online-seat ${s ? "filled" : ""}"><span style="color:${COLOR_HEX[c]}">● ${COLOR_NAMES[c]}</span><span>${label}</span></div>`;
    }).join("");

    const need = seatColors.length;
    el.onlineWaitStatus.textContent = filledCount >= need
      ? "All players ready! Starting match..."
      : `Waiting for players (${filledCount}/${need})...`;
    el.btnOnlineStartNow.classList.toggle("hidden", !(onlineRoom.isHost && onlineRoom.kind === "tourney" && filledCount < need));
  }

  function attachOnlineRoomListener(dbPath, code, kind, myColor, isHost) {
    const db = fbDb;
    const ref = db.ref(dbPath);
    onlineRoom.active = true;
    onlineRoom.kind = kind;
    onlineRoom.dbPath = dbPath;
    onlineRoom.code = code;
    onlineRoom.myColor = myColor;
    onlineRoom.isHost = isHost;
    onlineRoom.ref = ref;
    onlineRoom.started = false;
    onlineRoom.lastEventId = "";
    onlineRoom.lastPokeId = "";

    const connRef = ref.child(`seats/${myColor}/connected`);
    connRef.set(true).catch(() => {});
    onlineRoom.disconnectRef = connRef.onDisconnect();
    onlineRoom.disconnectRef.set(false);

    el.onlineSetupView.classList.add("hidden");
    el.onlineWaitView.classList.remove("hidden");
    el.modalOnline.classList.remove("hidden");

    onlineRoom.listener = ref.on("value", (snap) => {
      const room = snap.val();
      if (!room) return;

      if (room.status === "waiting") {
        renderOnlineWaitRoom(room);
        const seatColors = kind === "tourney" ? ["red", "green", "yellow", "blue"] : ["red", "yellow"];
        const allJoined = seatColors.every((c) => Boolean(room.seats && room.seats[c]));
        if (allJoined && isHost) {
          ref.child("status").set("playing").catch(() => {});
        }
        return;
      }

      if (room.status === "playing" && !onlineRoom.started) {
        onlineRoom.started = true;
        el.modalOnline.classList.add("hidden");
        tourney.active = false;
        const seatColors = kind === "tourney" ? ["red", "green", "yellow", "blue"] : ["red", "yellow"];
        const playerNames = seatColors.map((c) => room.seats?.[c]?.name || COLOR_NAMES[c]);
        const botFlags = seatColors.map((c) => Boolean(room.seats?.[c]?.isBot));
        startMatch({
          modeKey: kind === "tourney" ? "tournament" : "duel",
          playerCount: seatColors.length,
          playerNames,
          botFlags,
          quickLudo: kind === "tourney",
        });
      }

      if (!onlineRoom.started || !match) return;

      // Sync Poke banter
      if (room.poke && room.poke.id && room.poke.id !== onlineRoom.lastPokeId) {
        onlineRoom.lastPokeId = room.poke.id;
        if (room.poke.from !== userState.name) {
          playPokeBoing();
          el.pokeBubble.textContent = `${room.poke.from} → ${room.poke.to}: ${room.poke.phrase}`;
          el.pokeBubble.classList.remove("hidden");
          setTimeout(() => el.pokeBubble.classList.add("hidden"), 2200);
        }
      }

      // Check disconnect forfeit / bot takeover
      for (const c of match.activeColors) {
        const s = room.seats?.[c];
        if (s && !s.isBot && s.connected === false && match.turnState !== "GAME_OVER" && !match.rankings.includes(c)) {
          if (kind === "duel") {
            match.rankings = [onlineRoom.myColor, c];
            match.turnState = "GAME_OVER";
            showToast("🏆 Opponent disconnected — You Win!");
            pushOnlineGameState("forfeit", onlineRoom.myColor, { eventToast: "Opponent disconnected!" });
            renderAll();
            finishMatch();
            return;
          } else {
            const p = match.players.find((x) => x.color === c);
            if (p && !p.isBot) {
              p.isBot = true;
              p.name = `🤖 ${p.name}`;
              showToast(`⚠️ ${s.name} disconnected — Bot took over!`);
              renderAll();
              scheduleBotIfNeeded();
            }
          }
        }
      }

      // Sync game state
      const g = room.game;
      if (g && g.eventId && g.eventId !== onlineRoom.lastEventId) {
        onlineRoom.lastEventId = g.eventId;
        const isRemoteActor = g.eventActor !== onlineRoom.myColor && !(onlineRoom.isHost && match.players.find((p) => p.color === g.eventActor)?.isBot);
        if (isRemoteActor) {
          if (g.hasMadeFirstMove) hasMadeFirstMove = true;
          match.turnIndex = typeof g.turnIndex === "number" ? g.turnIndex : match.turnIndex;
          match.turnState = g.turnState || match.turnState;
          match.dice = g.dice !== undefined ? g.dice : null;
          match.consecutiveSixes = g.consecutiveSixes || 0;
          if (g.pawns) {
            for (const c of match.activeColors) {
              if (Array.isArray(g.pawns[c])) match.pawns[c] = g.pawns[c].slice();
            }
          }
          match.rankings = Array.isArray(g.rankings) ? g.rankings.slice() : [];
          shotClockSec = 15;
          if (g.eventType === "roll") playDiceSfx();
          else if (g.eventType === "move") playHopSfx();
          if (g.eventToast) showToast(g.eventToast);
          renderAll();
          if (match.turnState === "GAME_OVER") {
            finishMatch();
          } else {
            scheduleBotIfNeeded();
          }
        }
      }
    });
  }

  async function createOnlineRoom(kind) {
    const createBtn = document.getElementById("btn-online-create");
    if (createBtn) createBtn.disabled = true;
    try {
      const db = await getDb().catch(() => null);
      if (!db) return showToast("⚠️ Online server unavailable!");
      if (kind === "tourney") {
        const today = getTodayStr();
        const tWins = userState.tourneyDate === today ? userState.tourneyWins : 0;
        if (tWins >= MAX_TOURNEY_WINS) return showToast("⏳ Daily Tournament limit (2/2) reached!");
        if (userState.coins < 250) return showToast("⚠️ Need 250 Coins for Tournament!");
        const ok = await deductCoinsTx(250);
        if (!ok) return showToast("⚠️ Insufficient Coins!");
        showToast("🏆 -250 Coins • Room Created!");
      }
      const code = genRoomCode();
      const dbPath = `${kind === "tourney" ? "ludo_tournaments" : "ludo_rooms"}/${code}`;
      await db.ref(dbPath).set({
        kind,
        code,
        hostUid: userState.uid,
        status: "waiting",
        createdAt: Date.now(),
        seats: {
          red: { uid: userState.uid, name: userState.name, isBot: false, connected: true },
        },
      });
      attachOnlineRoomListener(dbPath, code, kind, "red", true);
    } catch (_) {
      showToast("⚠️ Could not create room. Please try again!");
    } finally {
      if (createBtn) createBtn.disabled = false;
    }
  }

  async function joinOnlineRoom(kind, rawCode) {
    const code = (rawCode || "").trim().toUpperCase();
    if (code.length < 4) return showToast("⚠️ Enter a valid 6-char room code!");
    try {
      const db = await getDb().catch(() => null);
      if (!db) return showToast("⚠️ Online server unavailable!");
      const dbPath = `${kind === "tourney" ? "ludo_tournaments" : "ludo_rooms"}/${code}`;
      const snap = await db.ref(dbPath).once("value");
      if (!snap.exists()) return showToast("❌ Room not found!");
      const room = snap.val();
      if (room.status !== "waiting") return showToast("⚠️ Match already started!");
      const seatColors = kind === "tourney" ? ["red", "green", "yellow", "blue"] : ["red", "yellow"];
      const existingColor = seatColors.find((c) => room.seats?.[c]?.uid === userState.uid);
      const openColor = existingColor || seatColors.find((c) => !room.seats || !room.seats[c]);
      if (!openColor) return showToast("⚠️ Room is full!");

      if (kind === "tourney" && !existingColor) {
        const today = getTodayStr();
        const tWins = userState.tourneyDate === today ? userState.tourneyWins : 0;
        if (tWins >= MAX_TOURNEY_WINS) return showToast("⏳ Daily Tournament limit (2/2) reached!");
        if (userState.coins < 250) return showToast("⚠️ Need 250 Coins for Tournament!");
        const ok = await deductCoinsTx(250);
        if (!ok) return showToast("⚠️ Insufficient Coins!");
        showToast("🏆 -250 Coins • Joined Tournament!");
      }

      await db.ref(`${dbPath}/seats/${openColor}`).set({
        uid: userState.uid,
        name: userState.name,
        isBot: false,
        connected: true,
      });
      attachOnlineRoomListener(dbPath, code, kind, openColor, room.hostUid === userState.uid);
    } catch (_) {
      showToast("⚠️ Could not join room. Please try again!");
    }
  }

  // ==================== UI Bindings & Pause Hooks ====================
  el.diceTray.addEventListener("click", () => {
    ensureAudio();
    const cur = match?.players[match.turnIndex];
    if (isLocalHumanTurn(cur)) performDiceRoll(cur.color, false);
  });
  el.diceTray.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      el.diceTray.click();
    }
  });
  el.btnRerollAd.addEventListener("click", () => {
    if (!match || match.rerollUsed || adBusy) return;
    const cur = match.players[match.turnIndex];
    if (!isLocalHumanTurn(cur)) return;
    adBusy = true;
    showRewardedAd(
      () => {
        adBusy = false;
        match.rerollUsed = true;
        match.turnState = "WAIT_ROLL";
        performDiceRoll(cur.color, false);
      },
      () => {
        adBusy = false;
      }
    );
  });

  document.getElementById("btn-mode-free").addEventListener("click", () => {
    leaveOnlineRoom();
    tourney.active = false;
    startMatch({ modeKey: "free", playerCount: 2, playerNames: [userState.name, "Bot Yellow"], botFlags: [false, true] });
  });

  document.getElementById("btn-mode-solo").addEventListener("click", async () => {
    leaveOnlineRoom();
    const today = getTodayStr();
    const sWins = userState.soloDate === today ? userState.soloWins : 0;
    if (sWins >= MAX_SOLO_WINS) return showToast("⏳ Daily Solo Prize limit (5/5) reached!");
    if (userState.coins < 50) return showToast("⚠️ Need 50 Coins for Solo Prize Match!");
    const ok = await deductCoinsTx(50);
    if (!ok) return showToast("⚠️ Insufficient Coins!");
    tourney.active = false;
    showToast("💰 -50 Coins • Solo Prize Match!");
    startMatch({ modeKey: "solo", playerCount: 2, playerNames: [userState.name, "Bot Yellow"], botFlags: [false, true] });
  });

  document.getElementById("btn-mode-duel").addEventListener("click", () => {
    openOnlineModal("duel");
  });

  document.getElementById("btn-mode-tourney").addEventListener("click", () => {
    const today = getTodayStr();
    const tWins = userState.tourneyDate === today ? userState.tourneyWins : 0;
    if (tWins >= MAX_TOURNEY_WINS) return showToast("⏳ Daily Tournament limit (2/2) reached!");
    if (userState.coins < 250) return showToast("⚠️ Need 250 Coins for Tournament!");
    el.modalTourneyChoice.classList.remove("hidden");
  });

  document.getElementById("btn-tourney-bots").addEventListener("click", async () => {
    el.modalTourneyChoice.classList.add("hidden");
    leaveOnlineRoom();
    const ok = await deductCoinsTx(250);
    if (!ok) return showToast("⚠️ Insufficient Coins!");
    showToast("🏆 -250 Coins • 4-Player Ludo Tournament!");
    openBracketModal(1);
  });

  document.getElementById("btn-tourney-friends").addEventListener("click", () => {
    el.modalTourneyChoice.classList.add("hidden");
    openOnlineModal("tourney");
  });

  document.getElementById("btn-tourney-choice-cancel").addEventListener("click", () => {
    el.modalTourneyChoice.classList.add("hidden");
  });

  document.getElementById("btn-online-create").addEventListener("click", () => createOnlineRoom(onlineRoom.kind));
  document.getElementById("btn-online-join").addEventListener("click", () => joinOnlineRoom(onlineRoom.kind, el.inputRoomCode.value));
  document.getElementById("btn-copy-room").addEventListener("click", async () => {
    const link = getOnlineInviteLink(onlineRoom.kind, onlineRoom.code);
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link);
        copied = true;
      }
    } catch (_) {}
    if (!copied) {
      try {
        const ta = document.createElement("textarea");
        ta.value = link;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch (_) {}
    }
    showToast(copied ? "✅ Invite Link Copied!" : "📋 Copy failed — share code: " + onlineRoom.code);
  });
  document.getElementById("btn-share-room").addEventListener("click", () => {
    const link = getOnlineInviteLink(onlineRoom.kind, onlineRoom.code);
    const text = onlineRoom.kind === "tourney"
      ? `🏆 Join my 4P Ludo Tournament! Room: ${onlineRoom.code}`
      : `⚔️ Challenge me in Ludo 1v1 Duel! Room: ${onlineRoom.code}`;
    const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`;
    if (tg?.openTelegramLink) tg.openTelegramLink(shareUrl);
    else global.open(shareUrl, "_blank");
  });
  el.btnOnlineStartNow.addEventListener("click", async () => {
    if (!onlineRoom.active || !onlineRoom.isHost || !onlineRoom.ref) return;
    const snap = await onlineRoom.ref.once("value");
    const room = snap.val() || {};
    const seats = Object.assign({}, room.seats || {});
    const botNames = ["Bot Emerald", "Bot Amber", "Bot Sapphire"];
    let bi = 0;
    for (const c of ["red", "green", "yellow", "blue"]) {
      if (!seats[c]) {
        seats[c] = { uid: `bot_${c}`, name: botNames[bi++] || `Bot ${c}`, isBot: true, connected: true };
      }
    }
    await onlineRoom.ref.update({ seats, status: "playing" });
  });
  document.getElementById("btn-online-close").addEventListener("click", () => {
    leaveOnlineRoom();
    el.modalOnline.classList.add("hidden");
  });

  document.getElementById("btn-bracket-go").addEventListener("click", () => {
    const opp = tourney.round === 1 ? "Bot Emerald" : tourney.sf2Winner;
    startMatch({
      modeKey: "tournament",
      playerCount: 2,
      playerNames: [userState.name, opp],
      botFlags: [false, true],
      quickLudo: true,
    });
  });

  document.getElementById("btn-bracket-cancel").addEventListener("click", () => {
    el.modalBracket.classList.add("hidden");
    tourney.active = false;
  });

  document.getElementById("btn-victory-primary").addEventListener("click", () => {
    el.modalVictory.classList.add("hidden");
    if (onlineRoom.active) {
      const kind = onlineRoom.kind;
      leaveOnlineRoom();
      showScreen("lobby");
      openOnlineModal(kind);
      return;
    }
    showLevelTransitionAd("Starting next match...", () => {
      if (match.modeKey === "free") {
        startMatch({
          modeKey: match.modeKey,
          playerCount: 2,
          playerNames: match.players.map((p) => p.name),
          botFlags: match.players.map((p) => p.isBot),
        });
      } else {
        showScreen("lobby");
      }
    });
  });

  document.getElementById("btn-victory-modes").addEventListener("click", () => {
    leaveOnlineRoom();
    el.modalVictory.classList.add("hidden");
    showScreen("lobby");
  });

  el.btnModesTop.addEventListener("click", () => {
    leaveOnlineRoom();
    clearBotTimers();
    clearInterval(clockInterval);
    showScreen("lobby");
  });

  function syncAudioUi() {
    el.btnMusic.classList.toggle("muted", bgmMuted);
    el.btnSound.textContent = sfxMuted ? "🔇" : "🔊";
    el.btnSound.classList.toggle("muted", sfxMuted);
  }
  el.btnMusic.addEventListener("click", () => {
    bgmMuted = !bgmMuted;
    try { localStorage.setItem("tz_ludo_bgm_v2", bgmMuted ? "off" : "on"); } catch (_) {}
    ensureAudio();
    if (!bgmMuted && !bgmTimer) tickBgm();
    syncAudioUi();
  });
  el.btnSound.addEventListener("click", () => {
    sfxMuted = !sfxMuted;
    try { localStorage.setItem("ludo_sfx_muted", sfxMuted ? "1" : "0"); } catch (_) {}
    syncAudioUi();
  });

  global.TapZonePauseHooks = {
    isActive() { return Boolean(match && match.turnState !== "GAME_OVER" && !el.screenGame.classList.contains("hidden")); },
    onPause() { paused = true; clearBotTimers(); },
    onResume() { paused = false; scheduleBotIfNeeded(); },
    onRestart() {
      paused = false;
      if (onlineRoom.active) {
        leaveOnlineRoom();
        showScreen("lobby");
        return;
      }
      if (match) {
        startMatch({
          modeKey: match.modeKey,
          playerCount: match.players.length,
          playerNames: match.players.map((p) => p.name),
          botFlags: match.players.map((p) => p.isBot),
          quickLudo: match.quickLudo,
        });
      }
    },
    onUnlock() { paused = false; adBusy = false; scheduleBotIfNeeded(); },
  };

  function checkAutoJoinFromUrl() {
    try {
      const qs = new URLSearchParams(global.location.search);
      const roomParam = qs.get("room");
      const tournParam = qs.get("tourn");
      const startParam = tg?.initDataUnsafe?.start_param || qs.get("startapp") || qs.get("tgWebAppStartParam") || "";
      if (roomParam) {
        openOnlineModal("duel");
        joinOnlineRoom("duel", roomParam);
      } else if (tournParam) {
        openOnlineModal("tourney");
        joinOnlineRoom("tourney", tournParam);
      } else if (startParam.startsWith("room_")) {
        openOnlineModal("duel");
        joinOnlineRoom("duel", startParam.slice(5));
      } else if (startParam.startsWith("tourn_")) {
        openOnlineModal("tourney");
        joinOnlineRoom("tourney", startParam.slice(6));
      }
    } catch (_) {}
  }

  try { tg?.ready?.(); tg?.expand?.(); } catch (_) {}
  syncAudioUi();
  initEconomySync();
  showScreen("lobby");
  checkAutoJoinFromUrl();
})(typeof window !== "undefined" ? window : globalThis);
