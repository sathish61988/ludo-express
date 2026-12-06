(() => {
  "use strict";

  // ---------------------------------------------------------------------------
  // Telegram WebApp & Monetag Zone 12401858 Integration
  // ---------------------------------------------------------------------------
  const tg = window.Telegram?.WebApp;
  const BOT_APP_URL = "https://t.me/TapZoneArcadeBot/ludoexpress";
  const ARCADE_URL = "https://t.me/TapZoneArcadeBot/arcade";

  try {
    tg?.ready?.();
    tg?.expand?.();
    tg?.setHeaderColor?.("#3c1f0e");
    tg?.setBackgroundColor?.("#2c1408");
  } catch (_) {}

  // Disabled mid-gameplay inApp interval ads; Monetag Zone 12401858 runs only on transitions & rewarded rerolls.

  async function triggerRewardedAd() {
    if (typeof window.show_12401858 !== "function") {
      return true;
    }
    try {
      await Promise.resolve(window.show_12401858());
      return true;
    } catch (_) {
      try {
        await Promise.resolve(window.show_12401858("pop")).catch(() => {});
      } catch (_) {}
      return true;
    }
  }

  function openTelegramLink(url) {
    try {
      tg?.HapticFeedback?.impactOccurred?.("light");
    } catch (_) {}
    if (typeof tg?.openTelegramLink === "function" && url.startsWith("https://t.me/")) {
      try {
        tg.openTelegramLink(url);
        return;
      } catch (_) {}
    }
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function shareChallengeLink(roomCode) {
    const targetUrl = roomCode ? `${BOT_APP_URL}?startapp=${roomCode}` : BOT_APP_URL;
    const text = roomCode
      ? `Join my live Ludo Express match! Room Code: ${roomCode}`
      : "Roll, hop & crown! Play Ludo Express Multiplayer on TapZone Arcade!";
    const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(targetUrl)}&text=${encodeURIComponent(text)}`;
    openTelegramLink(shareUrl);
  }

  // ---------------------------------------------------------------------------
  // Web Audio API Unlock, Royal Arcade BGM Loop & Sound Effects
  // ---------------------------------------------------------------------------
  const STORAGE_MUSIC_KEY = "ludo_express_music";
  const STORAGE_SFX_KEY = "ludo_express_sfx";

  let audioCtx = null;
  let bgmGain = null;
  let bgmTimer = null;
  let bgmStep = 0;
  let nextNoteTime = 0;
  let audioUnlocked = false;

  let musicEnabled = localStorage.getItem(STORAGE_MUSIC_KEY) !== "false";
  let soundEnabled = localStorage.getItem(STORAGE_SFX_KEY) !== "false";

  function ensureAudioCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        audioCtx = new Ctx();
        bgmGain = audioCtx.createGain();
        bgmGain.gain.value = musicEnabled ? 1 : 0;
        bgmGain.connect(audioCtx.destination);
      }
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function getAudioCtx() {
    if (!soundEnabled) return null;
    return ensureAudioCtx();
  }

  // Pleasant Royal Arcade BGM: warm marimba/kalimba melody + soft bass progression
  // 16-step loop at ~108 BPM (eighth-note step = 0.277s)
  const BGM_STEP_SEC = 0.277;
  // Cmaj7 -> G6 -> Am7 -> Fmaj7 gentle progression (frequencies in Hz)
  const BGM_MELODY = [
    523.25, 659.25, 783.99, 659.25, // C5 E5 G5 E5
    587.33, 783.99, 987.77, 783.99, // D5 G5 B5 G5
    523.25, 659.25, 880.00, 659.25, // C5 E5 A5 E5
    440.00, 523.25, 698.46, 587.33, // A4 C5 F5 D5
  ];
  const BGM_BASS = [
    130.81, null, 196.00, null, // C3, G3
    196.00, null, 146.83, null, // G3, D3
    110.00, null, 164.81, null, // A2, E3
    174.61, null, 130.81, null, // F3, C3
  ];

  function scheduleBgmNote(stepIdx, time) {
    if (!audioCtx || !bgmGain || !musicEnabled) return;

    const melFreq = BGM_MELODY[stepIdx];
    if (melFreq) {
      const osc = audioCtx.createOscillator();
      const harm = audioCtx.createOscillator();
      const env = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(melFreq, time);
      harm.type = "triangle";
      harm.frequency.setValueAtTime(melFreq * 2, time);

      const harmGain = audioCtx.createGain();
      harmGain.gain.setValueAtTime(0.18, time);

      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(0.038, time + 0.014);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);

      osc.connect(env);
      harm.connect(harmGain);
      harmGain.connect(env);
      env.connect(bgmGain);

      osc.start(time);
      harm.start(time);
      osc.stop(time + 0.26);
      harm.stop(time + 0.26);
    }

    const bassFreq = BGM_BASS[stepIdx];
    if (bassFreq) {
      const bOsc = audioCtx.createOscillator();
      const bEnv = audioCtx.createGain();
      bOsc.type = "sine";
      bOsc.frequency.setValueAtTime(bassFreq, time);
      bEnv.gain.setValueAtTime(0.0001, time);
      bEnv.gain.linearRampToValueAtTime(0.045, time + 0.025);
      bEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.50);

      bOsc.connect(bEnv);
      bEnv.connect(bgmGain);
      bOsc.start(time);
      bOsc.stop(time + 0.52);
    }
  }

  function startBgmLoop() {
    const ctx = ensureAudioCtx();
    if (!ctx || !musicEnabled || bgmTimer) return;
    nextNoteTime = ctx.currentTime + 0.06;
    bgmTimer = setInterval(() => {
      if (!audioCtx || audioCtx.state !== "running" || !musicEnabled) return;
      while (nextNoteTime < audioCtx.currentTime + 0.24) {
        scheduleBgmNote(bgmStep, nextNoteTime);
        nextNoteTime += BGM_STEP_SEC;
        bgmStep = (bgmStep + 1) % BGM_MELODY.length;
      }
    }, 100);
  }

  function stopBgmLoop() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function unlockAudio() {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx.resume().then(() => {
        audioUnlocked = true;
        if (musicEnabled) startBgmLoop();
      }).catch(() => {});
    } else {
      audioUnlocked = true;
      if (musicEnabled) startBgmLoop();
    }
  }

  ["pointerdown", "touchstart", "click"].forEach((evtName) => {
    document.addEventListener(evtName, unlockAudio, { passive: true });
  });

  function playTone(freq, duration, type = "sine", gainVal = 0.12, delay = 0) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function playDiceRattle() {
    for (let i = 0; i < 5; i++) {
      playTone(220 + Math.random() * 240, 0.045, "triangle", 0.08, i * 0.065);
    }
  }

  function playPawnStep() {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(580, now + 0.07);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  function playCapture() {
    playTone(480, 0.09, "sawtooth", 0.12, 0);
    playTone(260, 0.14, "sawtooth", 0.14, 0.08);
    playTone(140, 0.18, "triangle", 0.15, 0.18);
  }

  function playHomeReached() {
    playTone(523.25, 0.1, "triangle", 0.12, 0);
    playTone(659.25, 0.1, "triangle", 0.12, 0.09);
    playTone(783.99, 0.16, "triangle", 0.14, 0.18);
  }

  function playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => playTone(n, 0.24, "triangle", 0.14, idx * 0.11));
  }

  function playPokeBoing() {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const boing = ctx.createOscillator();
    const bGain = ctx.createGain();
    boing.type = "sine";
    boing.frequency.setValueAtTime(320, now);
    boing.frequency.exponentialRampToValueAtTime(760, now + 0.11);
    boing.frequency.exponentialRampToValueAtTime(520, now + 0.18);
    bGain.gain.setValueAtTime(0.001, now);
    bGain.gain.linearRampToValueAtTime(0.15, now + 0.014);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    boing.connect(bGain);
    bGain.connect(ctx.destination);
    boing.start(now);
    boing.stop(now + 0.24);

    playTone(1046.5, 0.18, "triangle", 0.09, 0.08);
    playTone(1318.5, 0.2, "sine", 0.08, 0.13);
  }

  // ---------------------------------------------------------------------------
  // Ludo Board Geometry & Rules Constants
  // ---------------------------------------------------------------------------
  const ALL_COLORS = ["red", "green", "yellow", "blue"];
  const COLOR_NAMES = {
    red: "Red",
    green: "Green",
    yellow: "Yellow",
    blue: "Blue",
  };
  const COLOR_HEX = {
    red: "#e62e3d",
    green: "#16b364",
    yellow: "#f5a623",
    blue: "#2575fc",
  };

  // 52-cell clockwise outer track [row, col]
  const TRACK = [
    [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
    [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
    [0, 7],
    [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
    [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
    [7, 14],
    [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
    [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
    [14, 7],
    [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
    [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
    [7, 0],
    [6, 0],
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

  // Percentage [x%, y%] inside 15x15 board for base slots
  const BASE_SLOT_PCT = {
    red: [[13.33, 13.33], [26.67, 13.33], [13.33, 26.67], [26.67, 26.67]],
    green: [[73.33, 13.33], [86.67, 13.33], [73.33, 26.67], [86.67, 26.67]],
    yellow: [[73.33, 73.33], [86.67, 73.33], [73.33, 86.67], [86.67, 86.67]],
    blue: [[13.33, 73.33], [26.67, 73.33], [13.33, 86.67], [26.67, 86.67]],
  };

  const CENTER_HOME_PCT = {
    red: [42.2, 50],
    green: [50, 42.2],
    yellow: [57.8, 50],
    blue: [50, 57.8],
  };

  function seatColorsForCount(count) {
    if (count === 2) return ["red", "yellow"];
    if (count === 3) return ["red", "green", "yellow"];
    return ["red", "green", "yellow", "blue"];
  }

  function getGlobalTrackIndex(color, progress) {
    if (progress < 0 || progress > 50) return null;
    return (START_INDEX[color] + progress) % 52;
  }

  function getPawnBoardPct(color, pawnIndex, progress) {
    if (progress === -1) {
      return BASE_SLOT_PCT[color][pawnIndex];
    }
    if (progress === 56) {
      return CENTER_HOME_PCT[color];
    }
    let rc;
    if (progress <= 50) {
      rc = TRACK[getGlobalTrackIndex(color, progress)];
    } else {
      rc = HOME_STRETCH[color][progress - 51];
    }
    const x = ((rc[1] + 0.5) / 15) * 100;
    const y = ((rc[0] + 0.5) / 15) * 100;
    return [x, y];
  }

  // ---------------------------------------------------------------------------
  // DOM References
  // ---------------------------------------------------------------------------
  const el = {
    screenLobby: document.getElementById("screen-lobby"),
    screenWaiting: document.getElementById("screen-waiting"),
    screenGame: document.getElementById("screen-game"),
    modePill: document.getElementById("mode-pill"),
    btnMusic: document.getElementById("btn-music"),
    btnSound: document.getElementById("btn-sound"),
    btnRules: document.getElementById("btn-rules"),
    btnHome: document.getElementById("btn-home"),
    onlineSeatsGroup: document.getElementById("online-seats-group"),
    btnCreateRoom: document.getElementById("btn-create-room"),
    inputRoomCode: document.getElementById("input-room-code"),
    btnJoinRoom: document.getElementById("btn-join-room"),
    btnChallengeLobby: document.getElementById("btn-challenge-lobby"),
    btnMoreGamesLobby: document.getElementById("btn-more-games-lobby"),
    waitingRoleBadge: document.getElementById("waiting-role-badge"),
    waitingRoomCode: document.getElementById("waiting-room-code"),
    waitingStatus: document.getElementById("waiting-status"),
    waitingPlayers: document.getElementById("waiting-players"),
    btnCopyLink: document.getElementById("btn-copy-link"),
    btnShareRoom: document.getElementById("btn-share-room"),
    btnStartOnline: document.getElementById("btn-start-online"),
    btnLeaveRoom: document.getElementById("btn-leave-room"),
    playersHud: document.getElementById("players-hud"),
    boardFrame: document.getElementById("board-frame"),
    ludoBoard: document.getElementById("ludo-board"),
    turnDot: document.getElementById("turn-dot"),
    turnText: document.getElementById("turn-text"),
    btnRoll: document.getElementById("btn-roll"),
    diceUnit: document.getElementById("dice-unit"),
    diceTray: document.getElementById("dice-tray"),
    diceScene: document.getElementById("dice-scene"),
    dice3d: document.getElementById("dice-3d"),
    diceFace: document.getElementById("dice-face"),
    diceLabel: document.getElementById("dice-label"),
    btnRerollAd: document.getElementById("btn-reroll-ad"),
    btnPassTurn: document.getElementById("btn-pass-turn"),
    btnChallengeGame: document.getElementById("btn-challenge-game"),
    btnMoreGamesGame: document.getElementById("btn-more-games-game"),
    modalVictory: document.getElementById("modal-victory"),
    victoryRankings: document.getElementById("victory-rankings"),
    btnPlayAgain: document.getElementById("btn-play-again"),
    btnVictoryShare: document.getElementById("btn-victory-share"),
    btnVictoryMenu: document.getElementById("btn-victory-menu"),
    modalRules: document.getElementById("modal-rules"),
    btnCloseRules: document.getElementById("btn-close-rules"),
    pokePopover: document.getElementById("poke-popover"),
    pokePopoverTitle: document.getElementById("poke-popover-title"),
    pokePopoverClose: document.getElementById("poke-popover-close"),
    pokePhrasesGrid: document.getElementById("poke-phrases-grid"),
    pokeBubble: document.getElementById("poke-bubble"),
    pokeBubbleText: document.getElementById("poke-bubble-text"),
    pokeFxLayer: document.getElementById("poke-fx-layer"),
    toast: document.getElementById("toast"),
  };

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.add("hidden");
    }, 2400);
  }

  // ---------------------------------------------------------------------------
  // Board Static DOM Construction
  // ---------------------------------------------------------------------------
  let pawnsLayer = null;
  const pawnElements = {}; // `${color}-${idx}` -> HTMLElement

  function buildBoardDom() {
    el.ludoBoard.innerHTML = "";

    // Build lookup maps for track & home stretch cells
    const trackCellMap = new Map();
    TRACK.forEach(([r, c], idx) => trackCellMap.set(`${r},${c}`, idx));

    const homeStretchMap = new Map();
    for (const color of ALL_COLORS) {
      HOME_STRETCH[color].forEach(([r, c]) => homeStretchMap.set(`${r},${c}`, color));
    }

    // Add 4 Home Bases (6x6)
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

    // Add Center Home Triangle (3x3)
    const center = document.createElement("div");
    center.className = "home-center";
    const crown = document.createElement("div");
    crown.className = "home-center-crown";
    crown.textContent = "👑";
    center.appendChild(crown);
    el.ludoBoard.appendChild(center);

    // Add individual track & home-stretch cells
    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        const inTopLeft = r < 6 && c < 6;
        const inTopRight = r < 6 && c > 8;
        const inBotLeft = r > 8 && c < 6;
        const inBotRight = r > 8 && c > 8;
        const inCenter = r >= 6 && r <= 8 && c >= 6 && c <= 8;
        if (inTopLeft || inTopRight || inBotLeft || inBotRight || inCenter) continue;

        const cell = document.createElement("div");
        cell.className = "cell";
        cell.style.gridRow = String(r + 1);
        cell.style.gridColumn = String(c + 1);

        const key = `${r},${c}`;
        if (trackCellMap.has(key)) {
          const tIdx = trackCellMap.get(key);
          for (const color of ALL_COLORS) {
            if (START_INDEX[color] === tIdx) {
              cell.classList.add(`start-${color}`);
            }
          }
          if (STAR_ONLY_INDICES.has(tIdx)) {
            cell.classList.add("safe-star");
          }
        } else if (homeStretchMap.has(key)) {
          cell.classList.add(`track-${homeStretchMap.get(key)}`);
        }

        el.ludoBoard.appendChild(cell);
      }
    }

    // Pawns Overlay Layer
    pawnsLayer = document.createElement("div");
    pawnsLayer.className = "pawns-layer";
    el.ludoBoard.appendChild(pawnsLayer);

    for (const color of ALL_COLORS) {
      for (let i = 0; i < 4; i++) {
        const p = document.createElement("button");
        p.type = "button";
        p.className = `pawn ${color}`;
        p.setAttribute("aria-label", `${COLOR_NAMES[color]} pawn ${i + 1}`);
        p.innerHTML = `
          <span class="pawn-shadow" aria-hidden="true"></span>
          <span class="pawn-aura" aria-hidden="true"></span>
          <span class="pawn-body" aria-hidden="true">
            <span class="pawn-head"></span>
            <span class="pawn-stem"></span>
            <span class="pawn-collar"></span>
          </span>
        `;
        p.addEventListener("click", () => onPawnClick(color, i));
        pawnsLayer.appendChild(p);
        pawnElements[`${color}-${i}`] = p;
      }
    }
  }

  function triggerBoardShake() {
    if (!el.boardFrame) return;
    el.boardFrame.classList.remove("shake");
    void el.boardFrame.offsetWidth;
    el.boardFrame.classList.add("shake");
  }

  function spawnFxBurst(xPct, yPct, colorHex) {
    if (!pawnsLayer) return;
    const count = 12;
    for (let i = 0; i < count; i++) {
      const dot = document.createElement("span");
      dot.className = "fx-particle";
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
      const dist = 22 + Math.random() * 26;
      dot.style.left = `${xPct}%`;
      dot.style.top = `${yPct}%`;
      dot.style.background = i % 2 === 0 ? "#ffe680" : colorHex;
      dot.style.setProperty("--tx", `${Math.cos(angle) * dist}px`);
      dot.style.setProperty("--ty", `${Math.sin(angle) * dist}px`);
      pawnsLayer.appendChild(dot);
      setTimeout(() => dot.remove(), 580);
    }
  }

  // ---------------------------------------------------------------------------
  // 3D Cube Dice Rendering
  // ---------------------------------------------------------------------------
  const CUBE_FACE_ROT = {
    1: [0, 0],
    2: [0, -90],
    3: [-90, 0],
    4: [90, 0],
    5: [0, 90],
    6: [0, 180],
  };
  let diceSpinX = 0;
  let diceSpinY = 0;
  let diceSpinZ = 0;

  function renderDiceFace(val, animate = false) {
    if (!el.dice3d) return;
    if (!val || val < 1 || val > 6) {
      el.dice3d.style.transform = `rotateX(-14deg) rotateY(18deg) rotateX(${diceSpinX}deg) rotateY(${diceSpinY}deg)`;
      return;
    }
    const [tx, ty] = CUBE_FACE_ROT[val];
    if (animate) {
      diceSpinX += 720;
      diceSpinY += 720;
      diceSpinZ += 360;
    }
    el.dice3d.style.transform = `rotateX(-14deg) rotateY(18deg) rotateX(${diceSpinX + tx}deg) rotateY(${diceSpinY + ty}deg) rotateZ(${diceSpinZ}deg)`;
  }

  // ---------------------------------------------------------------------------
  // Game State & Match Engine
  // ---------------------------------------------------------------------------
  let game = null;
  let noMoveTimer = null;
  let botTimer = null;
  let rollPendingTimer = null;
  let botIdlePokeTimer = null;
  let botEventPokeTimer = null;
  let pokeBubbleTimer = null;
  let matchTimerInterval = null;
  let matchElapsedSec = 0;
  let matchTimerRunning = false;
  let isGamePaused = false;
  let hasMadeFirstMove = false;
  let turnShotClockSec = 15;
  let botWatchdogTimer = null;
  const tourneyState = {
    active: false,
    round: 1, // 1 = Semifinal, 2 = Final
    sf2Winner: "🤖 Bot Sapphire",
  };

  function updateShotClockUi() {
    const pill = document.getElementById("turn-shot-clock");
    if (!pill) return;
    if (!game || !game.quickLudo || game.phase === "GAME_OVER") {
      pill.classList.add("hidden");
      return;
    }
    pill.classList.remove("hidden");
    pill.textContent = hasMadeFirstMove ? `⏱ ${turnShotClockSec}s` : "⏱ READY";
    pill.classList.toggle("urgent", hasMadeFirstMove && turnShotClockSec <= 5);
  }
  const TIER_STORAGE_KEY = "ludoExpress_championshipTier_v1";
  let championshipTier = 1;
  try {
    championshipTier = Math.max(1, parseInt(localStorage.getItem(TIER_STORAGE_KEY) || "1", 10) || 1);
  } catch (_) {}

  function formatMatchClock(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function updateModePillDisplay() {
    if (!game || !el.modePill) return;
    const base =
      game.mode === "pass"
        ? `PASS & PLAY (${game.activeColors.length}P)`
        : game.mode === "bot"
          ? `VS SMART BOT (${game.activeColors.length}P)`
          : `ONLINE: ${online.roomCode}`;
    el.modePill.textContent = `${base} • LV ${championshipTier} • ⏱️ ${formatMatchClock(matchElapsedSec)}`;
  }

  function startMatchClock() {
    clearInterval(matchTimerInterval);
    matchElapsedSec = 0;
    matchTimerRunning = true;
    matchTimerInterval = setInterval(() => {
      if (!matchTimerRunning || !hasMadeFirstMove || isGamePaused || !game || game.phase === "GAME_OVER") return;
      if (el.screenGame.classList.contains("hidden")) return;
      if (!el.modalVictory.classList.contains("hidden")) return;
      if (el.modalRules && !el.modalRules.classList.contains("hidden")) return;
      matchElapsedSec += 1;
      updateModePillDisplay();
      if (game.quickLudo) {
        turnShotClockSec = Math.max(0, turnShotClockSec - 1);
        updateShotClockUi();
        if (turnShotClockSec <= 0 && !animLock && !isDiceRolling) {
          if (isMyLocalTurn()) {
            if (game.phase === "WAIT_ROLL") {
              dispatchAction("ROLL");
            } else if (game.phase === "WAIT_MOVE") {
              const cur = currentTurnColor();
              const movable = getMovablePawns(cur, game.dice);
              if (movable.length > 0) dispatchAction("MOVE", { pawnIdx: movable[0] });
            } else if (game.phase === "NO_MOVES_DECIDE") {
              dispatchAction("PASS");
            }
          }
          turnShotClockSec = 15;
          updateShotClockUi();
        }
      }
    }, 1000);
  }
  let animLock = false;
  let isDiceRolling = false;
  let rollRequestPending = false;
  let lastMatchConfig = null;
  let lastLocalPokeAt = 0;
  let lastBotPokeAt = 0;
  let activePokeState = null; // { color, fromIndex, toIndex }
  const pokedUntilByColor = {};

  const POKE_COOLDOWN_MS = 2000;
  const POKE_PHRASES = [
    { text: "Hey, quick!", emoji: "⏰" },
    { text: "Roll fast!", emoji: "🎲" },
    { text: "Too slow!", emoji: "🐢" },
    { text: "Watch out!", emoji: "👀" },
    { text: "Haha, missed!", emoji: "😂" },
    { text: "Boom! Incoming!", emoji: "💥" },
    { text: "Oops! Unlucky!", emoji: "😜" },
    { text: "Nice move!", emoji: "👏" },
  ];

  function createInitialGameState({ mode, activeColors, playersMeta, quickLudo = false }) {
    const pawns = {};
    for (const c of ALL_COLORS) {
      pawns[c] = quickLudo ? [0, 0, 56, 56] : [-1, -1, -1, -1];
    }
    return {
      mode, // "pass" | "bot" | "online"
      quickLudo,
      activeColors,
      playersMeta, // { [color]: { name, isBot } }
      pawns,
      turnIndex: 0,
      phase: "WAIT_ROLL", // "WAIT_ROLL" | "WAIT_MOVE" | "NO_MOVES_DECIDE" | "GAME_OVER"
      dice: null,
      consecutiveSixes: 0,
      rerollUsedThisTurn: false,
      rankings: [],
    };
  }

  function currentTurnColor() {
    return game.activeColors[game.turnIndex];
  }

  function isMyLocalTurn() {
    if (!game || game.phase === "GAME_OVER") return false;
    const color = currentTurnColor();
    const meta = game.playersMeta[color];
    if (meta?.isBot) return false;
    if (game.mode === "online") {
      return color === online.myColor;
    }
    return true;
  }

  function canLocalPlayerRollDice() {
    if (!game || isGamePaused || game.phase !== "WAIT_ROLL" || animLock || isDiceRolling || rollRequestPending) return false;
    if (!el.modalVictory.classList.contains("hidden") || !el.modalRules.classList.contains("hidden")) return false;
    return isMyLocalTurn();
  }

  function canPawnMove(color, pawnIdx, diceVal) {
    const pos = game.pawns[color][pawnIdx];
    if (pos === -1) return diceVal === 6;
    if (pos >= 0 && pos < 56) return pos + diceVal <= 56;
    return false;
  }

  function getMovablePawns(color, diceVal) {
    const list = [];
    for (let i = 0; i < 4; i++) {
      if (canPawnMove(color, i, diceVal)) list.push(i);
    }
    return list;
  }

  function showScreen(name) {
    closePokePopover();
    el.screenLobby.classList.toggle("hidden", name !== "lobby");
    el.screenWaiting.classList.toggle("hidden", name !== "waiting");
    el.screenGame.classList.toggle("hidden", name !== "game");
    el.btnHome.classList.toggle("hidden", name === "lobby");
    document.getElementById("btnPauseGame")?.classList.toggle("hidden", name !== "game");
    document.body.classList.toggle("in-game", name === "game");
  }

  function startMatch(config) {
    clearTimers();
    closePokePopover();
    hidePokeBubble();
    animLock = false;
    isDiceRolling = false;
    rollRequestPending = false;
    lastLocalPokeAt = 0;
    lastBotPokeAt = 0;
    for (const c of ALL_COLORS) delete pokedUntilByColor[c];
    el.diceTray?.classList.remove("is-rolling", "dice-landed", "is-pressing");
    lastMatchConfig = config;
    game = createInitialGameState(config);

    if (config.quickLudo) {
      el.modePill.textContent = tourneyState.round === 1 ? "TOURNEY SF (2-PAWN)" : "TOURNEY FINAL (2-PAWN)";
    } else if (config.mode === "pass") el.modePill.textContent = `PASS & PLAY (${config.activeColors.length}P)`;
    else if (config.mode === "bot") el.modePill.textContent = `VS SMART BOT (${config.activeColors.length}P)`;
    else el.modePill.textContent = `ONLINE ROOM: ${online.roomCode}`;

    isGamePaused = false;
    hasMadeFirstMove = false;
    turnShotClockSec = 15;
    updateShotClockUi();
    document.getElementById("pauseModal")?.classList.add("hidden");
    el.modalVictory.classList.add("hidden");
    showScreen("game");
    startMatchClock();
    updateModePillDisplay();
    renderAll();
    scheduleBotIfNeeded();
    scheduleHumanIdlePoke();
  }

  function clearTimers() {
    clearTimeout(noMoveTimer);
    clearTimeout(botTimer);
    clearTimeout(botWatchdogTimer);
    clearTimeout(rollPendingTimer);
    clearTimeout(botIdlePokeTimer);
    clearTimeout(botEventPokeTimer);
    clearInterval(matchTimerInterval);
    matchTimerRunning = false;
    noMoveTimer = null;
    botTimer = null;
    botWatchdogTimer = null;
    rollPendingTimer = null;
    botIdlePokeTimer = null;
    botEventPokeTimer = null;
    matchTimerInterval = null;
  }

  // ---------------------------------------------------------------------------
  // Rendering HUD, Pawns, and Controls
  // ---------------------------------------------------------------------------
  function isColorPokeable(color) {
    if (!game || !game.activeColors.includes(color)) return false;
    if (game.mode === "online") return color !== online.myColor;
    if (game.mode === "bot") return Boolean(game.playersMeta[color]?.isBot);
    return game.activeColors.length >= 2;
  }

  function renderHud() {
    el.playersHud.innerHTML = "";
    const cur = currentTurnColor();
    const now = Date.now();
    for (const color of ALL_COLORS) {
      const active = game.activeColors.includes(color);
      const chip = document.createElement("div");
      chip.className = "hud-chip";
      if (!active) chip.classList.add("inactive");
      else if (color === cur && game.phase !== "GAME_OVER") chip.classList.add("active");

      const meta = game.playersMeta[color];
      const homeCount = game.pawns[color].filter((p) => p === 56).length;
      const rankIdx = game.rankings.indexOf(color);
      const badge = rankIdx >= 0
        ? `#${rankIdx + 1} 🏆`
        : game.quickLudo
        ? `${Math.max(0, homeCount - 2)}/2 🏠`
        : `${homeCount}/4 🏠`;

      const pokeable = active && isColorPokeable(color);
      if (active) {
        chip.dataset.color = color;
        chip.dataset.playerIndex = String(game.activeColors.indexOf(color));
      }
      if (pokeable) {
        chip.classList.add("pokeable");
        chip.setAttribute("role", "button");
        chip.tabIndex = 0;
        chip.setAttribute("aria-label", `Poke ${meta.name}`);
      }
      if (active && now < (pokedUntilByColor[color] || 0)) {
        chip.classList.add("poked");
      }

      const avatarIcon = active ? (meta.isBot ? "🤖" : "👑") : "";
      chip.innerHTML = `
        ${pokeable ? '<span class="hud-poke-badge" aria-hidden="true">💬</span>' : ""}
        <span class="hud-avatar" style="background:${COLOR_HEX[color]}">${avatarIcon}</span>
        <span class="hud-name">${active ? meta.name : "Empty"}</span>
        <span class="hud-score">${active ? badge : "—"}</span>
      `;
      el.playersHud.appendChild(chip);
    }
  }

  function renderPawns() {
    const cur = currentTurnColor();
    const movableSet =
      game.phase === "WAIT_MOVE" && isMyLocalTurn() && !animLock
        ? new Set(getMovablePawns(cur, game.dice))
        : new Set();

    // Group pawns by exact board coordinate key so stacked pawns offset neatly
    const cellGroups = new Map();
    for (const color of ALL_COLORS) {
      const isActive = game.activeColors.includes(color);
      for (let i = 0; i < 4; i++) {
        const pEl = pawnElements[`${color}-${i}`];
        if (!isActive) {
          pEl.classList.add("hidden");
          continue;
        }
        pEl.classList.remove("hidden");
        const pos = game.pawns[color][i];
        const [x, y] = getPawnBoardPct(color, i, pos);
        const key = pos === -1 ? `base-${color}-${i}` : `${x.toFixed(1)},${y.toFixed(1)}`;
        if (!cellGroups.has(key)) cellGroups.set(key, []);
        cellGroups.get(key).push({ color, i, x, y, pEl });
      }
    }

    const offsets = [
      [0, 0],
      [-1.3, -1.1],
      [1.3, -1.1],
      [-1.3, 1.1],
      [1.3, 1.1],
    ];

    for (const group of cellGroups.values()) {
      const multi = group.length > 1;
      group.forEach((item, idx) => {
        const [ox, oy] = multi ? offsets[(idx % 4) + 1] : offsets[0];
        item.pEl.style.left = `${item.x + ox}%`;
        item.pEl.style.top = `${item.y + oy}%`;
        item.pEl.style.width = multi ? "4.9%" : "6.2%";
        item.pEl.style.height = multi ? "4.9%" : "6.2%";

        const isMovable = item.color === cur && movableSet.has(item.i);
        item.pEl.classList.toggle("movable", isMovable);
      });
    }
  }

  function renderControls() {
    const cur = currentTurnColor();
    const meta = game.playersMeta[cur];
    const myTurn = isMyLocalTurn();
    const canRoll = canLocalPlayerRollDice();

    el.turnDot.style.background = COLOR_HEX[cur];

    if (el.diceTray) {
      el.diceTray.style.display = "";
      el.diceTray.style.opacity = "1";
      el.diceTray.style.visibility = "visible";
      el.diceTray.classList.toggle("can-roll", canRoll);
      el.diceTray.classList.toggle("is-rolling", isDiceRolling);
      el.diceTray.classList.toggle("is-disabled", !canRoll);
      el.diceTray.setAttribute("aria-disabled", String(!canRoll));
      el.diceTray.tabIndex = canRoll ? 0 : -1;
    }
    if (el.diceUnit) {
      el.diceUnit.style.display = "";
      el.diceUnit.style.opacity = "1";
      el.diceUnit.style.visibility = "visible";
      el.diceUnit.classList.toggle("can-roll", canRoll);
      el.diceUnit.classList.toggle("is-disabled", !canRoll);
    }

    if (game.phase === "GAME_OVER") {
      el.turnText.textContent = "Match Complete!";
      el.btnRoll.disabled = true;
      el.diceLabel.textContent = "DONE";
      el.btnRerollAd.disabled = true;
      el.btnPassTurn.classList.add("hidden");
      return;
    }

    if (game.phase === "WAIT_ROLL") {
      el.turnText.textContent = isDiceRolling
        ? `${meta?.isBot ? "🤖 " : ""}${meta.name} is rolling...`
        : myTurn
          ? "Your Turn — Roll Dice!"
          : `Waiting for ${meta.name}...`;
      el.btnRoll.disabled = !canRoll;
      el.diceLabel.textContent = isDiceRolling
        ? "ROLLING..."
        : canRoll
          ? "TAP DICE"
          : meta?.isBot
            ? "BOT TURN"
            : "WAIT...";
      el.btnRerollAd.disabled = true;
      el.btnPassTurn.classList.add("hidden");
    } else if (game.phase === "WAIT_MOVE") {
      el.turnText.textContent = isDiceRolling
        ? `${meta.name} is re-rolling...`
        : myTurn
          ? `${meta.name} rolled ${game.dice} — Tap a glowing pawn!`
          : `🤖 ${meta.name} rolled ${game.dice} — moving pawn!`;
      el.btnRoll.disabled = true;
      el.diceLabel.textContent = isDiceRolling ? "ROLLING..." : `ROLLED ${game.dice}`;
      el.btnRerollAd.disabled = !(myTurn && !game.rerollUsedThisTurn && !animLock);
      el.btnPassTurn.classList.add("hidden");
    } else if (game.phase === "NO_MOVES_DECIDE") {
      el.turnText.textContent = meta?.isBot
        ? `🤖 ${meta.name} rolled ${game.dice} — No moves`
        : `${meta.name} rolled ${game.dice} — No moves!`;
      el.btnRoll.disabled = true;
      el.diceLabel.textContent = isDiceRolling ? "ROLLING..." : "NO MOVES";
      el.btnRerollAd.disabled = !(myTurn && !game.rerollUsedThisTurn && !animLock);
      el.btnPassTurn.classList.toggle("hidden", !myTurn);
    }

    if (!isDiceRolling) {
      renderDiceFace(game.dice);
    }
  }

  function renderAll() {
    if (!game) return;
    renderHud();
    renderPawns();
    renderControls();
  }

  // ---------------------------------------------------------------------------
  // Turn & Move Execution (Local + Authoritative Online)
  // ---------------------------------------------------------------------------
  function dispatchAction(action, payload = {}) {
    if (!game || animLock || isDiceRolling) return;
    if (action === "ROLL" && !canLocalPlayerRollDice()) return;
    if (game.mode === "online") {
      if (online.isHost) {
        hostProcessAction(online.myColor, action, payload);
      } else {
        if (action === "ROLL") {
          rollRequestPending = true;
          clearTimeout(rollPendingTimer);
          rollPendingTimer = setTimeout(() => {
            rollRequestPending = false;
            renderControls();
          }, 4000);
          renderControls();
        }
        online.sendToHost({ type: "ACTION", action, payload });
      }
    } else {
      executeAction(currentTurnColor(), action, payload);
    }
  }

  function executeAction(actorColor, action, payload = {}) {
    if (!game || game.phase === "GAME_OVER" || animLock || isDiceRolling) return;
    if (actorColor !== currentTurnColor()) return;

    if (action === "ROLL" || action === "REROLL") {
      if (action === "ROLL" && game.phase !== "WAIT_ROLL") return;
      if (action === "REROLL" && (game.rerollUsedThisTurn || (game.phase !== "WAIT_MOVE" && game.phase !== "NO_MOVES_DECIDE"))) return;
      clearTimeout(noMoveTimer);
      clearTimeout(rollPendingTimer);
      rollRequestPending = false;
      const rollVal = typeof payload.dice === "number" ? payload.dice : Math.floor(Math.random() * 6) + 1;
      performDiceRollAnimation(rollVal, action === "REROLL");
      return;
    }

    if (action === "PASS") {
      if (game.phase !== "NO_MOVES_DECIDE") return;
      clearTimeout(noMoveTimer);
      advanceTurn();
      return;
    }

    if (action === "MOVE") {
      if (game.phase !== "WAIT_MOVE") return;
      const pawnIdx = payload.pawnIdx;
      if (!canPawnMove(actorColor, pawnIdx, game.dice)) return;
      performPawnMove(actorColor, pawnIdx);
    }
  }

  function performDiceRollAnimation(rollVal, isReroll) {
    clearTimeout(botIdlePokeTimer);
    rollRequestPending = false;
    animLock = true;
    isDiceRolling = true;
    if (el.diceTray) {
      el.diceTray.classList.remove("dice-landed", "is-pressing");
      el.diceTray.classList.add("is-rolling");
    }
    if (isReroll) {
      game.rerollUsedThisTurn = true;
    }
    renderControls();
    renderDiceFace(rollVal, true);
    playDiceRattle();
    try {
      tg?.HapticFeedback?.impactOccurred?.("medium");
    } catch (_) {}

    setTimeout(() => {
      isDiceRolling = false;
      animLock = false;
      if (el.diceTray) {
        el.diceTray.classList.remove("is-rolling");
        el.diceTray.classList.add("dice-landed");
        setTimeout(() => el.diceTray?.classList.remove("dice-landed"), 260);
      }
      game.dice = rollVal;

      if (rollVal === 6) {
        game.consecutiveSixes += 1;
        if (game.consecutiveSixes >= 3) {
          showToast(`Three 6s in a row! ${COLOR_NAMES[currentTurnColor()]} forfeits turn.`);
          renderAll();
          if (game.mode === "bot" && !game.playersMeta[currentTurnColor()]?.isBot) {
            scheduleBotReactionPoke(currentTurnColor(), [POKE_PHRASES[4], POKE_PHRASES[6]], 240);
          }
          setTimeout(() => advanceTurn(), 1000);
          return;
        }
      } else {
        game.consecutiveSixes = 0;
      }

      const movable = getMovablePawns(currentTurnColor(), rollVal);
      if (movable.length === 0) {
        if (isMyLocalTurn() && !game.rerollUsedThisTurn) {
          game.phase = "NO_MOVES_DECIDE";
          renderAll();
          if (game.mode === "bot" && !game.playersMeta[currentTurnColor()]?.isBot) {
            scheduleBotReactionPoke(currentTurnColor(), [POKE_PHRASES[4], POKE_PHRASES[6]], 280);
          }
          noMoveTimer = setTimeout(() => {
            if (game && game.phase === "NO_MOVES_DECIDE") {
              dispatchAction("PASS");
            }
          }, 2600);
        } else {
          game.phase = "NO_MOVES_DECIDE";
          renderAll();
          noMoveTimer = setTimeout(() => advanceTurn(), 650);
        }
        return;
      }

      game.phase = "WAIT_MOVE";
      renderAll();

      // Auto-move if human has only 1 valid choice? Keep manual tap for tactile feel unless Bot!
      scheduleBotIfNeeded();
    }, 490);
  }

  async function performPawnMove(color, pawnIdx) {
    animLock = true;
    renderControls();
    const pEl = pawnElements[`${color}-${pawnIdx}`];
    const isBotMover = Boolean(game.playersMeta[color]?.isBot);
    let bonusTurn = false;

    try {
      const startPos = game.pawns[color][pawnIdx];
      const diceVal = game.dice;
      if (pEl && isBotMover) pEl.classList.add("bot-moving");

      if (startPos === -1) {
        game.pawns[color][pawnIdx] = 0;
        if (pEl) pEl.classList.add("hopping");
        playPawnStep();
        renderPawns();
        await sleep(190);
        if (pEl) {
          pEl.classList.remove("hopping");
          pEl.classList.add("landing");
          setTimeout(() => pEl.classList.remove("landing"), 230);
        }
      } else {
        for (let s = 1; s <= diceVal; s++) {
          game.pawns[color][pawnIdx] = startPos + s;
          if (pEl) pEl.classList.add("hopping");
          playPawnStep();
          renderPawns();
          await sleep(155);
          if (pEl) {
            pEl.classList.remove("hopping");
            if (s === diceVal) {
              pEl.classList.add("landing");
              setTimeout(() => pEl.classList.remove("landing"), 230);
            }
          }
          await sleep(30);
        }
      }

      const endPos = game.pawns[color][pawnIdx];
      const [fxX, fxY] = getPawnBoardPct(color, pawnIdx, endPos);
      bonusTurn = diceVal === 6;

      // Check capture on outer track (0..50)
      if (endPos >= 0 && endPos <= 50) {
        const gIdx = getGlobalTrackIndex(color, endPos);
        if (!SAFE_TRACK_INDICES.has(gIdx)) {
          for (const oppColor of game.activeColors) {
            if (oppColor === color) continue;
            for (let oi = 0; oi < 4; oi++) {
              const oppPos = game.pawns[oppColor][oi];
              if (oppPos >= 0 && oppPos <= 50 && getGlobalTrackIndex(oppColor, oppPos) === gIdx) {
                game.pawns[oppColor][oi] = -1;
                bonusTurn = true;
                playCapture();
                spawnFxBurst(fxX, fxY, COLOR_HEX[oppColor]);
                triggerBoardShake();
                showToast(`${COLOR_NAMES[color]} captured ${COLOR_NAMES[oppColor]}!`);
                try {
                  tg?.HapticFeedback?.notificationOccurred?.("success");
                } catch (_) {}
                if (game.mode === "bot") {
                  if (game.playersMeta[color]?.isBot) {
                    scheduleBotSpecificPoke(color, oppColor, [POKE_PHRASES[5], POKE_PHRASES[4], POKE_PHRASES[6]], 280);
                  } else {
                    scheduleBotReactionPoke(color, [POKE_PHRASES[7], POKE_PHRASES[3]], 320);
                  }
                }
              }
            }
          }
        }
      }

      // Check reaching Home Center (56)
      if (endPos === 56) {
        bonusTurn = true;
        playHomeReached();
        spawnFxBurst(fxX, fxY, COLOR_HEX[color]);
        triggerBoardShake();
        showToast(`${COLOR_NAMES[color]} pawn reached Home! 👑`);
        if (game.mode === "bot") {
          if (game.playersMeta[color]?.isBot) {
            const humanColor = game.activeColors.find((c) => !game.playersMeta[c]?.isBot);
            if (humanColor) scheduleBotSpecificPoke(color, humanColor, [POKE_PHRASES[3], POKE_PHRASES[5]], 320);
          } else {
            scheduleBotReactionPoke(color, [POKE_PHRASES[7]], 340);
          }
        }
        if (game.pawns[color].every((p) => p === 56) && !game.rankings.includes(color)) {
          game.rankings.push(color);
          if (game.rankings.length >= game.activeColors.length - 1) {
            for (const c of game.activeColors) {
              if (!game.rankings.includes(c)) game.rankings.push(c);
            }
            game.phase = "GAME_OVER";
            animLock = false;
            renderAll();
            playVictory();
            showVictoryModal();
            return;
          }
        }
      }
    } finally {
      if (pEl) pEl.classList.remove("bot-moving");
      animLock = false;
    }

    if (bonusTurn && !game.rankings.includes(color)) {
      game.phase = "WAIT_ROLL";
      game.dice = null;
      game.rerollUsedThisTurn = false;
      renderAll();
      scheduleBotIfNeeded();
      scheduleHumanIdlePoke();
    } else {
      advanceTurn();
    }
  }

  function advanceTurn() {
    if (!game || game.phase === "GAME_OVER") return;
    clearTimeout(botIdlePokeTimer);
    isDiceRolling = false;
    rollRequestPending = false;
    let next = (game.turnIndex + 1) % game.activeColors.length;
    let guard = 0;
    while (game.rankings.includes(game.activeColors[next]) && guard < 4) {
      next = (next + 1) % game.activeColors.length;
      guard++;
    }
    game.turnIndex = next;
    game.phase = "WAIT_ROLL";
    game.dice = null;
    game.consecutiveSixes = 0;
    game.rerollUsedThisTurn = false;
    animLock = false;
    isDiceRolling = false;
    rollRequestPending = false;
    turnShotClockSec = 15;
    updateShotClockUi();
    renderAll();
    scheduleBotIfNeeded();
    scheduleHumanIdlePoke();
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  // ---------------------------------------------------------------------------
  // Smart Bot AI
  // ---------------------------------------------------------------------------
  function executeBotStep(color) {
    if (!game || game.phase === "GAME_OVER" || isGamePaused) return;
    if (currentTurnColor() !== color || !game.playersMeta[color]?.isBot) return;
    if (animLock || isDiceRolling || rollRequestPending) {
      scheduleBotIfNeeded(250);
      return;
    }
    if (game.phase === "WAIT_ROLL") {
      dispatchAction("ROLL");
    } else if (game.phase === "WAIT_MOVE") {
      const bestIdx = chooseBestBotPawn(color, game.dice);
      if (bestIdx !== null) {
        dispatchAction("MOVE", { pawnIdx: bestIdx });
      } else {
        dispatchAction("PASS");
      }
    } else if (game.phase === "NO_MOVES_DECIDE") {
      dispatchAction("PASS");
    }
  }

  function scheduleBotIfNeeded(delayOverride) {
    clearTimeout(botTimer);
    clearTimeout(botWatchdogTimer);
    if (!game || game.phase === "GAME_OVER" || isGamePaused) return;
    if (game.mode === "online" && !online.isHost) return;

    const color = currentTurnColor();
    if (!game.playersMeta[color]?.isBot) return;

    const delay = typeof delayOverride === "number"
      ? delayOverride
      : game.phase === "WAIT_ROLL"
      ? 650
      : 550;

    botTimer = setTimeout(() => {
      executeBotStep(color);
    }, delay);

    // 2.5-second watchdog failsafe: auto-recovers if any animation/roll lock ever stalls
    botWatchdogTimer = setTimeout(() => {
      if (!game || game.phase === "GAME_OVER" || isGamePaused) return;
      if (currentTurnColor() !== color || !game.playersMeta[color]?.isBot) return;
      animLock = false;
      isDiceRolling = false;
      rollRequestPending = false;
      executeBotStep(color);
    }, 2500);
  }

  function isDangerTile(myColor, globalIdx) {
    if (SAFE_TRACK_INDICES.has(globalIdx)) return false;
    for (const opp of game.activeColors) {
      if (opp === myColor) continue;
      for (let i = 0; i < 4; i++) {
        const pos = game.pawns[opp][i];
        if (pos >= 0 && pos <= 50) {
          const oppG = getGlobalTrackIndex(opp, pos);
          const dist = (globalIdx - oppG + 52) % 52;
          if (dist >= 1 && dist <= 6) return true;
        }
      }
    }
    return false;
  }

  function chooseBestBotPawn(color, diceVal) {
    const movable = getMovablePawns(color, diceVal);
    if (movable.length === 0) return null;
    if (movable.length === 1) return movable[0];

    let bestIdx = movable[0];
    let bestScore = -Infinity;

    for (const idx of movable) {
      const curPos = game.pawns[color][idx];
      const nextPos = curPos === -1 ? 0 : curPos + diceVal;
      let score = 0;

      if (nextPos === 56) score += 120;
      if (curPos === -1) score += 75;

      if (nextPos >= 0 && nextPos <= 50) {
        const nextG = getGlobalTrackIndex(color, nextPos);
        if (SAFE_TRACK_INDICES.has(nextG)) {
          score += 45;
        } else {
          // Check capture
          for (const opp of game.activeColors) {
            if (opp === color) continue;
            for (let oi = 0; oi < 4; oi++) {
              const oppPos = game.pawns[opp][oi];
              if (oppPos >= 0 && oppPos <= 50 && getGlobalTrackIndex(opp, oppPos) === nextG) {
                score += 95;
              }
            }
          }
          if (isDangerTile(color, nextG)) score -= 28;
        }
      } else if (nextPos > 50 && nextPos < 56) {
        score += 35; // Safe inside home stretch
      }

      if (curPos >= 0 && curPos <= 50) {
        const curG = getGlobalTrackIndex(color, curPos);
        if (isDangerTile(color, curG)) score += 32;
      }

      score += nextPos * 0.25 + Math.random() * 2;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    }
    return bestIdx;
  }

  // ---------------------------------------------------------------------------
  // 4-Player Fun Poke & Banter System
  // ---------------------------------------------------------------------------
  function buildPokePopover() {
    if (!el.pokePhrasesGrid) return;
    el.pokePhrasesGrid.innerHTML = "";
    POKE_PHRASES.forEach((item, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "poke-phrase-btn";
      btn.dataset.phraseIdx = String(idx);
      btn.textContent = `${item.text} ${item.emoji}`;
      el.pokePhrasesGrid.appendChild(btn);
    });
  }

  function closePokePopover() {
    activePokeState = null;
    if (el.pokePopover) el.pokePopover.classList.add("hidden");
  }

  function hidePokeBubble() {
    clearTimeout(pokeBubbleTimer);
    pokeBubbleTimer = null;
    if (el.pokeBubble) el.pokeBubble.classList.add("hidden");
  }

  function resolvePokeSenderIndex(targetColor) {
    if (!game) return 0;
    if (game.mode === "online") {
      return Math.max(0, game.activeColors.indexOf(online.myColor));
    }
    if (game.mode === "bot") {
      const humanIdx = game.activeColors.findIndex((c) => !game.playersMeta[c]?.isBot);
      return humanIdx >= 0 ? humanIdx : 0;
    }
    const targetIdx = game.activeColors.indexOf(targetColor);
    if (targetIdx !== game.turnIndex) return game.turnIndex;
    const altIdx = game.activeColors.findIndex((_, idx) => idx !== targetIdx);
    return altIdx >= 0 ? altIdx : 0;
  }

  function openPokePopover(chipEl, color) {
    if (!game || !el.pokePopover || !chipEl) return;
    if (activePokeState && activePokeState.color === color && !el.pokePopover.classList.contains("hidden")) {
      closePokePopover();
      return;
    }
    const toIndex = game.activeColors.indexOf(color);
    if (toIndex < 0) return;
    const fromIndex = resolvePokeSenderIndex(color);
    const meta = game.playersMeta[color];
    activePokeState = { color, fromIndex, toIndex };

    if (el.pokePopoverTitle) {
      el.pokePopoverTitle.textContent = `Poke ${meta?.name || COLOR_NAMES[color]}`;
    }

    el.pokePopover.classList.remove("hidden");
    const chipRect = chipEl.getBoundingClientRect();
    const popW = el.pokePopover.offsetWidth;
    const popH = el.pokePopover.offsetHeight;
    const desiredLeft = chipRect.left + chipRect.width / 2 - popW / 2;
    const clampedLeft = Math.max(8, Math.min(window.innerWidth - popW - 8, desiredLeft));
    const clampedTop = Math.min(window.innerHeight - popH - 12, chipRect.bottom + 8);
    el.pokePopover.style.left = `${clampedLeft}px`;
    el.pokePopover.style.top = `${clampedTop}px`;
    hidePokeBubble();

    const arrowEl = el.pokePopover.querySelector(".poke-popover-arrow");
    if (arrowEl) {
      const arrowX = Math.max(18, Math.min(popW - 18, chipRect.left + chipRect.width / 2 - clampedLeft));
      arrowEl.style.left = `${arrowX}px`;
    }
  }

  function spawnPokeParticles(chipEl, emoji) {
    if (!el.pokeFxLayer || !chipEl) return;
    const rect = chipEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const glyphs = [emoji || "💬", "✨", emoji || "💬"];
    const count = 9;
    for (let i = 0; i < count; i++) {
      const span = document.createElement("span");
      span.className = "poke-emoji-particle";
      span.textContent = glyphs[i % glyphs.length];
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const dist = 36 + Math.random() * 42;
      const px = Math.cos(angle) * dist;
      const py = Math.sin(angle) * dist - 14;
      span.style.left = `${cx}px`;
      span.style.top = `${cy}px`;
      span.style.setProperty("--px", `${px.toFixed(1)}px`);
      span.style.setProperty("--py", `${py.toFixed(1)}px`);
      span.style.setProperty("--prot", `${Math.round((Math.random() - 0.5) * 65)}deg`);
      el.pokeFxLayer.appendChild(span);
      setTimeout(() => span.remove(), 1100);
    }
  }

  function showPokeBubble(chipEl, senderName, targetName, text, emoji) {
    if (!el.pokeBubble || !el.pokeBubbleText) return;
    const cleanText = String(text || "").trim();
    const cleanEmoji = String(emoji || "").trim();
    const phrase = cleanEmoji && !cleanText.includes(cleanEmoji)
      ? `${cleanText} ${cleanEmoji}`.trim()
      : cleanText || cleanEmoji;
    el.pokeBubbleText.textContent = `${senderName} → ${targetName}: ${phrase}`;
    el.pokeBubble.classList.remove("hidden");

    const anchorRect = chipEl
      ? chipEl.getBoundingClientRect()
      : el.playersHud.getBoundingClientRect();
    const bW = el.pokeBubble.offsetWidth;
    const bH = el.pokeBubble.offsetHeight;
    const desiredLeft = anchorRect.left + anchorRect.width / 2 - bW / 2;
    const clampedLeft = Math.max(8, Math.min(window.innerWidth - bW - 8, desiredLeft));
    const topPos = Math.min(window.innerHeight - bH - 14, anchorRect.bottom + 9);
    el.pokeBubble.style.left = `${clampedLeft}px`;
    el.pokeBubble.style.top = `${topPos}px`;

    const arrowEl = el.pokeBubble.querySelector(".poke-bubble-arrow");
    if (arrowEl) {
      const arrowX = Math.max(18, Math.min(bW - 18, anchorRect.left + anchorRect.width / 2 - clampedLeft));
      arrowEl.style.left = `${arrowX}px`;
    }

    clearTimeout(pokeBubbleTimer);
    pokeBubbleTimer = setTimeout(() => {
      el.pokeBubble.classList.add("hidden");
    }, 2600);
  }

  function triggerPokeEffect(fromIndex, toIndex, text, emoji) {
    if (!game) return;
    const fromColor = game.activeColors[fromIndex] || ALL_COLORS[fromIndex];
    const toColor = game.activeColors[toIndex] || ALL_COLORS[toIndex];
    if (!fromColor || !toColor) return;

    const senderName = game.playersMeta[fromColor]?.name || COLOR_NAMES[fromColor];
    const targetName = game.playersMeta[toColor]?.name || COLOR_NAMES[toColor];
    const targetChip = el.playersHud?.querySelector(`.hud-chip[data-color="${toColor}"]`);

    if (targetChip) {
      pokedUntilByColor[toColor] = Date.now() + 650;
      targetChip.classList.remove("poked");
      void targetChip.offsetWidth;
      targetChip.classList.add("poked");
      setTimeout(() => targetChip.classList.remove("poked"), 650);
    }

    playPokeBoing();
    try {
      tg?.HapticFeedback?.impactOccurred?.("light");
    } catch (_) {}
    spawnPokeParticles(targetChip, emoji);
    showPokeBubble(targetChip, senderName, targetName, text, emoji);
  }

  function sendLocalPoke(phraseIdx) {
    if (!game || !activePokeState) return;
    const phrase = POKE_PHRASES[phraseIdx];
    if (!phrase) return;

    const now = Date.now();
    const waitMs = POKE_COOLDOWN_MS - (now - lastLocalPokeAt);
    if (waitMs > 0) {
      showToast(`Wait ${Math.ceil(waitMs / 1000)}s before poking again!`);
      return;
    }
    lastLocalPokeAt = now;

    const { fromIndex, toIndex } = activePokeState;
    closePokePopover();
    triggerPokeEffect(fromIndex, toIndex, phrase.text, phrase.emoji);

    if (game.mode === "online") {
      const payload = {
        type: "POKE",
        fromIndex,
        toIndex,
        text: phrase.text,
        emoji: phrase.emoji,
      };
      if (online.isHost) broadcastToGuests(payload);
      else online.sendToHost?.(payload);
    }
  }

  function scheduleHumanIdlePoke() {
    clearTimeout(botIdlePokeTimer);
    if (!game || game.mode !== "bot" || game.phase !== "WAIT_ROLL" || animLock || !isMyLocalTurn()) return;
    const humanColor = currentTurnColor();
    const botColors = game.activeColors.filter((c) => game.playersMeta[c]?.isBot);
    if (botColors.length === 0) return;

    botIdlePokeTimer = setTimeout(() => {
      if (!game || game.mode !== "bot" || game.phase !== "WAIT_ROLL" || animLock || !isMyLocalTurn()) return;
      if (currentTurnColor() !== humanColor) return;
      if (Date.now() - lastBotPokeAt < 4500) return;
      lastBotPokeAt = Date.now();
      const senderColor = botColors[Math.floor(Math.random() * botColors.length)];
      const pool = [POKE_PHRASES[0], POKE_PHRASES[1], POKE_PHRASES[2]];
      const pick = pool[Math.floor(Math.random() * pool.length)];
      triggerPokeEffect(
        game.activeColors.indexOf(senderColor),
        game.activeColors.indexOf(humanColor),
        pick.text,
        pick.emoji
      );
    }, 8500);
  }

  function scheduleBotSpecificPoke(botColor, targetColor, pool, delayMs) {
    if (!game || game.mode !== "bot") return;
    if (Date.now() - lastBotPokeAt < 4500) return;
    const fromIdx = game.activeColors.indexOf(botColor);
    const toIdx = game.activeColors.indexOf(targetColor);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
    lastBotPokeAt = Date.now();
    clearTimeout(botEventPokeTimer);
    botEventPokeTimer = setTimeout(() => {
      if (!game || game.phase === "GAME_OVER") return;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      triggerPokeEffect(fromIdx, toIdx, pick.text, pick.emoji);
    }, delayMs || 280);
  }

  function scheduleBotReactionPoke(targetColor, pool, delayMs) {
    if (!game || game.mode !== "bot") return;
    const botColors = game.activeColors.filter((c) => game.playersMeta[c]?.isBot);
    if (botColors.length === 0) return;
    const senderColor = botColors[Math.floor(Math.random() * botColors.length)];
    scheduleBotSpecificPoke(senderColor, targetColor, pool, delayMs);
  }

  // ---------------------------------------------------------------------------
  // Victory Modal
  // ---------------------------------------------------------------------------
  function showVictoryModal() {
    clearTimeout(botIdlePokeTimer);
    matchTimerRunning = false;
    closePokePopover();

    const winnerColor = game.rankings[0];
    if (winnerColor && !game.playersMeta[winnerColor]?.isBot) {
      championshipTier += 1;
      try {
        localStorage.setItem(TIER_STORAGE_KEY, String(championshipTier));
      } catch (_) {}
    }

    const localWon =
      game.mode === "online"
        ? winnerColor === online.myColor
        : Boolean(winnerColor && !game.playersMeta[winnerColor]?.isBot);

    if (tourneyState.active) {
      if (tourneyState.round === 1 && localWon) {
        // Won Semifinal -> Interstitial Ad -> Bracket Round 2 (Final)
        showInterstitialTransition(() => {
          openTourneyBracket(2);
        });
        return;
      }
      if (tourneyState.round === 2 && localWon) {
        tourneyState.active = false;
        window.TapZonePrize?.settleTournamentWin?.();
        spawnLudoConfetti();
      } else {
        tourneyState.active = false;
        window.TapZonePrize?.recordMatchEnd({ won: false });
      }
    } else {
      window.TapZonePrize?.recordMatchEnd({ won: localWon });
    }

    el.victoryRankings.innerHTML = "";
    const medals = ["🥇", "🥈", "🥉", "4️⃣"];
    game.rankings.forEach((color, idx) => {
      const row = document.createElement("div");
      row.className = "rank-row";
      row.innerHTML = `
        <span>${medals[idx] || ""} ${game.playersMeta[color].name}</span>
        <span style="color:${COLOR_HEX[color]}">${COLOR_NAMES[color]}</span>
      `;
      el.victoryRankings.appendChild(row);
    });
    el.modalVictory.classList.remove("hidden");
  }

  // ---------------------------------------------------------------------------
  // Online Multiplayer (PeerJS)
  // ---------------------------------------------------------------------------
  const ROOM_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const online = {
    peer: null,
    isHost: false,
    roomCode: "",
    maxSeats: 2,
    myColor: null,
    hostConn: null,
    guestConns: [], // { conn, color, name }
    seats: [], // { color, name, isHost }
  };

  function generateRoomCode() {
    let code = "";
    for (let i = 0; i < 5; i++) {
      code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
    }
    return code;
  }

  function getLocalPlayerName() {
    const tgName = tg?.initDataUnsafe?.user?.first_name;
    return tgName ? tgName.slice(0, 12) : "You";
  }

  function destroyPeer() {
    try {
      online.hostConn?.close?.();
    } catch (_) {}
    for (const g of online.guestConns) {
      try {
        g.conn?.close?.();
      } catch (_) {}
    }
    try {
      online.peer?.destroy?.();
    } catch (_) {}
    online.peer = null;
    online.hostConn = null;
    online.guestConns = [];
    online.seats = [];
    online.myColor = null;
  }

  function renderWaitingRoom() {
    el.waitingRoleBadge.textContent = online.isHost ? "HOSTING ROOM" : "JOINED ROOM";
    el.waitingRoomCode.textContent = online.roomCode;
    const allowedColors = seatColorsForCount(online.maxSeats);
    el.waitingPlayers.innerHTML = "";

    allowedColors.forEach((color) => {
      const seat = online.seats.find((s) => s.color === color);
      const div = document.createElement("div");
      div.className = "waiting-seat";
      div.innerHTML = `
        <span class="seat-dot" style="background:${COLOR_HEX[color]}"></span>
        <span>${seat ? seat.name : "Waiting..."}</span>
      `;
      el.waitingPlayers.appendChild(div);
    });

    const connectedCount = online.seats.length;
    el.waitingStatus.textContent = online.isHost
      ? `${connectedCount}/${online.maxSeats} players connected. Share the link or start!`
      : `Connected (${connectedCount}/${online.maxSeats}). Waiting for host to start...`;

    el.btnStartOnline.classList.toggle("hidden", !(online.isHost && connectedCount >= 2));
  }

  function createOnlineRoom(maxSeats) {
    if (typeof window.Peer === "undefined") {
      showToast("PeerJS is still loading. Please try again.");
      return;
    }
    destroyPeer();
    online.isHost = true;
    online.maxSeats = maxSeats;
    online.roomCode = generateRoomCode();
    const colors = seatColorsForCount(maxSeats);
    online.myColor = colors[0];
    online.seats = [{ color: colors[0], name: `${getLocalPlayerName()} (Host)` }];

    showScreen("waiting");
    renderWaitingRoom();
    el.waitingStatus.textContent = "Connecting to PeerJS network...";

    const peer = new window.Peer(`ludoexp-${online.roomCode}`);
    online.peer = peer;

    peer.on("open", () => {
      renderWaitingRoom();
      showToast(`Room ${online.roomCode} ready!`);
    });

    peer.on("connection", (conn) => {
      conn.on("data", (msg) => {
        if (!msg || typeof msg !== "object") return;
        if (msg.type === "JOIN") {
          const used = new Set(online.seats.map((s) => s.color));
          const freeColor = colors.find((c) => !used.has(c));
          if (!freeColor) {
            conn.send({ type: "ROOM_FULL" });
            return;
          }
          const guestName = String(msg.name || "Friend").slice(0, 12);
          online.guestConns.push({ conn, color: freeColor, name: guestName });
          online.seats.push({ color: freeColor, name: guestName });

          conn.send({
            type: "WELCOME",
            roomCode: online.roomCode,
            yourColor: freeColor,
            maxSeats: online.maxSeats,
            seats: online.seats,
          });
          broadcastToGuests({
            type: "LOBBY_UPDATE",
            maxSeats: online.maxSeats,
            seats: online.seats,
          });
          renderWaitingRoom();
          showToast(`${guestName} joined!`);
        } else if (msg.type === "ACTION") {
          const guest = online.guestConns.find((g) => g.conn === conn);
          if (guest) {
            hostProcessAction(guest.color, msg.action, msg.payload || {});
          }
        } else if (msg.type === "POKE" && game) {
          const guest = online.guestConns.find((g) => g.conn === conn);
          if (!guest) return;
          const fromIdx = game.activeColors.indexOf(guest.color);
          const toIdx = Number(msg.toIndex);
          if (fromIdx < 0 || !Number.isInteger(toIdx) || toIdx < 0 || toIdx >= game.activeColors.length || toIdx === fromIdx) return;
          const safeText = String(msg.text || "").slice(0, 40);
          const safeEmoji = String(msg.emoji || "💬").slice(0, 8);
          const relayMsg = { type: "POKE", fromIndex: fromIdx, toIndex: toIdx, text: safeText, emoji: safeEmoji };
          for (const other of online.guestConns) {
            if (other.conn !== conn && other.conn.open) other.conn.send(relayMsg);
          }
          triggerPokeEffect(fromIdx, toIdx, safeText, safeEmoji);
        }
      });

      conn.on("close", () => {
        const idx = online.guestConns.findIndex((g) => g.conn === conn);
        if (idx >= 0) {
          const [removed] = online.guestConns.splice(idx, 1);
          online.seats = online.seats.filter((s) => s.color !== removed.color);
          broadcastToGuests({
            type: "LOBBY_UPDATE",
            maxSeats: online.maxSeats,
            seats: online.seats,
          });
          if (!el.screenWaiting.classList.contains("hidden")) {
            renderWaitingRoom();
          }
          showToast(`${removed.name} disconnected.`);
        }
      });
    });

    peer.on("error", (err) => {
      showToast(`Network error: ${err?.type || "retry"}`);
    });
  }

  function joinOnlineRoom(rawCode) {
    const code = String(rawCode || "").trim().toUpperCase();
    if (code.length !== 5) {
      showToast("Enter a 5-letter room code.");
      return;
    }
    if (typeof window.Peer === "undefined") {
      showToast("PeerJS is still loading. Please try again.");
      return;
    }
    destroyPeer();
    online.isHost = false;
    online.roomCode = code;
    showScreen("waiting");
    el.waitingRoleBadge.textContent = "JOINING ROOM";
    el.waitingRoomCode.textContent = code;
    el.waitingStatus.textContent = "Connecting to host...";
    el.btnStartOnline.classList.add("hidden");

    const peer = new window.Peer();
    online.peer = peer;

    peer.on("open", () => {
      const conn = peer.connect(`ludoexp-${code}`, { reliable: true });
      online.hostConn = conn;
      online.sendToHost = (data) => {
        if (conn.open) conn.send(data);
      };

      conn.on("open", () => {
        conn.send({ type: "JOIN", name: getLocalPlayerName() });
      });

      conn.on("data", (msg) => {
        if (!msg || typeof msg !== "object") return;
        if (msg.type === "ROOM_FULL") {
          showToast("Room is already full.");
          destroyPeer();
          showScreen("lobby");
        } else if (msg.type === "WELCOME") {
          online.myColor = msg.yourColor;
          online.maxSeats = msg.maxSeats;
          online.seats = msg.seats;
          renderWaitingRoom();
        } else if (msg.type === "LOBBY_UPDATE") {
          online.maxSeats = msg.maxSeats;
          online.seats = msg.seats;
          renderWaitingRoom();
        } else if (msg.type === "START_MATCH") {
          startMatch(msg.config);
        } else if (msg.type === "EXEC_ACTION") {
          executeAction(msg.actorColor, msg.action, msg.payload || {});
        } else if (msg.type === "POKE" && game) {
          const fromIdx = Number(msg.fromIndex);
          const toIdx = Number(msg.toIndex);
          if (!Number.isInteger(fromIdx) || !Number.isInteger(toIdx) || fromIdx === toIdx) return;
          const safeText = String(msg.text || "").slice(0, 40);
          const safeEmoji = String(msg.emoji || "💬").slice(0, 8);
          triggerPokeEffect(fromIdx, toIdx, safeText, safeEmoji);
        }
      });

      conn.on("close", () => {
        showToast("Disconnected from host.");
      });
    });

    peer.on("error", () => {
      showToast(`Could not find room ${code}.`);
    });
  }

  function broadcastToGuests(data) {
    for (const g of online.guestConns) {
      if (g.conn.open) g.conn.send(data);
    }
  }

  function hostProcessAction(actorColor, action, payload) {
    if (!game || animLock || isDiceRolling || actorColor !== currentTurnColor()) return;
    const finalPayload = { ...payload };
    if (action === "ROLL" || action === "REROLL") {
      finalPayload.dice = Math.floor(Math.random() * 6) + 1;
    }
    broadcastToGuests({
      type: "EXEC_ACTION",
      actorColor,
      action,
      payload: finalPayload,
    });
    executeAction(actorColor, action, finalPayload);
  }

  function startOnlineMatchAsHost() {
    if (!online.isHost || online.seats.length < 2) return;
    const activeColors = online.seats.map((s) => s.color);
    const playersMeta = {};
    for (const s of online.seats) {
      playersMeta[s.color] = { name: s.name, isBot: false };
    }
    const config = { mode: "online", activeColors, playersMeta };
    broadcastToGuests({ type: "START_MATCH", config });
    startMatch(config);
  }

  // ---------------------------------------------------------------------------
  // Event Listeners
  // ---------------------------------------------------------------------------
  function onPawnClick(color, pawnIdx) {
    if (!game || isGamePaused || game.phase !== "WAIT_MOVE" || animLock) return;
    if (!isMyLocalTurn()) return;
    if (color !== currentTurnColor()) return;
    if (!canPawnMove(color, pawnIdx, game.dice)) return;
    dispatchAction("MOVE", { pawnIdx });
  }

  let diceTouchStart = null;
  let lastDiceTouchAt = 0;

  function triggerLocalDiceRoll(e) {
    if (e && e._ludoDiceHandled) return;
    if (e) e._ludoDiceHandled = true;
    if (!canLocalPlayerRollDice()) return;
    if (!hasMadeFirstMove) hasMadeFirstMove = true;
    dispatchAction("ROLL");
  }

  function bindDirectDiceTarget(targetEl) {
    if (!targetEl) return;
    targetEl.addEventListener("touchstart", (e) => {
      if (e._ludoDiceTouchStart) return;
      e._ludoDiceTouchStart = true;
      if (!canLocalPlayerRollDice()) {
        diceTouchStart = null;
        return;
      }
      const t = e.touches && e.touches[0];
      diceTouchStart = t ? { x: t.clientX, y: t.clientY } : { x: 0, y: 0 };
      el.diceTray?.classList.add("is-pressing");
    }, { passive: true });

    targetEl.addEventListener("touchend", (e) => {
      if (e._ludoDiceTouchEnd) return;
      e._ludoDiceTouchEnd = true;
      el.diceTray?.classList.remove("is-pressing");
      if (!diceTouchStart) return;
      const t = e.changedTouches && e.changedTouches[0];
      const dx = t ? Math.abs(t.clientX - diceTouchStart.x) : 0;
      const dy = t ? Math.abs(t.clientY - diceTouchStart.y) : 0;
      diceTouchStart = null;
      if (dx > 20 || dy > 20) return;
      if (!canLocalPlayerRollDice()) return;
      lastDiceTouchAt = Date.now();
      e.preventDefault();
      triggerLocalDiceRoll(e);
    }, { passive: false });

    targetEl.addEventListener("touchcancel", () => {
      diceTouchStart = null;
      el.diceTray?.classList.remove("is-pressing");
    }, { passive: true });

    targetEl.addEventListener("click", (e) => {
      if (Date.now() - lastDiceTouchAt < 450) return;
      triggerLocalDiceRoll(e);
    });
  }

  bindDirectDiceTarget(el.dice3d);
  bindDirectDiceTarget(el.diceTray);
  bindDirectDiceTarget(el.diceLabel);

  el.diceTray?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      triggerLocalDiceRoll(e);
    }
  });

  el.btnRoll.addEventListener("click", (e) => {
    triggerLocalDiceRoll(e);
  });

  el.btnPassTurn.addEventListener("click", () => {
    if (!isMyLocalTurn() || animLock) return;
    dispatchAction("PASS");
  });

  el.btnRerollAd.addEventListener("click", async () => {
    if (!isMyLocalTurn() || animLock || game?.rerollUsedThisTurn) return;
    el.btnRerollAd.disabled = true;
    clearTimeout(noMoveTimer);
    await triggerRewardedAd();
    dispatchAction("REROLL");
  });

  // Lobby Mode Controls
  let selectedOnlineSeats = 2;
  el.onlineSeatsGroup.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    selectedOnlineSeats = Number(btn.dataset.seats) || 2;
    el.onlineSeatsGroup.querySelectorAll(".seg-btn").forEach((b) => {
      b.classList.toggle("active", b === btn);
    });
  });

  el.btnCreateRoom.addEventListener("click", () => createOnlineRoom(selectedOnlineSeats));
  el.btnJoinRoom.addEventListener("click", () => joinOnlineRoom(el.inputRoomCode.value));
  el.inputRoomCode.addEventListener("keydown", (e) => {
    if (e.key === "Enter") joinOnlineRoom(el.inputRoomCode.value);
  });

  function launchWithPrizeModal(allow1v1, defaultFriendId, startFn) {
    if (window.TapZonePrize) {
      window.TapZonePrize.openModeModal({
        allow1v1: allow1v1,
        defaultFriendId: defaultFriendId || "",
        onStart: startFn
      });
    } else {
      startFn("free");
    }
  }

  document.querySelectorAll("[data-pass]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const count = Number(btn.dataset.pass);
      const activeColors = seatColorsForCount(count);
      const playersMeta = {};
      activeColors.forEach((c) => {
        playersMeta[c] = { name: COLOR_NAMES[c], isBot: false };
      });
      launchWithPrizeModal(count === 2, "", () => startMatch({ mode: "pass", activeColors, playersMeta }));
    });
  });

  document.querySelectorAll("[data-bot]").forEach((btn) => {
    btn.addEventListener("click", () => {
      tourneyState.active = false;
      const count = Number(btn.dataset.bot);
      const activeColors = seatColorsForCount(count);
      const playersMeta = {};
      activeColors.forEach((c, idx) => {
        playersMeta[c] = idx === 0
          ? { name: getLocalPlayerName(), isBot: false }
          : { name: `Bot ${COLOR_NAMES[c]}`, isBot: true };
      });
      launchWithPrizeModal(true, "", () => startMatch({ mode: "bot", activeColors, playersMeta }));
    });
  });

  // 4-Player Ludo Tournament Bracket & Confetti
  function spawnLudoConfetti() {
    const colors = ["#fcd34d", "#f59e0b", "#00f0ff", "#34d399", "#f8fafc"];
    for (let i = 0; i < 30; i++) {
      const c = document.createElement("span");
      c.className = "ludo-confetti";
      c.style.left = `${Math.random() * 100}vw`;
      c.style.background = colors[i % colors.length];
      c.style.animationDelay = `${Math.random() * 0.45}s`;
      c.style.animationDuration = `${1.6 + Math.random() * 1.1}s`;
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 2900);
    }
  }

  function openTourneyBracket(round) {
    tourneyState.active = true;
    tourneyState.round = round;
    const modal = document.getElementById("modal-tourney-bracket");
    const sf1P1 = document.getElementById("tb-sf1-p1");
    const sf1P2 = document.getElementById("tb-sf1-p2");
    const sf2P1 = document.getElementById("tb-sf2-p1");
    const sf2P2 = document.getElementById("tb-sf2-p2");
    const finP1 = document.getElementById("tb-final-p1");
    const finP2 = document.getElementById("tb-final-p2");
    const goBtn = document.getElementById("btn-tourney-go");
    const playerLabel = `👑 ${getLocalPlayerName()}`;

    if (sf1P1) sf1P1.textContent = playerLabel;
    if (sf1P2) sf1P2.textContent = "🤖 Bot Emerald";
    if (sf2P1) sf2P1.textContent = "🤖 Bot Sapphire";
    if (sf2P2) sf2P2.textContent = "🤖 Bot Amber";

    if (round === 1) {
      tourneyState.sf2Winner = Math.random() < 0.5 ? "🤖 Bot Sapphire" : "🤖 Bot Amber";
      sf1P1?.classList.remove("winner");
      if (finP1) finP1.textContent = "TBD";
      if (finP2) finP2.textContent = "TBD";
      if (goBtn) goBtn.textContent = "▶ Start Semifinal";
    } else {
      sf1P1?.classList.add("winner");
      if (finP1) finP1.textContent = playerLabel;
      if (finP2) finP2.textContent = tourneyState.sf2Winner;
      if (goBtn) goBtn.textContent = "🏆 Play Final";
    }
    modal?.classList.remove("hidden");
  }

  document.getElementById("btn-ludo-tournament")?.addEventListener("click", async () => {
    if (!window.TapZonePrize || typeof window.TapZonePrize.enterTournament !== "function") {
      openTourneyBracket(1);
      return;
    }
    const ok = await window.TapZonePrize.enterTournament();
    if (ok) openTourneyBracket(1);
  });

  document.getElementById("btn-tourney-go")?.addEventListener("click", () => {
    document.getElementById("modal-tourney-bracket")?.classList.add("hidden");
    const activeColors = seatColorsForCount(2);
    const opponentName = tourneyState.round === 1 ? "Bot Emerald" : tourneyState.sf2Winner.replace("🤖 ", "");
    const playersMeta = {
      [activeColors[0]]: { name: getLocalPlayerName(), isBot: false },
      [activeColors[1]]: { name: opponentName, isBot: true },
    };
    startMatch({ mode: "bot", activeColors, playersMeta, quickLudo: true });
  });

  document.getElementById("btn-tourney-close")?.addEventListener("click", () => {
    document.getElementById("modal-tourney-bracket")?.classList.add("hidden");
    tourneyState.active = false;
  });

  window.TapZonePrize?.subscribeTourneyStats?.(({ winsToday, maxWins }) => {
    const sub = document.getElementById("lbl-ludo-tourney-sub");
    if (sub) {
      sub.textContent = `2-Pawn Quick Ludo • Win +₹0.75 Wallet • Today: ${winsToday}/${maxWins}`;
    }
  });

  // Waiting Room Controls
  el.btnCopyLink.addEventListener("click", () => {
    const url = `${BOT_APP_URL}?startapp=${online.roomCode}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(() => showToast("Challenge link copied!")).catch(() => showToast(url));
    } else {
      showToast(url);
    }
  });
  el.btnShareRoom.addEventListener("click", () => shareChallengeLink(online.roomCode));
  el.btnStartOnline.addEventListener("click", () => {
    launchWithPrizeModal(true, online.roomCode || "", startOnlineMatchAsHost);
  });
  el.btnLeaveRoom.addEventListener("click", () => {
    destroyPeer();
    showScreen("lobby");
  });

  // Top & Utility Buttons
  function syncAudioButtons() {
    if (el.btnMusic) {
      el.btnMusic.textContent = musicEnabled ? "🎵" : "🎵";
      el.btnMusic.classList.toggle("muted", !musicEnabled);
      el.btnMusic.setAttribute("aria-pressed", String(musicEnabled));
    }
    if (el.btnSound) {
      el.btnSound.textContent = soundEnabled ? "🔊" : "🔇";
      el.btnSound.classList.toggle("muted", !soundEnabled);
      el.btnSound.setAttribute("aria-pressed", String(soundEnabled));
    }
  }

  syncAudioButtons();

  el.btnMusic.addEventListener("click", () => {
    musicEnabled = !musicEnabled;
    localStorage.setItem(STORAGE_MUSIC_KEY, String(musicEnabled));
    const ctx = ensureAudioCtx();
    if (bgmGain && ctx) {
      bgmGain.gain.setTargetAtTime(musicEnabled ? 1 : 0, ctx.currentTime, 0.04);
    }
    if (musicEnabled) startBgmLoop();
    else stopBgmLoop();
    syncAudioButtons();
  });

  el.btnSound.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    localStorage.setItem(STORAGE_SFX_KEY, String(soundEnabled));
    syncAudioButtons();
  });
  el.btnRules.addEventListener("click", () => {
    clearTimeout(botIdlePokeTimer);
    closePokePopover();
    el.modalRules.classList.remove("hidden");
    if (game) renderControls();
  });
  el.btnCloseRules.addEventListener("click", () => {
    el.modalRules.classList.add("hidden");
    if (game) {
      renderControls();
      scheduleHumanIdlePoke();
    }
  });
  el.btnHome.addEventListener("click", () => {
    clearTimers();
    closePokePopover();
    hidePokeBubble();
    destroyPeer();
    animLock = false;
    isDiceRolling = false;
    rollRequestPending = false;
    game = null;
    el.modePill.textContent = "ROYAL ARCADE";
    isGamePaused = false;
    hasMadeFirstMove = false;
    document.getElementById("pauseModal")?.classList.add("hidden");
    el.modalVictory.classList.add("hidden");
    showScreen("lobby");
  });

  // Poke Popover & HUD Chip Delegation
  el.playersHud.addEventListener("click", (e) => {
    const chip = e.target.closest(".hud-chip.pokeable");
    if (!chip || !game) return;
    e.stopPropagation();
    openPokePopover(chip, chip.dataset.color);
  });

  el.playersHud.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const chip = e.target.closest(".hud-chip.pokeable");
    if (!chip || !game) return;
    e.preventDefault();
    e.stopPropagation();
    openPokePopover(chip, chip.dataset.color);
  });

  el.pokePhrasesGrid?.addEventListener("click", (e) => {
    const btn = e.target.closest(".poke-phrase-btn");
    if (!btn) return;
    e.stopPropagation();
    sendLocalPoke(Number(btn.dataset.phraseIdx));
  });

  el.pokePopoverClose?.addEventListener("click", (e) => {
    e.stopPropagation();
    closePokePopover();
  });

  document.addEventListener("click", (e) => {
    if (!el.pokePopover || el.pokePopover.classList.contains("hidden")) return;
    if (el.pokePopover.contains(e.target) || e.target.closest(".hud-chip.pokeable")) return;
    closePokePopover();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closePokePopover();
  });

  el.btnChallengeLobby.addEventListener("click", () => shareChallengeLink(""));
  el.btnChallengeGame.addEventListener("click", () => shareChallengeLink(game?.mode === "online" ? online.roomCode : ""));
  el.btnVictoryShare.addEventListener("click", () => shareChallengeLink(""));

  el.btnMoreGamesLobby.addEventListener("click", () => openTelegramLink(ARCADE_URL));
  el.btnMoreGamesGame.addEventListener("click", () => openTelegramLink(ARCADE_URL));

  let transitionAdBusy = false;
  function showLevelTransitionAd(onComplete) {
    if (transitionAdBusy) return;
    transitionAdBusy = true;
    matchTimerRunning = false;

    let finished = false;
    let fallbackTimer = null;
    const finishOnce = () => {
      if (finished) return;
      finished = true;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      transitionAdBusy = false;
      onComplete();
    };

    fallbackTimer = setTimeout(finishOnce, 5000);
    if (typeof window.show_12401858 === "function") {
      try {
        Promise.resolve(window.show_12401858())
          .then(finishOnce)
          .catch(finishOnce);
        return;
      } catch (_) {
        finishOnce();
        return;
      }
    }
    finishOnce();
  }

  function updatePauseSoundLabel() {
    const btn = document.getElementById("btnPauseSound");
    if (btn) btn.textContent = !soundEnabled && !musicEnabled ? "🔇 SOUND: OFF" : "🔊 SOUND: ON";
  }

  function pauseLudoGame() {
    if (!game || isGamePaused || game.phase === "GAME_OVER" || transitionAdBusy) return;
    if (el.screenGame.classList.contains("hidden")) return;
    isGamePaused = true;
    updatePauseSoundLabel();
    document.getElementById("pauseModal")?.classList.remove("hidden");
  }

  function resumeLudoGame() {
    if (!isGamePaused) return;
    isGamePaused = false;
    animLock = false;
    isDiceRolling = false;
    rollRequestPending = false;
    document.getElementById("pauseModal")?.classList.add("hidden");
    scheduleBotIfNeeded(300);
  }

  window.TapZonePauseHooks = {
    isActive() {
      return Boolean(game && game.phase !== "GAME_OVER" && !el.screenGame.classList.contains("hidden"));
    },
    onPause() {
      pauseLudoGame();
    },
    onResume() {
      resumeLudoGame();
    },
    onRestart() {
      isGamePaused = false;
      animLock = false;
      isDiceRolling = false;
      rollRequestPending = false;
      if (lastMatchConfig) startMatch(lastMatchConfig);
    },
    onUnlock() {
      animLock = false;
      isDiceRolling = false;
      rollRequestPending = false;
      scheduleBotIfNeeded(300);
    },
  };

  document.getElementById("btnPauseGame")?.addEventListener("click", () => {
    playClick();
    pauseLudoGame();
  });
  document.getElementById("btnPauseResume")?.addEventListener("click", () => {
    playClick();
    resumeLudoGame();
  });
  document.getElementById("btnPauseRestart")?.addEventListener("click", () => {
    playClick();
    resumeLudoGame();
    if (lastMatchConfig && game?.mode !== "online") startMatch(lastMatchConfig);
  });
  document.getElementById("btnPauseSound")?.addEventListener("click", () => {
    const nextEnabled = !soundEnabled && !musicEnabled;
    soundEnabled = nextEnabled;
    musicEnabled = nextEnabled;
    if (musicEnabled) startBgm();
    else stopBgm();
    el.btnSound.textContent = soundEnabled ? "🔊" : "🔇";
    el.btnMusic.textContent = musicEnabled ? "🎵" : "🔕";
    updatePauseSoundLabel();
    if (nextEnabled) playClick();
  });
  document.getElementById("btnPauseLobby")?.addEventListener("click", () => {
    playClick();
    const lobbyUrl = "https://tapzone-arcade-lobby.vercel.app";
    if (tg && typeof tg.openLink === "function") {
      try {
        tg.openLink(lobbyUrl);
        return;
      } catch (_) {}
    }
    window.location.href = lobbyUrl;
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !el.screenGame.classList.contains("hidden")) {
      if (isGamePaused) resumeLudoGame();
      else pauseLudoGame();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && !el.screenGame.classList.contains("hidden")) {
      pauseLudoGame();
    }
  });

  el.btnPlayAgain.addEventListener("click", () => {
    if (game?.mode === "online") {
      if (online.isHost) showLevelTransitionAd(() => startOnlineMatchAsHost());
      else showToast("Waiting for host to restart...");
    } else if (lastMatchConfig) {
      showLevelTransitionAd(() => startMatch(lastMatchConfig));
    }
  });

  el.btnVictoryMenu.addEventListener("click", () => {
    isGamePaused = false;
    hasMadeFirstMove = false;
    document.getElementById("pauseModal")?.classList.add("hidden");
    el.modalVictory.classList.add("hidden");
    el.btnHome.click();
  });

  // ---------------------------------------------------------------------------
  // Lobby Profile Badge & Interactive Showcase Dice
  // ---------------------------------------------------------------------------
  const profileNameEl = document.getElementById("player-profile-name");
  if (profileNameEl) {
    const tgFirst = tg?.initDataUnsafe?.user?.first_name;
    profileNameEl.textContent = tgFirst ? tgFirst.slice(0, 16) : "Royal Player";
  }

  const heroDiceBtn = document.getElementById("hero-dice-btn");
  const heroCube = document.getElementById("hero-cube");
  if (heroDiceBtn && heroCube) {
    heroDiceBtn.addEventListener("click", () => {
      playDiceRattle();
      heroCube.classList.remove("fast-spin");
      void heroCube.offsetWidth;
      heroCube.classList.add("fast-spin");
      setTimeout(() => heroCube.classList.remove("fast-spin"), 680);
    });
  }

  // ---------------------------------------------------------------------------
  // Init Board & Check Telegram Deep Link (?startapp=ROOMCODE)
  // ---------------------------------------------------------------------------
  buildBoardDom();
  buildPokePopover();
  renderDiceFace(null);

  const urlParams = new URLSearchParams(window.location.search);
  const startParam =
    tg?.initDataUnsafe?.start_param ||
    urlParams.get("tgWebAppStartParam") ||
    urlParams.get("startapp") ||
    urlParams.get("room") ||
    "";

  const cleanCode = String(startParam).trim().toUpperCase();
  if (/^[A-Z0-9]{5}$/.test(cleanCode)) {
    el.inputRoomCode.value = cleanCode;
    setTimeout(() => joinOnlineRoom(cleanCode), 350);
  }
})();
