(() => {
  "use strict";

  const CONFIG = {
    id: "G1308",
    title: "Galleon Pantograph",
    step: "20/20",
    logicalWidth: 960,
    logicalHeight: 540,
    aspectRatio: 960 / 540,
    mirrorStepDeg: 45,
    cornerSnapPx: 26,
    tutorialSnapPx: 24,
    nibRadius: 8,
    checkpointRadius: 10,
    checkpointTolerancePx: 18,
    requiredScaleFactor: 1.0,
    fixedPivotUV: { u: 0.5, v: 0.5 },
    tracerKeySpeedUV: 0.65,
    maxDt: 0.05,
    palette: {
      // Muted, low-contrast sunken background
      waterTop: "#092131",
      waterMid: "#061522",
      waterBottom: "#030b13",
      bgTimber: "#1b1410",
      bgTimberDark: "#110c09",
      bgRope: "rgba(116, 108, 92, 0.34)",
      bgSeaweed: "rgba(14, 48, 52, 0.55)",
      // High-contrast interactive foreground
      brassDark: "#7b5723",
      brass: "#d4a24d",
      brassBright: "#fae09e",
      copper: "#c86d44",
      outline: "#080d12",
      blueprintBg: "#0b2435",
      blueprintGrid: "rgba(92, 214, 205, 0.14)",
      blueprintLine: "#69efe0",
      blueprintGlow: "#b8fff6",
      ivory: "#f4edd8",
      hintBg: "#122938",
      hazardDim: "#404952",
      hazardGlow: "#f08448",
      selectedGlow: "#ffd166",
      completedGlow: "#4ef0c8",
      textLight: "#ece4cf",
      textMuted: "#8da7b5",
    },
  };

  // Logical 960x540 playfield regions (left margin 42, right margin 42, gap 28).
  const ZONES = {
    miniTable: { x: 42, y: 148, w: 218, h: 230, label: "MINIATURE BLUEPRINT" },
    riggingDeck: { x: 288, y: 86, w: 306, h: 356, label: "PANTOGRAPH RIGGING" },
    giantWall: { x: 622, y: 78, w: 296, h: 372, label: "BULKHEAD WALL" },
  };

  // Normalized blueprint crest vertices (0..1 inside panel inner area).
  const BLUEPRINT_SHAPE = [
    { u: 0.22, v: 0.78 },
    { u: 0.5, v: 0.22 },
    { u: 0.78, v: 0.78 },
  ];

  // Separate Level 2 constraint & difficulty tuning configuration (does not affect Level 1)
  const LEVEL2_CONSTRAINTS = {
    requireMirrorLane: true,
    timeLimitSec: 32,
    checkpointRadius: 8,
    checkpointTolerancePx: 16,
    tracerKeySpeedUV: 0.72,
    ballastCycleSpeedPx: 110,
    ballastMinX: 318,
    ballastMaxX: 564,
    hazardSchedule: {
      recoverySec: 2.0,
      warningSec: 1.3,
      activeSec: 1.1,
    },
    getActiveLane(angleDeg) {
      return Math.abs(angleDeg % 90) === 45 ? "lower" : "upper";
    },
  };

  // Separate Level 1 & Level 2 configurations
  const LEVELS = {
    1: {
      id: 1,
      name: "Deck I · Tutorial",
      subtitle: "Controlled Tutorial Room",
      splitLanes: false,
      mirrorsActive: false,
      ballastActive: false,
      timeLimitSec: null,
      checkpointRadius: CONFIG.checkpointRadius,
      checkpointTolerancePx: CONFIG.checkpointTolerancePx,
      tracerKeySpeedUV: CONFIG.tracerKeySpeedUV,
      constraints: null,
      requiredScaleFactor: 1.0,
      startUV: { u: 0.22, v: 0.78 },
      checkpoints: [
        { id: "cp-1", label: "Port Base", uv: { u: 0.22, v: 0.78 }, lane: "main" },
        { id: "cp-2", label: "Mast Apex", uv: { u: 0.5, v: 0.22 }, lane: "main" },
        { id: "cp-3", label: "Starboard Base", uv: { u: 0.78, v: 0.78 }, lane: "main" },
      ],
    },
    2: {
      id: 2,
      name: "Deck II · Split Lanes",
      subtitle: "Dual-Target Challenge",
      splitLanes: true,
      mirrorsActive: true,
      ballastActive: true,
      timeLimitSec: LEVEL2_CONSTRAINTS.timeLimitSec,
      checkpointRadius: LEVEL2_CONSTRAINTS.checkpointRadius,
      checkpointTolerancePx: LEVEL2_CONSTRAINTS.checkpointTolerancePx,
      tracerKeySpeedUV: LEVEL2_CONSTRAINTS.tracerKeySpeedUV,
      constraints: LEVEL2_CONSTRAINTS,
      requiredScaleFactor: 1.0,
      startUV: { u: 0.22, v: 0.34 },
      checkpoints: [
        { id: "l2-u1", label: "Upper Port", uv: { u: 0.25, v: 0.25 }, lane: "upper" },
        { id: "l2-u2", label: "Upper Starboard", uv: { u: 0.75, v: 0.25 }, lane: "upper" },
        { id: "l2-l1", label: "Lower Port", uv: { u: 0.25, v: 0.75 }, lane: "lower" },
        { id: "l2-l2", label: "Lower Starboard", uv: { u: 0.75, v: 0.75 }, lane: "lower" },
      ],
    },
  };

  const TUTORIAL = {
    startUV: { u: 0.22, v: 0.78 },
    targetUV: { u: 0.5, v: 0.22 },
  };

  const INPUT_BINDINGS = {
    moveUp: ["KeyW", "ArrowUp"],
    moveDown: ["KeyS", "ArrowDown"],
    moveLeft: ["KeyA", "ArrowLeft"],
    moveRight: ["KeyD", "ArrowRight"],
    alignApex: ["Enter"],
    stepScale: ["KeyE"],
    toggleSwitch: ["KeyF"],
    toggleMute: ["KeyM"],
    resetDeck: ["KeyR"],
  };

  const LOGICAL_CORNERS = [
    { id: "TL", x: 0, y: 0, align: "left", base: "top" },
    { id: "TR", x: CONFIG.logicalWidth, y: 0, align: "right", base: "top" },
    { id: "BL", x: 0, y: CONFIG.logicalHeight, align: "left", base: "bottom" },
    { id: "BR", x: CONFIG.logicalWidth, y: CONFIG.logicalHeight, align: "right", base: "bottom" },
  ];

  const PORTHOLES = [
    { x: 152, y: 88, r: 22 },
    { x: 440, y: 66, r: 16 },
  ];

  const BALLAST_BAY = {
    x: 298,
    y: 448,
    w: 286,
    h: 34,
  };

  const playfieldStage = document.getElementById("playfield-stage");
  const viewportFrame = document.getElementById("viewport-frame");
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;

  const hud = {
    stage: document.getElementById("hud-stage"),
    mirror: document.getElementById("hud-mirror"),
    trace: document.getElementById("hud-trace"),
    score: document.getElementById("hud-score"),
    time: document.getElementById("hud-time"),
    deviation: document.getElementById("hud-deviation"),
    pointer: document.getElementById("hud-pointer"),
    status: document.getElementById("hud-status"),
    next: document.getElementById("btn-next"),
    mute: document.getElementById("btn-mute"),
    retry: document.getElementById("btn-retry"),
  };

  function zonePoint(zone, uv) {
    return {
      x: zone.x + zone.w * uv.u,
      y: zone.y + zone.h * uv.v,
    };
  }

  /**
   * Scales a normalized tracker UV coordinate around the fixed pivot
   * and maps it onto the giant bulkhead wall.
   */
  function scaleAroundPivotUV(uv, scaleFactor) {
    const p = CONFIG.fixedPivotUV;
    return {
      u: p.u + (uv.u - p.u) * scaleFactor,
      v: p.v + (uv.v - p.v) * scaleFactor,
    };
  }

  function createLevelCheckpoints(levelId) {
    const cfg = LEVELS[levelId] || LEVELS[1];
    const radius = cfg.checkpointRadius || CONFIG.checkpointRadius;
    return cfg.checkpoints.map((cp) => ({
      id: cp.id,
      label: cp.label,
      lane: cp.lane,
      uv: { u: cp.uv.u, v: cp.uv.v },
      wallPos: zonePoint(ZONES.giantWall, cp.uv),
      radius,
      deviationPx: Infinity,
      minDeviationPx: Infinity,
      cleared: false,
      credited: false,
    }));
  }

  function createLevel1Checkpoints() {
    return createLevelCheckpoints(1);
  }

  function spriteBoundsOverlap(aPos, aRadius, bPos, bRadius) {
    return Math.hypot(aPos.x - bPos.x, aPos.y - bPos.y) <= aRadius + bRadius;
  }

  function pointToMiniUV(x, y) {
    const z = ZONES.miniTable;
    const pad = 16;
    const cx = Math.min(Math.max(x, z.x + pad), z.x + z.w - pad);
    const cy = Math.min(Math.max(y, z.y + pad), z.y + z.h - pad);
    return {
      u: (cx - z.x) / z.w,
      v: (cy - z.y) / z.h,
    };
  }

  function cloneData(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function createInteractiveObjects() {
    const stylusStart = zonePoint(ZONES.miniTable, TUTORIAL.startUV);
    const wallPts = BLUEPRINT_SHAPE.map((uv) => zonePoint(ZONES.giantWall, uv));
    const wallTarget = zonePoint(ZONES.giantWall, TUTORIAL.targetUV);

    const defs = [
      {
        id: "stylus",
        label: "Stylus",
        position: { x: stylusStart.x, y: stylusStart.y },
        shape: { kind: "circle", r: 10 },
        state: "idle",
        uv: { u: TUTORIAL.startUV.u, v: TUTORIAL.startUV.v },
      },
      {
        id: "linkageScale",
        label: "Rigging Scale",
        position: { x: ZONES.riggingDeck.x + 150, y: ZONES.riggingDeck.y + 190 },
        shape: { kind: "circle", r: 12 },
        state: "idle",
        scaleFactor: 1.0,
      },
      {
        id: "mirrorSwitch",
        label: "Deck Switch",
        position: { x: 556, y: 124 },
        shape: { kind: "rect", w: 32, h: 36 },
        state: "idle",
        toggled: false,
      },
      {
        id: "mirrorPanel",
        label: "Mirror Panel",
        position: { x: 608, y: 154 },
        shape: { kind: "rect", w: 14, h: 54 },
        state: "idle",
        angleDeg: 0,
      },
      {
        id: "blueprintTarget",
        label: "Bulkhead Crest",
        position: { x: wallTarget.x, y: wallTarget.y },
        shape: { kind: "polygon", points: wallPts },
        state: "idle",
        traceProgress: 0,
      },
      {
        id: "cannonBallast",
        label: "Cannon Ballast",
        position: { x: 356, y: 465 },
        shape: { kind: "circle", r: 13 },
        state: "idle",
        vx: 0,
        active: false,
      },
    ];

    const map = {};
    for (const def of defs) {
      const resetSnapshot = {
        position: cloneData(def.position),
        shape: cloneData(def.shape),
        state: def.state,
      };
      if (def.uv !== undefined) resetSnapshot.uv = cloneData(def.uv);
      if (def.scaleFactor !== undefined) resetSnapshot.scaleFactor = def.scaleFactor;
      if (def.toggled !== undefined) resetSnapshot.toggled = def.toggled;
      if (def.angleDeg !== undefined) resetSnapshot.angleDeg = def.angleDeg;
      if (def.traceProgress !== undefined) resetSnapshot.traceProgress = def.traceProgress;
      if (def.vx !== undefined) resetSnapshot.vx = def.vx;
      if (def.active !== undefined) resetSnapshot.active = def.active;

      map[def.id] = {
        ...def,
        resetValue: resetSnapshot,
      };
    }
    return map;
  }

  const state = {
    time: 0,
    lastTimestamp: 0,
    rafId: 0,
    dpr: 1,
    displayWidth: CONFIG.logicalWidth,
    displayHeight: CONFIG.logicalHeight,
    currentLevel: 1,
    mirrorAngleDeg: 0,
    traceProgress: 0,
    switchCount: 0,
    retryCount: 0,
    selectedObjectId: null,
    draggingStylus: false,
    objects: createInteractiveObjects(),
    input: {
      heldKeys: new Set(),
      lastAction: null,
      blurCount: 0,
    },
    tutorial: {
      aligned: false,
      hintDismissed: false,
      successPulse: 0,
    },
    level1: {
      activeCheckpointIndex: 0,
      checkpoints: createLevelCheckpoints(1),
      projectedUV: scaleAroundPivotUV(TUTORIAL.startUV, 1.0),
      projectedWallPos: zonePoint(ZONES.giantWall, TUTORIAL.startUV),
      currentDeviationPx: 0,
      creditCount: 0,
      creditedIds: new Set(),
      score: 0,
      elapsedSec: 0,
      hudFrozen: false,
      completed: false,
      failed: false,
      resultStatus: "active", // "active" | "won" | "failed"
      resultReason: "",
      resultCount: 0,
    },
    hazardCycle: {
      phase: "recovery", // "recovery" | "warning" | "active"
      phaseElapsed: 0,
      cycleCount: 0,
    },
    feedback: {
      animStylusUV: cloneData(TUTORIAL.startUV),
      animNibPos: zonePoint(ZONES.giantWall, TUTORIAL.startUV),
      animMirrorDeg: 0,
      successTimer: 0,
      successPos: null,
      invalidTimer: 0,
      invalidPos: null,
      invalidReason: "",
      lastCueKind: "none",
    },
    audio: {
      ctx: null,
      unlocked: false,
      enabled: true,
      cueLog: [],
    },
    pointer: {
      clientX: 0,
      clientY: 0,
      x: 0,
      y: 0,
      rawX: 0,
      rawY: 0,
      inside: false,
      isDown: false,
      activeCorner: null,
    },
    bubbles: [],
    silt: [],
    frameCount: 0,
  };

  function resetInteractiveObjects(levelOverride) {
    const levelId = levelOverride || state.currentLevel || 1;
    const levelCfg = LEVELS[levelId] || LEVELS[1];
    state.currentLevel = levelCfg.id;

    for (const obj of Object.values(state.objects)) {
      const rv = obj.resetValue;
      obj.position = cloneData(rv.position);
      obj.shape = cloneData(rv.shape);
      obj.state = rv.state;
      if (rv.uv !== undefined) obj.uv = cloneData(rv.uv);
      if (rv.scaleFactor !== undefined) obj.scaleFactor = rv.scaleFactor;
      if (rv.toggled !== undefined) obj.toggled = rv.toggled;
      if (rv.angleDeg !== undefined) obj.angleDeg = rv.angleDeg;
      if (rv.traceProgress !== undefined) obj.traceProgress = rv.traceProgress;
      if (rv.vx !== undefined) obj.vx = rv.vx;
      if (rv.active !== undefined) obj.active = rv.active;
    }

    // Apply level-specific opening start & hazard flags
    state.objects.stylus.uv = cloneData(levelCfg.startUV);
    state.objects.stylus.position = zonePoint(ZONES.miniTable, levelCfg.startUV);
    state.objects.cannonBallast.active = levelCfg.ballastActive;
    state.objects.cannonBallast.vx = levelCfg.ballastActive ? LEVEL2_CONSTRAINTS.ballastCycleSpeedPx : 0;

    state.selectedObjectId = null;
    state.draggingStylus = false;
    state.mirrorAngleDeg = state.objects.mirrorPanel.angleDeg;
    state.traceProgress = state.objects.blueprintTarget.traceProgress;
    state.switchCount = 0;
    state.tutorial.aligned = false;
    state.tutorial.hintDismissed = levelCfg.id !== 1;
    state.tutorial.successPulse = 0;
    state.level1.activeCheckpointIndex = 0;
    state.level1.checkpoints = createLevelCheckpoints(levelCfg.id);
    state.level1.projectedUV = scaleAroundPivotUV(levelCfg.startUV, 1.0);
    state.level1.projectedWallPos = zonePoint(ZONES.giantWall, levelCfg.startUV);
    state.level1.currentDeviationPx = 0;
    state.level1.creditCount = 0;
    state.level1.creditedIds = new Set();
    state.level1.score = 0;
    state.level1.elapsedSec = 0;
    state.level1.hudFrozen = false;
    state.level1.completed = false;
    state.level1.failed = false;
    state.level1.resultStatus = "active";
    state.level1.resultReason = "";
    state.level1.resultCount = 0;
    state.hazardCycle.phase = "recovery";
    state.hazardCycle.phaseElapsed = 0;
    state.hazardCycle.cycleCount = 0;
    state.feedback.animStylusUV = cloneData(levelCfg.startUV);
    state.feedback.animNibPos = zonePoint(ZONES.giantWall, levelCfg.startUV);
    state.feedback.animMirrorDeg = state.mirrorAngleDeg;
    state.feedback.successTimer = 0;
    state.feedback.successPos = null;
    state.feedback.invalidTimer = 0;
    state.feedback.invalidPos = null;
    state.feedback.invalidReason = "";
    state.feedback.lastCueKind = "none";
  }

  function loadLevel(levelId) {
    clearHeldInput();
    resetInteractiveObjects(levelId);
    state.bubbles = seedBubbles(22);
    if (hud.status) {
      hud.status.textContent = `${CONFIG.logicalWidth}×${CONFIG.logicalHeight} → ${state.displayWidth}×${state.displayHeight}px`;
    }
    updateHud();
    console.info(`[${CONFIG.id}] Loaded Level ${state.currentLevel}: ${LEVELS[state.currentLevel].name}`);
  }

  function snapshotObjectsState() {
    const out = {};
    for (const [id, obj] of Object.entries(state.objects)) {
      out[id] = {
        position: cloneData(obj.position),
        shape: cloneData(obj.shape),
        state: obj.state,
        uv: obj.uv ? cloneData(obj.uv) : undefined,
        scaleFactor: obj.scaleFactor,
        toggled: obj.toggled,
        angleDeg: obj.angleDeg,
        traceProgress: obj.traceProgress,
        vx: obj.vx,
        active: obj.active,
      };
    }
    return out;
  }

  const OPENING_SNAPSHOT = snapshotObjectsState();

  function selectObject(targetId) {
    state.selectedObjectId = targetId;
    for (const [id, obj] of Object.entries(state.objects)) {
      if (obj.state === "completed") {
        continue;
      }
      obj.state = id === targetId ? "selected" : "idle";
    }
  }

  function hitTestObject(obj, x, y) {
    const { position, shape } = obj;
    if (shape.kind === "circle") {
      return Math.hypot(x - position.x, y - position.y) <= shape.r;
    }
    if (shape.kind === "rect") {
      const hw = shape.w / 2;
      const hh = shape.h / 2;
      return (
        x >= position.x - hw &&
        x <= position.x + hw &&
        y >= position.y - hh &&
        y <= position.y + hh
      );
    }
    if (shape.kind === "polygon") {
      const xs = shape.points.map((p) => p.x);
      const ys = shape.points.map((p) => p.y);
      return (
        x >= Math.min(...xs) &&
        x <= Math.max(...xs) &&
        y >= Math.min(...ys) &&
        y <= Math.max(...ys)
      );
    }
    return false;
  }

  function seedBubbles(count) {
    const list = [];
    for (let i = 0; i < count; i += 1) {
      list.push({
        x: Math.random() * CONFIG.logicalWidth,
        y: Math.random() * CONFIG.logicalHeight,
        r: 1.0 + Math.random() * 2.8,
        speed: 10 + Math.random() * 18,
        swayAmp: 4 + Math.random() * 8,
        swayFreq: 0.6 + Math.random() * 1.2,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.05 + Math.random() * 0.14,
      });
    }
    return list;
  }

  function seedSilt(count) {
    const list = [];
    for (let i = 0; i < count; i += 1) {
      list.push({
        x: Math.random() * CONFIG.logicalWidth,
        y: 52 + Math.random() * (CONFIG.logicalHeight - 110),
        r: 0.8 + Math.random() * 1.4,
        driftX: 3 + Math.random() * 5,
        alpha: 0.04 + Math.random() * 0.1,
      });
    }
    return list;
  }

  /**
   * Maps viewport client coordinates through a canvas bounding rectangle
   * into the 960x540 logical playfield space.
   */
  function clientToLogical(clientX, clientY, rectOverride) {
    const rect = rectOverride || (canvas ? canvas.getBoundingClientRect() : null);
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return { x: 0, y: 0, rawX: 0, rawY: 0, inBounds: false };
    }

    const scaleX = CONFIG.logicalWidth / rect.width;
    const scaleY = CONFIG.logicalHeight / rect.height;
    const rawX = (clientX - rect.left) * scaleX;
    const rawY = (clientY - rect.top) * scaleY;
    const x = Math.min(Math.max(rawX, 0), CONFIG.logicalWidth);
    const y = Math.min(Math.max(rawY, 0), CONFIG.logicalHeight);
    const inBounds =
      rawX >= 0 &&
      rawX <= CONFIG.logicalWidth &&
      rawY >= 0 &&
      rawY <= CONFIG.logicalHeight;

    return { x, y, rawX, rawY, inBounds };
  }

  function findNearestCorner(x, y) {
    let best = null;
    let bestDist = CONFIG.cornerSnapPx;
    for (const c of LOGICAL_CORNERS) {
      const dist = Math.hypot(x - c.x, y - c.y);
      if (dist <= bestDist) {
        bestDist = dist;
        best = c.id;
      }
    }
    return best;
  }

  function fitCanvasToWindow() {
    if (!canvas || !ctx || !playfieldStage || !viewportFrame) {
      return;
    }

    const borderPx = 4;
    const availW = Math.max(240, playfieldStage.clientWidth - borderPx);
    const availH = Math.max(135, playfieldStage.clientHeight - borderPx);

    let targetW = availW;
    let targetH = targetW / CONFIG.aspectRatio;
    if (targetH > availH) {
      targetH = availH;
      targetW = targetH * CONFIG.aspectRatio;
    }

    const cssW = Math.floor(targetW);
    const cssH = Math.floor(targetH);
    viewportFrame.style.width = `${cssW + borderPx}px`;
    viewportFrame.style.height = `${cssH + borderPx}px`;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.dpr = dpr;
    state.displayWidth = cssW;
    state.displayHeight = cssH;

    canvas.width = Math.round(CONFIG.logicalWidth * dpr);
    canvas.height = Math.round(CONFIG.logicalHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (hud.status) {
      hud.status.textContent = `${CONFIG.logicalWidth}×${CONFIG.logicalHeight} → ${cssW}×${cssH}px`;
    }
  }

  function stateColors(objState) {
    const { palette } = CONFIG;
    if (objState === "completed") {
      return {
        ring: palette.completedGlow,
        fill: palette.blueprintGlow,
        badge: "DONE",
      };
    }
    if (objState === "selected") {
      return {
        ring: palette.selectedGlow,
        fill: palette.brassBright,
        badge: "SEL",
      };
    }
    return {
      ring: null,
      fill: palette.brass,
      badge: null,
    };
  }

  function drawStateRing(x, y, radius, objState) {
    const colors = stateColors(objState);
    if (!colors.ring) {
      return;
    }
    ctx.save();
    ctx.strokeStyle = colors.ring;
    ctx.lineWidth = objState === "completed" ? 2.6 : 2.2;
    if (objState === "selected") {
      ctx.setLineDash([4, 3]);
    }
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawBackground(time) {
    const { logicalWidth: W, logicalHeight: H, palette } = CONFIG;

    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, palette.waterTop);
    grad.addColorStop(0.5, palette.waterMid);
    grad.addColorStop(1, palette.waterBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.strokeStyle = "rgba(0, 0, 0, 0.28)";
    ctx.lineWidth = 1;
    for (let y = 64; y < H - 56; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    for (let x = 22; x < W; x += 116) {
      ctx.fillStyle = "rgba(17, 13, 10, 0.56)";
      ctx.fillRect(x, 42, 20, H - 94);
      ctx.fillStyle = "rgba(56, 40, 28, 0.22)";
      ctx.fillRect(x + 2, 42, 3, H - 94);
    }

    for (const ph of PORTHOLES) {
      const pGrad = ctx.createRadialGradient(ph.x - 4, ph.y - 4, 2, ph.x, ph.y, ph.r);
      pGrad.addColorStop(0, "rgba(72, 174, 182, 0.28)");
      pGrad.addColorStop(1, "rgba(8, 30, 44, 0.55)");
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(ph.x, ph.y, ph.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(92, 74, 48, 0.55)";
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    for (let i = 0; i < 4; i += 1) {
      const baseX = 115 + i * 215 + Math.sin(time * 0.28 + i * 1.4) * 16;
      const shaftGrad = ctx.createLinearGradient(baseX, 0, baseX + 95, H * 0.85);
      shaftGrad.addColorStop(0, "rgba(90, 205, 198, 0.06)");
      shaftGrad.addColorStop(1, "rgba(90, 205, 198, 0)");
      ctx.fillStyle = shaftGrad;
      ctx.beginPath();
      ctx.moveTo(baseX - 28, 0);
      ctx.lineTo(baseX + 46, 0);
      ctx.lineTo(baseX + 150, H * 0.88);
      ctx.lineTo(baseX + 20, H * 0.88);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = palette.bgRope;
    ctx.lineWidth = 2;
    for (const [x1, y1, x2, y2] of [
      [274, 44, 270, 148],
      [608, 44, 610, 118],
      [888, 44, 898, 128],
    ]) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo((x1 + x2) / 2 + Math.sin(time * 0.8 + x1) * 4, (y1 + y2) / 2, x2, y2);
      ctx.stroke();
    }

    ctx.fillStyle = palette.bgSeaweed;
    const frondBases = [14, 28, 934, 948];
    for (let i = 0; i < frondBases.length; i += 1) {
      const fx = frondBases[i];
      const sway = Math.sin(time * 0.9 + i * 1.2) * 8;
      ctx.beginPath();
      ctx.moveTo(fx - 5, H - 52);
      ctx.quadraticCurveTo(fx + sway, H - 110, fx + sway * 1.3, H - 165 - (i % 2) * 28);
      ctx.quadraticCurveTo(fx + sway + 7, H - 110, fx + 5, H - 52);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = palette.bgTimberDark;
    ctx.fillRect(0, 0, W, 38);
    ctx.fillRect(0, H - 52, W, 52);

    ctx.fillStyle = palette.bgTimber;
    ctx.fillRect(0, 38, W, 9);
    ctx.fillRect(0, H - 61, W, 9);

    ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
    ctx.lineWidth = 2;
    for (let x = 0; x < W; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, H - 61);
      ctx.lineTo(x, H);
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(160, 124, 64, 0.48)";
    for (let x = 24; x < W; x += 48) {
      ctx.beginPath();
      ctx.arc(x, 42.5, 1.8, 0, Math.PI * 2);
      ctx.arc(x, H - 56.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    const vig = ctx.createRadialGradient(W / 2, H / 2, 230, W / 2, H / 2, 620);
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, "rgba(2, 7, 12, 0.5)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  function drawAtmosphere() {
    ctx.save();
    for (const s of state.silt) {
      ctx.fillStyle = `rgba(182, 224, 224, ${s.alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const b of state.bubbles) {
      const swayX = Math.sin(state.time * b.swayFreq + b.phase) * b.swayAmp;
      ctx.strokeStyle = `rgba(140, 235, 228, ${b.alpha.toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(b.x + swayX, b.y, b.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCannonBallastObject() {
    const { palette } = CONFIG;
    const ballast = state.objects.cannonBallast;
    const { x, y } = ballast.position;
    const r = ballast.shape.r;
    const phase = ballast.active ? state.hazardCycle.phase : "idle";
    const sched = LEVEL2_CONSTRAINTS.hazardSchedule;

    ctx.save();
    ctx.fillStyle =
      phase === "active"
        ? "rgba(130, 28, 22, 0.55)"
        : phase === "warning"
          ? "rgba(135, 84, 18, 0.48)"
          : "rgba(8, 13, 18, 0.72)";
    ctx.fillRect(BALLAST_BAY.x, BALLAST_BAY.y, BALLAST_BAY.w, BALLAST_BAY.h);
    ctx.strokeStyle =
      phase === "active"
        ? "#ff6b5b"
        : phase === "warning"
          ? palette.selectedGlow
          : "rgba(90, 102, 114, 0.48)";
    ctx.lineWidth = phase === "idle" ? 1.5 : 2.2;
    ctx.strokeRect(BALLAST_BAY.x, BALLAST_BAY.y, BALLAST_BAY.w, BALLAST_BAY.h);

    ctx.strokeStyle = "rgba(104, 118, 130, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(BALLAST_BAY.x + 12, BALLAST_BAY.y + 11);
    ctx.lineTo(BALLAST_BAY.x + BALLAST_BAY.w - 12, BALLAST_BAY.y + 11);
    ctx.moveTo(BALLAST_BAY.x + 12, BALLAST_BAY.y + 23);
    ctx.lineTo(BALLAST_BAY.x + BALLAST_BAY.w - 12, BALLAST_BAY.y + 23);
    ctx.stroke();

    // Visible warning / active surge band across lower rigging deck
    if (ballast.active && (phase === "warning" || phase === "active")) {
      const pulse = 0.5 + 0.5 * Math.sin(state.time * 12);
      ctx.fillStyle =
        phase === "active"
          ? `rgba(255, 90, 72, ${(0.18 + pulse * 0.14).toFixed(2)})`
          : `rgba(255, 209, 102, ${(0.1 + pulse * 0.1).toFixed(2)})`;
      ctx.fillRect(
        ZONES.riggingDeck.x + 4,
        ZONES.riggingDeck.y + ZONES.riggingDeck.h - 46,
        ZONES.riggingDeck.w - 8,
        42
      );

      ctx.font = "700 10.5px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = phase === "active" ? "#ff8a7a" : palette.selectedGlow;
      const rem =
        phase === "warning"
          ? Math.max(0, sched.warningSec - state.hazardCycle.phaseElapsed).toFixed(1)
          : Math.max(0, sched.activeSec - state.hazardCycle.phaseElapsed).toFixed(1);
      ctx.fillText(
        phase === "active"
          ? `⚡ BALLAST SURGE ACTIVE (${rem}s) — HANDS OFF!`
          : `⚠ BALLAST SURGE IN ${rem}s`,
        ZONES.riggingDeck.x + ZONES.riggingDeck.w / 2,
        ZONES.riggingDeck.y + ZONES.riggingDeck.h - 24
      );
    }

    drawStateRing(x, y, r + 6, ballast.state);

    ctx.fillStyle =
      phase === "active"
        ? "#d94e3f"
        : phase === "warning"
          ? "#c98b32"
          : ballast.state === "selected"
            ? "#6b7986"
            : ballast.state === "completed"
              ? "#4b8b87"
              : palette.hazardDim;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = "rgba(215, 230, 240, 0.25)";
    ctx.beginPath();
    ctx.arc(x - 4, y - 4, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = "600 9.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle =
      phase === "active"
        ? "#ff8a7a"
        : phase === "warning"
          ? palette.selectedGlow
          : ballast.active
            ? palette.completedGlow
            : ballast.state === "selected"
              ? palette.selectedGlow
              : "rgba(148, 168, 180, 0.72)";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const statusLabel = !ballast.active
      ? `BALLAST · ${ballast.state.toUpperCase()}`
      : phase === "active"
        ? "BALLAST · SURGE ACTIVE"
        : phase === "warning"
          ? "BALLAST · WARNING"
          : "BALLAST · RECOVERY";
    ctx.fillText(
      statusLabel,
      BALLAST_BAY.x + BALLAST_BAY.w - 10,
      BALLAST_BAY.y + BALLAST_BAY.h / 2
    );
    ctx.restore();
  }

  function drawMirrorAndSwitchObjects() {
    const { palette } = CONFIG;
    const sw = state.objects.mirrorSwitch;
    const mp = state.objects.mirrorPanel;

    // 1) Deck toggle switch
    ctx.save();
    const sx = sw.position.x;
    const sy = sw.position.y;
    const hw = sw.shape.w / 2;
    const hh = sw.shape.h / 2;

    drawStateRing(sx, sy, 23, sw.state);

    ctx.fillStyle = "#162430";
    ctx.strokeStyle =
      sw.state === "selected"
        ? palette.selectedGlow
        : sw.state === "completed"
          ? palette.completedGlow
          : palette.brass;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(sx - hw, sy - hh, sw.shape.w, sw.shape.h, 6);
    ctx.fill();
    ctx.stroke();

    // Lever arm pivots up/down when toggled
    const leverY = sw.toggled ? sy - 8 : sy + 8;
    ctx.strokeStyle = palette.brassBright;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx, leverY);
    ctx.stroke();

    ctx.fillStyle = sw.toggled ? palette.completedGlow : palette.hazardGlow;
    ctx.beginPath();
    ctx.arc(sx, leverY, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = "700 8.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = palette.textLight;
    ctx.textAlign = "center";
    ctx.fillText("SWITCH", sx, sy - hh - 6);
    ctx.restore();

    // 2) Rotating 45° mirror panel
    ctx.save();
    const mx = mp.position.x;
    const my = mp.position.y;
    drawStateRing(mx, my, 30, mp.state);

    ctx.translate(mx, my);
    ctx.strokeStyle = "rgba(140, 162, 174, 0.3)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 25, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate((state.feedback.animMirrorDeg * Math.PI) / 180);
    ctx.fillStyle = mp.state === "completed" ? "#7bece0" : "#5696ad";
    ctx.strokeStyle =
      mp.state === "selected"
        ? palette.selectedGlow
        : mp.state === "completed"
          ? palette.completedGlow
          : palette.brass;
    ctx.lineWidth = 2;
    ctx.fillRect(-mp.shape.w / 2, -mp.shape.h / 2, mp.shape.w, mp.shape.h);
    ctx.strokeRect(-mp.shape.w / 2, -mp.shape.h / 2, mp.shape.w, mp.shape.h);
    ctx.restore();

    ctx.save();
    ctx.font = "600 8.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = mp.state === "selected" ? palette.selectedGlow : palette.textMuted;
    ctx.textAlign = "center";
    ctx.fillText(`${mp.angleDeg}°`, mx, my + 38);
    ctx.restore();
  }

  function drawBlueprintPanel(zone, gridStep, subtitle, highlighted) {
    const { palette } = CONFIG;

    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(zone.x + 5, zone.y + 6, zone.w, zone.h);

    ctx.fillStyle = palette.blueprintBg;
    ctx.fillRect(zone.x, zone.y, zone.w, zone.h);

    ctx.strokeStyle = palette.blueprintGrid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = zone.x + gridStep; x < zone.x + zone.w; x += gridStep) {
      ctx.moveTo(x, zone.y);
      ctx.lineTo(x, zone.y + zone.h);
    }
    for (let y = zone.y + gridStep; y < zone.y + zone.h; y += gridStep) {
      ctx.moveTo(zone.x, y);
      ctx.lineTo(zone.x + zone.w, y);
    }
    ctx.stroke();

    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 5;
    ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);

    ctx.strokeStyle = highlighted ? palette.blueprintLine : palette.brass;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);

    ctx.fillStyle = palette.brassBright;
    const b = 9;
    for (const [cx, cy] of [
      [zone.x, zone.y],
      [zone.x + zone.w - b, zone.y],
      [zone.x, zone.y + zone.h - b],
      [zone.x + zone.w - b, zone.y + zone.h - b],
    ]) {
      ctx.fillRect(cx, cy, b, b);
    }

    ctx.font = "700 10.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = palette.brassBright;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(zone.label, zone.x + zone.w / 2, zone.y - 8);

    if (subtitle) {
      ctx.font = "500 10px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = palette.textMuted;
      ctx.fillText(subtitle, zone.x + zone.w / 2, zone.y + zone.h + 15);
    }
    ctx.restore();
  }

  function drawBlueprintShape(zone, strokeWidth, glowProgress, targetObjState) {
    const { palette } = CONFIG;
    const levelCfg = LEVELS[state.currentLevel] || LEVELS[1];

    if (levelCfg.splitLanes) {
      // Level 2 split-lane dual-target layout with active mirror lane highlight
      const activeLane = levelCfg.constraints
        ? levelCfg.constraints.getActiveLane(state.mirrorAngleDeg)
        : "upper";
      const midY = zone.y + zone.h / 2;
      ctx.save();

      if (zone === ZONES.giantWall) {
        ctx.fillStyle = "rgba(78, 240, 200, 0.08)";
        if (activeLane === "upper") {
          ctx.fillRect(zone.x + 2, zone.y + 2, zone.w - 4, zone.h / 2 - 3);
        } else {
          ctx.fillRect(zone.x + 2, midY + 1, zone.w - 4, zone.h / 2 - 3);
        }
      }

      ctx.strokeStyle = palette.brass;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(zone.x, midY);
      ctx.lineTo(zone.x + zone.w, midY);
      ctx.stroke();

      ctx.font = "700 9.5px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillStyle = activeLane === "upper" ? palette.completedGlow : "rgba(105, 239, 224, 0.45)";
      ctx.fillText(
        activeLane === "upper" ? "UPPER LANE · BEAM ACTIVE" : "UPPER LANE · BLOCKED",
        zone.x + 10,
        zone.y + 16
      );
      ctx.fillStyle = activeLane === "lower" ? palette.completedGlow : "rgba(105, 239, 224, 0.45)";
      ctx.fillText(
        activeLane === "lower" ? "LOWER LANE · BEAM ACTIVE" : "LOWER LANE · BLOCKED",
        zone.x + 10,
        midY + 16
      );

      const upperA = zonePoint(zone, { u: 0.25, v: 0.25 });
      const upperB = zonePoint(zone, { u: 0.75, v: 0.25 });
      const lowerA = zonePoint(zone, { u: 0.25, v: 0.75 });
      const lowerB = zonePoint(zone, { u: 0.75, v: 0.75 });

      ctx.strokeStyle = targetObjState === "completed" ? palette.completedGlow : palette.blueprintLine;
      ctx.lineWidth = strokeWidth;
      ctx.setLineDash(glowProgress >= 1 ? [] : [6, 5]);
      ctx.beginPath();
      ctx.moveTo(upperA.x, upperA.y);
      ctx.lineTo(upperB.x, upperB.y);
      ctx.moveTo(lowerA.x, lowerA.y);
      ctx.lineTo(lowerB.x, lowerB.y);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const pts = BLUEPRINT_SHAPE.map((uv) => zonePoint(zone, uv));

    ctx.save();
    ctx.strokeStyle =
      targetObjState === "completed"
        ? palette.completedGlow
        : targetObjState === "selected"
          ? palette.selectedGlow
          : palette.blueprintLine;
    ctx.lineWidth = strokeWidth;
    ctx.setLineDash(glowProgress >= 1 ? [] : [6, 5]);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    if (glowProgress > 0) {
      ctx.strokeStyle = palette.brassBright;
      ctx.lineWidth = strokeWidth + 1.5;
      ctx.lineCap = "round";
      ctx.shadowColor = palette.blueprintLine;
      ctx.shadowBlur = glowProgress >= 1 ? 14 : 7;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(
        pts[0].x + (pts[1].x - pts[0].x) * glowProgress,
        pts[0].y + (pts[1].y - pts[0].y) * glowProgress
      );
      if (glowProgress >= 1) {
        ctx.lineTo(pts[2].x, pts[2].y);
        ctx.closePath();
      }
      ctx.stroke();
    }

    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(105, 239, 224, 0.35)";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(pts[1].x, pts[1].y);
    ctx.lineTo((pts[0].x + pts[2].x) / 2, pts[0].y);
    ctx.stroke();
    ctx.restore();
  }

  function solveTwoLinkElbow(a, b, len1, len2, flip) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const rawDist = Math.hypot(dx, dy);
    const maxDist = Math.max(0.001, len1 + len2 - 2);
    const minDist = Math.abs(len1 - len2) + 2;
    const d = Math.min(Math.max(rawDist, minDist), maxDist);

    const cosA = (len1 * len1 + d * d - len2 * len2) / (2 * len1 * d);
    const clampedCos = Math.min(Math.max(cosA, -1), 1);
    const baseAngle = Math.atan2(dy, dx);
    const offset = Math.acos(clampedCos) * (flip ? -1 : 1);

    return {
      x: a.x + Math.cos(baseAngle + offset) * len1,
      y: a.y + Math.sin(baseAngle + offset) * len1,
    };
  }

  function drawBrassArm(p1, p2, width) {
    const { palette } = CONFIG;
    ctx.save();
    ctx.lineCap = "round";

    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = width + 4;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    ctx.strokeStyle = palette.brass;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    ctx.strokeStyle = palette.brassBright;
    ctx.lineWidth = Math.max(1.4, width * 0.25);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y - 1);
    ctx.lineTo(p2.x, p2.y - 1);
    ctx.stroke();
    ctx.restore();
  }

  function drawPivotPin(pt, radius, activeColor) {
    const { palette } = CONFIG;
    ctx.save();
    ctx.fillStyle = palette.outline;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius + 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = activeColor || palette.brassBright;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = palette.copper;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(2, radius * 0.42), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawRiggingAndPantograph() {
    const { palette } = CONFIG;
    const { miniTable, riggingDeck, giantWall } = ZONES;
    const stylus = state.objects.stylus;
    const scalePin = state.objects.linkageScale;

    ctx.save();
    ctx.fillStyle = "rgba(5, 14, 22, 0.56)";
    ctx.fillRect(riggingDeck.x, riggingDeck.y, riggingDeck.w, riggingDeck.h);
    ctx.strokeStyle = "rgba(212, 162, 77, 0.28)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(riggingDeck.x, riggingDeck.y, riggingDeck.w, riggingDeck.h);
    ctx.setLineDash([]);

    ctx.font = "700 10.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = palette.brassBright;
    ctx.textAlign = "center";
    ctx.fillText(riggingDeck.label, riggingDeck.x + riggingDeck.w / 2, riggingDeck.y - 8);
    ctx.restore();

    const miniStylus = zonePoint(miniTable, state.feedback.animStylusUV);
    const wallNib = state.feedback.animNibPos;

    const anchor = { x: riggingDeck.x + 56, y: riggingDeck.y + 300 };
    const inputPin = {
      x: riggingDeck.x + 68 + state.feedback.animStylusUV.u * 78,
      y: riggingDeck.y + 112 + state.feedback.animStylusUV.v * 165,
    };
    const outputPin = {
      x: riggingDeck.x + 190 + state.feedback.animStylusUV.u * 88 * scalePin.scaleFactor * 0.75,
      y: riggingDeck.y + 72 + state.feedback.animStylusUV.v * 195,
    };
    const elbowA = solveTwoLinkElbow(anchor, inputPin, 128, 128, true);
    const elbowB = solveTwoLinkElbow(inputPin, outputPin, 108, 108, false);

    // Sync linkageScale interactive object position to elbowB/collar center
    scalePin.position.x = (inputPin.x + outputPin.x) / 2;
    scalePin.position.y = (inputPin.y + outputPin.y) / 2;

    ctx.save();
    ctx.strokeStyle = state.tutorial.aligned
      ? "rgba(184, 255, 246, 0.85)"
      : "rgba(105, 239, 224, 0.55)";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(miniStylus.x, miniStylus.y);
    ctx.lineTo(inputPin.x, inputPin.y);
    ctx.moveTo(outputPin.x, outputPin.y);
    ctx.lineTo(wallNib.x, wallNib.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    drawBrassArm(anchor, elbowA, 8);
    drawBrassArm(elbowA, inputPin, 7);
    drawBrassArm(inputPin, elbowB, 7);
    drawBrassArm(elbowB, outputPin, 7);

    drawPivotPin(anchor, 6.5, palette.brassBright);
    drawPivotPin(elbowA, 5.5, palette.brassBright);
    drawPivotPin(inputPin, 6.5, palette.blueprintLine);
    drawPivotPin(elbowB, 5.5, palette.brassBright);
    drawPivotPin(outputPin, 6.5, palette.blueprintGlow);

    // Interactive linkageScale collar handle with distinct idle/selected/completed ring
    drawStateRing(scalePin.position.x, scalePin.position.y, scalePin.shape.r + 5, scalePin.state);
    drawPivotPin(
      scalePin.position,
      8,
      scalePin.state === "completed"
        ? palette.completedGlow
        : scalePin.state === "selected"
          ? palette.selectedGlow
          : palette.brassBright
    );
    ctx.save();
    ctx.font = "700 9px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = scalePin.state === "selected" ? palette.selectedGlow : palette.textMuted;
    ctx.textAlign = "center";
    ctx.fillText(
      `SCALE ${scalePin.scaleFactor.toFixed(1)}x`,
      scalePin.position.x,
      scalePin.position.y + 22
    );
    ctx.restore();
  }

  function drawInteractiveNodes(time) {
    const { palette } = CONFIG;
    const { miniTable, giantWall } = ZONES;
    const stylus = state.objects.stylus;
    const targetObj = state.objects.blueprintTarget;
    const miniStart = zonePoint(miniTable, TUTORIAL.startUV);
    const miniTarget = zonePoint(miniTable, TUTORIAL.targetUV);
    const miniStylus = zonePoint(miniTable, state.feedback.animStylusUV);
    const shakeX =
      state.feedback.invalidTimer > 0
        ? Math.sin(time * 52) * 4 * state.feedback.invalidTimer
        : 0;
    const wallNib = {
      x: state.feedback.animNibPos.x + shakeX,
      y: state.feedback.animNibPos.y,
    };
    const miniPivot = zonePoint(miniTable, CONFIG.fixedPivotUV);
    const wallPivot = zonePoint(giantWall, CONFIG.fixedPivotUV);

    // Fixed pivot crosshairs on both miniature table & giant wall
    ctx.save();
    ctx.strokeStyle = "rgba(212, 162, 77, 0.45)";
    ctx.lineWidth = 1.25;
    for (const pv of [miniPivot, wallPivot]) {
      ctx.beginPath();
      ctx.arc(pv.x, pv.y, 5, 0, Math.PI * 2);
      ctx.moveTo(pv.x - 9, pv.y);
      ctx.lineTo(pv.x + 9, pv.y);
      ctx.moveTo(pv.x, pv.y - 9);
      ctx.lineTo(pv.x, pv.y + 9);
      ctx.stroke();
    }
    ctx.restore();

    // Wall checkpoints & deviation readout
    ctx.save();
    for (let i = 0; i < state.level1.checkpoints.length; i += 1) {
      const cp = state.level1.checkpoints[i];
      const isNext = !cp.cleared && i === state.level1.activeCheckpointIndex;
      ctx.fillStyle = cp.cleared
        ? palette.completedGlow
        : isNext
          ? palette.selectedGlow
          : "rgba(105, 239, 224, 0.45)";
      ctx.strokeStyle = palette.outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cp.wallPos.x, cp.wallPos.y, cp.cleared ? 7 : isNext ? 8 : 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (isNext) {
        ctx.strokeStyle = palette.selectedGlow;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cp.wallPos.x, cp.wallPos.y, 13 + Math.sin(time * 4) * 3, 0, Math.PI * 2);
        ctx.stroke();

        // Deviation line between projected nib and active checkpoint
        const tol = (LEVELS[state.currentLevel] || LEVELS[1]).checkpointTolerancePx || CONFIG.checkpointTolerancePx;
        ctx.strokeStyle =
          state.level1.currentDeviationPx <= tol
            ? palette.completedGlow
            : palette.hazardGlow;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(wallNib.x, wallNib.y);
        ctx.lineTo(cp.wallPos.x, cp.wallPos.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();

    const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);
    ctx.save();
    if (!state.tutorial.aligned) {
      ctx.strokeStyle = `rgba(250, 224, 158, ${(0.45 + pulse * 0.4).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(miniStart.x, miniStart.y);
      ctx.lineTo(miniTarget.x, miniTarget.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = `rgba(105, 239, 224, ${(0.35 + pulse * 0.55).toFixed(2)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(miniTarget.x, miniTarget.y, 12 + pulse * 7, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Target apex jewel on miniature draft
    ctx.fillStyle = state.tutorial.aligned ? palette.completedGlow : palette.brassBright;
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(miniTarget.x, miniTarget.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Projected nib & target state ring on giant bulkhead wall
    drawStateRing(targetObj.position.x, targetObj.position.y, 16, targetObj.state);
    ctx.shadowColor = palette.blueprintLine;
    ctx.shadowBlur = targetObj.state === "completed" ? 18 : 10;
    ctx.fillStyle = targetObj.state === "completed" ? palette.completedGlow : palette.ivory;
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(wallNib.x, wallNib.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Stylus handle with distinct idle / selected / completed ring
    drawStateRing(miniStylus.x, miniStylus.y, stylus.shape.r + 5, stylus.state);
    ctx.fillStyle = palette.ivory;
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(miniStylus.x, miniStylus.y, stylus.shape.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle =
      stylus.state === "completed"
        ? palette.completedGlow
        : stylus.state === "selected"
          ? palette.selectedGlow
          : palette.hazardGlow;
    ctx.beginPath();
    ctx.arc(miniStylus.x, miniStylus.y, 4.5, 0, Math.PI * 2);
    ctx.fill();

    if (!state.tutorial.hintDismissed) {
      const hintText = "Drag stylus to apex ▲";
      ctx.font = "700 10.5px 'Segoe UI', system-ui, sans-serif";
      const tw = ctx.measureText(hintText).width;
      const bw = tw + 16;
      const bh = 22;
      const bx = miniTable.x + (miniTable.w - bw) / 2;
      const by = miniTarget.y - 38 + Math.sin(time * 3.5) * 2.5;

      ctx.fillStyle = palette.hintBg;
      ctx.strokeStyle = palette.brassBright;
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 999);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = palette.brassBright;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(hintText, bx + bw / 2, by + bh / 2 + 0.5);
    }

    if (state.tutorial.successPulse > 0) {
      const r = 14 + (1 - state.tutorial.successPulse) * 42;
      ctx.strokeStyle = `rgba(184, 255, 246, ${state.tutorial.successPulse.toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(wallNib.x, wallNib.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Clear success outline on checkpoint clear
    if (state.feedback.successTimer > 0 && state.feedback.successPos) {
      const sp = state.feedback.successPos;
      const t = state.feedback.successTimer;
      const r = 12 + (1 - t) * 26;
      ctx.strokeStyle = `rgba(78, 240, 200, ${t.toFixed(2)})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(250, 224, 158, ${t.toFixed(2)})`;
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r + 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Distinct invalid-action cue (crimson cross-ring + label)
    if (state.feedback.invalidTimer > 0 && state.feedback.invalidPos) {
      const ip = state.feedback.invalidPos;
      const t = state.feedback.invalidTimer;
      ctx.strokeStyle = `rgba(255, 95, 82, ${t.toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ip.x, ip.y, 16 + (1 - t) * 10, 0, Math.PI * 2);
      ctx.moveTo(ip.x - 9, ip.y - 9);
      ctx.lineTo(ip.x + 9, ip.y + 9);
      ctx.moveTo(ip.x + 9, ip.y - 9);
      ctx.lineTo(ip.x - 9, ip.y + 9);
      ctx.stroke();

      if (state.feedback.invalidReason) {
        ctx.font = "700 10px 'Segoe UI', system-ui, sans-serif";
        ctx.fillStyle = `rgba(255, 138, 122, ${t.toFixed(2)})`;
        ctx.textAlign = "center";
        ctx.fillText(state.feedback.invalidReason, ip.x, ip.y - 22);
      }
    }
    ctx.restore();
  }

  function drawCornerCalibration() {
    const { palette } = CONFIG;
    const arm = 14;

    ctx.save();
    for (const c of LOGICAL_CORNERS) {
      const active = state.pointer.inside && state.pointer.activeCorner === c.id;
      const sx = c.x === 0 ? 1 : -1;
      const sy = c.y === 0 ? 1 : -1;

      ctx.strokeStyle = active ? palette.hazardGlow : "rgba(105, 239, 224, 0.36)";
      ctx.lineWidth = active ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(c.x + sx * 1, c.y + sy * arm);
      ctx.lineTo(c.x + sx * 1, c.y + sy * 1);
      ctx.lineTo(c.x + sx * arm, c.y + sy * 1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPointerReticle() {
    if (!state.pointer.inside || state.draggingStylus) {
      return;
    }
    const { x, y, activeCorner } = state.pointer;
    const color = activeCorner ? CONFIG.palette.hazardGlow : "rgba(105, 239, 224, 0.72)";

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(x, y, 5.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function completeTutorialAlignment() {
    if (state.level1.completed) {
      return;
    }
    // Snap to the next uncleared checkpoint
    const nextIdx = state.level1.checkpoints.findIndex((cp) => !cp.cleared);
    if (nextIdx !== -1) {
      const targetCP = state.level1.checkpoints[nextIdx];
      state.objects.stylus.uv = { u: targetCP.uv.u, v: targetCP.uv.v };
      state.objects.stylus.position = zonePoint(ZONES.miniTable, targetCP.uv);
      state.objects.linkageScale.scaleFactor = 1.0;
    }
    evaluateLevel1Mechanics();
  }

  const AUDIO_CUES = {
    valid: {
      type: "triangle",
      notes: [523.25, 659.25],
      stepSec: 0.055,
      durationSec: 0.09,
      gain: 0.14,
    },
    warning: {
      type: "sawtooth",
      notes: [220, 185],
      stepSec: 0.09,
      durationSec: 0.12,
      gain: 0.1,
    },
    completion: {
      type: "sine",
      notes: [523.25, 659.25, 783.99, 1046.5],
      stepSec: 0.075,
      durationSec: 0.18,
      gain: 0.16,
    },
  };

  function unlockAudio() {
    if (state.audio.unlocked) {
      if (state.audio.ctx && state.audio.ctx.state === "suspended" && state.audio.ctx.resume) {
        state.audio.ctx.resume();
      }
      return true;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return false;
    }
    state.audio.ctx = new AudioCtx();
    if (state.audio.ctx.state === "suspended" && state.audio.ctx.resume) {
      state.audio.ctx.resume();
    }
    state.audio.unlocked = true;
    return true;
  }

  function playSoundCue(kind) {
    const spec = AUDIO_CUES[kind];
    if (!spec || !state.audio.enabled || !state.audio.unlocked || !state.audio.ctx) {
      return false;
    }
    const audioCtx = state.audio.ctx;
    const now = audioCtx.currentTime || 0;

    for (let i = 0; i < spec.notes.length; i += 1) {
      const osc = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      const start = now + i * spec.stepSec;
      const end = start + spec.durationSec;

      osc.type = spec.type;
      osc.frequency.setValueAtTime(spec.notes[i], start);

      gainNode.gain.setValueAtTime(0.0001, start);
      gainNode.gain.exponentialRampToValueAtTime(spec.gain, start + 0.015);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      osc.start(start);
      osc.stop(end + 0.01);
    }

    state.audio.cueLog.push({
      kind,
      type: spec.type,
      notes: spec.notes.slice(),
      time: Number(state.time.toFixed(2)),
    });
    if (state.audio.cueLog.length > 24) {
      state.audio.cueLog.shift();
    }
    return true;
  }

  function triggerSuccessFeedback(pos) {
    state.feedback.successTimer = 1.0;
    state.feedback.successPos = { x: pos.x, y: pos.y };
    state.feedback.lastCueKind = "success";
    playSoundCue("valid");
  }

  function triggerInvalidFeedback(pos, reason) {
    state.feedback.invalidTimer = 1.0;
    state.feedback.invalidPos = { x: pos.x, y: pos.y };
    state.feedback.invalidReason = reason;
    state.feedback.lastCueKind = "invalid";
    playSoundCue("warning");
  }

  function resolveLevelResult(status, reason) {
    if (state.level1.resultStatus !== "active") {
      return false;
    }
    state.level1.resultStatus = status;
    state.level1.resultReason = reason;
    state.level1.resultCount += 1;
    state.level1.hudFrozen = true;
    state.draggingStylus = false;
    state.input.heldKeys.clear();

    if (status === "won") {
      state.level1.completed = true;
      state.tutorial.aligned = true;
      state.tutorial.hintDismissed = true;
      state.tutorial.successPulse = 1;
      state.objects.stylus.state = "completed";
      state.objects.blueprintTarget.state = "completed";
      playSoundCue("completion");
    } else {
      state.level1.failed = true;
      playSoundCue("warning");
    }
    return true;
  }

  function checkVictoryConditions(levelCfg, projectedUV, clearedCount) {
    const scaleFactor = state.objects.linkageScale.scaleFactor;
    const allCheckpointsCleared = clearedCount === state.level1.checkpoints.length;
    const validScale = Math.abs(scaleFactor - levelCfg.requiredScaleFactor) < 1e-6;
    const withinTime =
      !levelCfg.timeLimitSec || state.level1.elapsedSec < levelCfg.timeLimitSec;
    const withinBounds =
      projectedUV.u >= 0 &&
      projectedUV.u <= 1 &&
      projectedUV.v >= 0 &&
      projectedUV.v <= 1;
    const dualLaneSwitched =
      !levelCfg.splitLanes ||
      (state.switchCount > 0 &&
        state.level1.checkpoints.some((cp) => cp.lane === "upper" && cp.cleared) &&
        state.level1.checkpoints.some((cp) => cp.lane === "lower" && cp.cleared));

    return {
      allMet:
        state.level1.resultStatus === "active" &&
        allCheckpointsCleared &&
        validScale &&
        withinTime &&
        withinBounds &&
        dualLaneSwitched,
      conditions: {
        allCheckpointsCleared,
        validScale,
        withinTime,
        withinBounds,
        dualLaneSwitched,
      },
    };
  }

  function evaluateLevel1Mechanics() {
    if (state.level1.resultStatus !== "active") {
      return;
    }
    const levelCfg = LEVELS[state.currentLevel] || LEVELS[1];
    const stylus = state.objects.stylus;
    const scaleFactor = state.objects.linkageScale.scaleFactor;
    const projectedUV = scaleAroundPivotUV(stylus.uv, scaleFactor);
    const wallPos = zonePoint(ZONES.giantWall, projectedUV);

    state.level1.projectedUV = projectedUV;
    state.level1.projectedWallPos = wallPos;

    // Exact logical state check: linkage scale must match required 1.0x ratio.
    const validScaleState = Math.abs(scaleFactor - levelCfg.requiredScaleFactor) < 1e-6;
    const activeLane =
      levelCfg.constraints && levelCfg.constraints.requireMirrorLane
        ? levelCfg.constraints.getActiveLane(state.mirrorAngleDeg)
        : null;

    let clearedCount = 0;
    let firstUncleared = -1;

    for (let i = 0; i < state.level1.checkpoints.length; i += 1) {
      const cp = state.level1.checkpoints[i];
      const dev = Math.hypot(wallPos.x - cp.wallPos.x, wallPos.y - cp.wallPos.y);
      cp.deviationPx = dev;
      if (dev < cp.minDeviationPx) {
        cp.minDeviationPx = dev;
      }

      const inBoundsContact = spriteBoundsOverlap(
        wallPos,
        CONFIG.nibRadius,
        cp.wallPos,
        cp.radius
      );
      const laneAllowed = !activeLane || cp.lane === activeLane;

      if (
        inBoundsContact &&
        validScaleState &&
        laneAllowed &&
        !cp.cleared &&
        !cp.credited &&
        !state.level1.creditedIds.has(cp.id)
      ) {
        cp.cleared = true;
        cp.credited = true;
        state.level1.creditedIds.add(cp.id);
        state.level1.creditCount += 1;
        const tol = levelCfg.checkpointTolerancePx || CONFIG.checkpointTolerancePx;
        const precisionBonus = Math.max(0, Math.round(tol - dev)) * 5;
        state.level1.score += 100 + precisionBonus;
        if (i > 0) {
          triggerSuccessFeedback(cp.wallPos);
          if (!state.tutorial.hintDismissed) {
            state.tutorial.hintDismissed = true;
          }
        }
      } else if (inBoundsContact && !cp.cleared && (!validScaleState || !laneAllowed)) {
        triggerInvalidFeedback(
          cp.wallPos,
          !validScaleState ? `Scale ${scaleFactor.toFixed(1)}x ≠ 1.0x` : "Lane blocked — toggle F"
        );
      }
      if (cp.cleared) {
        clearedCount += 1;
      } else if (firstUncleared === -1) {
        firstUncleared = i;
      }
    }

    state.level1.activeCheckpointIndex =
      firstUncleared === -1 ? state.level1.checkpoints.length - 1 : firstUncleared;

    const activeCP = state.level1.checkpoints[state.level1.activeCheckpointIndex];
    state.level1.currentDeviationPx = activeCP ? activeCP.deviationPx : 0;

    state.traceProgress = Math.round((clearedCount / state.level1.checkpoints.length) * 100);
    state.objects.blueprintTarget.traceProgress = state.traceProgress;

    const victory = checkVictoryConditions(levelCfg, projectedUV, clearedCount);

    if (levelCfg.timeLimitSec && state.level1.elapsedSec >= levelCfg.timeLimitSec && !victory.allMet) {
      const remaining = state.level1.checkpoints
        .filter((c) => !c.cleared)
        .map((c) => c.label)
        .join(", ");
      resolveLevelResult(
        "failed",
        `Time expired (${levelCfg.timeLimitSec}s): ${clearedCount}/${state.level1.checkpoints.length} cleared (${remaining} remaining).`
      );
    } else if (!victory.conditions.withinBounds) {
      resolveLevelResult(
        "failed",
        "Linkage over-strain: projected nib exited bulkhead bounds."
      );
    } else if (victory.allMet) {
      resolveLevelResult(
        "won",
        levelCfg.id === 2
          ? "Dual-lane bulkhead traced with 45° mirror routing!"
          : "All 3 bulkhead checkpoints aligned at 1.0x pivot scale."
      );
    }
  }

  function toggleMirrorSwitch() {
    const sw = state.objects.mirrorSwitch;
    const mp = state.objects.mirrorPanel;
    sw.toggled = !sw.toggled;
    sw.state = sw.toggled ? "completed" : "selected";
    mp.angleDeg = (mp.angleDeg + CONFIG.mirrorStepDeg) % 360;
    mp.state = mp.angleDeg % 90 === 45 ? "completed" : "selected";
    state.mirrorAngleDeg = mp.angleDeg;
    state.switchCount += 1;
    playSoundCue("valid");
    updateHud();
  }

  function updateTutorialProgress() {
    if (state.tutorial.aligned) {
      return;
    }
    const startPt = zonePoint(ZONES.miniTable, TUTORIAL.startUV);
    const targetPt = zonePoint(ZONES.miniTable, TUTORIAL.targetUV);
    const stylusPt = state.objects.stylus.position;
    const totalDist = Math.hypot(targetPt.x - startPt.x, targetPt.y - startPt.y);
    const remDist = Math.hypot(targetPt.x - stylusPt.x, targetPt.y - stylusPt.y);

    state.traceProgress = Math.max(0, Math.min(99, ((totalDist - remDist) / totalDist) * 100));
    state.objects.blueprintTarget.traceProgress = state.traceProgress;
    if (remDist <= CONFIG.tutorialSnapPx) {
      completeTutorialAlignment();
    }
  }

  function triggerBallastFailure() {
    resolveLevelResult(
      "failed",
      "Struck by shifting cannon ballast surge during active interval."
    );
  }

  function updateHazardCycle(dt) {
    const ballast = state.objects.cannonBallast;
    if (!ballast.active) {
      return;
    }

    const hc = state.hazardCycle;
    const sched = LEVEL2_CONSTRAINTS.hazardSchedule;
    hc.phaseElapsed += dt;

    if (hc.phase === "recovery") {
      ballast.position.x += ballast.vx * dt;
      if (ballast.position.x >= LEVEL2_CONSTRAINTS.ballastMaxX) {
        ballast.position.x = LEVEL2_CONSTRAINTS.ballastMaxX;
        ballast.vx = -Math.abs(ballast.vx);
      } else if (ballast.position.x <= LEVEL2_CONSTRAINTS.ballastMinX) {
        ballast.position.x = LEVEL2_CONSTRAINTS.ballastMinX;
        ballast.vx = Math.abs(ballast.vx);
      }
      if (hc.phaseElapsed >= sched.recoverySec) {
        hc.phase = "warning";
        hc.phaseElapsed -= sched.recoverySec;
        playSoundCue("warning");
      }
    } else if (hc.phase === "warning") {
      if (hc.phaseElapsed >= sched.warningSec) {
        hc.phase = "active";
        hc.phaseElapsed -= sched.warningSec;
      }
    } else if (hc.phase === "active") {
      const surgeSpeed = LEVEL2_CONSTRAINTS.ballastCycleSpeedPx * 2.4;
      ballast.position.x += Math.sign(ballast.vx || 1) * surgeSpeed * dt;
      if (ballast.position.x >= LEVEL2_CONSTRAINTS.ballastMaxX) {
        ballast.position.x = LEVEL2_CONSTRAINTS.ballastMaxX;
        ballast.vx = -Math.abs(ballast.vx || LEVEL2_CONSTRAINTS.ballastCycleSpeedPx);
      } else if (ballast.position.x <= LEVEL2_CONSTRAINTS.ballastMinX) {
        ballast.position.x = LEVEL2_CONSTRAINTS.ballastMinX;
        ballast.vx = Math.abs(ballast.vx || LEVEL2_CONSTRAINTS.ballastCycleSpeedPx);
      }

      if (state.draggingStylus || state.input.heldKeys.size > 0) {
        triggerBallastFailure();
        return;
      }

      if (hc.phaseElapsed >= sched.activeSec) {
        hc.phase = "recovery";
        hc.phaseElapsed -= sched.activeSec;
        hc.cycleCount += 1;
      }
    }
  }

  function update(dt) {
    state.time += dt;
    state.frameCount += 1;

    // Level 1 & Level 2 core mechanic: advance timer, ballast & evaluate until completion
    if (!state.level1.hudFrozen) {
      updateHazardCycle(dt);
    }

    // Continuous keyboard steering over miniature guide (WASD / Arrow keys)
    const held = state.input.heldKeys;
    let moveX = 0;
    let moveY = 0;
    if (INPUT_BINDINGS.moveLeft.some((k) => held.has(k))) moveX -= 1;
    if (INPUT_BINDINGS.moveRight.some((k) => held.has(k))) moveX += 1;
    if (INPUT_BINDINGS.moveUp.some((k) => held.has(k))) moveY -= 1;
    if (INPUT_BINDINGS.moveDown.some((k) => held.has(k))) moveY += 1;

    if (moveX !== 0 || moveY !== 0) {
      const len = Math.hypot(moveX, moveY);
      const levelCfg = LEVELS[state.currentLevel] || LEVELS[1];
      const keySpeed = levelCfg.tracerKeySpeedUV || CONFIG.tracerKeySpeedUV;
      const speed = keySpeed * dt;
      dispatchAction("moveTracerDelta", {
        du: (moveX / len) * speed,
        dv: (moveY / len) * speed,
      });
    }

    if (!state.level1.hudFrozen) {
      state.level1.elapsedSec += dt;
      evaluateLevel1Mechanics();
    }
    updateHud();

    if (state.tutorial.successPulse > 0) {
      state.tutorial.successPulse = Math.max(0, state.tutorial.successPulse - dt * 1.4);
    }

    // Smoothly animate rigging-ballast pantograph motion & feedback cues
    const lerp = Math.min(1, dt * 18);
    state.feedback.animStylusUV.u += (state.objects.stylus.uv.u - state.feedback.animStylusUV.u) * lerp;
    state.feedback.animStylusUV.v += (state.objects.stylus.uv.v - state.feedback.animStylusUV.v) * lerp;
    state.feedback.animNibPos.x += (state.level1.projectedWallPos.x - state.feedback.animNibPos.x) * lerp;
    state.feedback.animNibPos.y += (state.level1.projectedWallPos.y - state.feedback.animNibPos.y) * lerp;
    state.feedback.animMirrorDeg += (state.mirrorAngleDeg - state.feedback.animMirrorDeg) * lerp;

    if (state.feedback.successTimer > 0) {
      state.feedback.successTimer = Math.max(0, state.feedback.successTimer - dt * 1.6);
    }
    if (state.feedback.invalidTimer > 0) {
      state.feedback.invalidTimer = Math.max(0, state.feedback.invalidTimer - dt * 1.8);
    }

    for (const s of state.silt) {
      s.x += s.driftX * dt;
      if (s.x > CONFIG.logicalWidth + 4) {
        s.x = -4;
      }
    }

    for (const b of state.bubbles) {
      b.y -= b.speed * dt;
      if (b.y < -b.r * 2) {
        b.y = CONFIG.logicalHeight + b.r * 2;
        b.x = Math.random() * CONFIG.logicalWidth;
      }
    }
  }

  function drawResultOverlay() {
    if (state.level1.resultStatus === "active") {
      return;
    }
    const { logicalWidth: W, logicalHeight: H, palette } = CONFIG;
    const levelCfg = LEVELS[state.currentLevel] || LEVELS[1];
    const isWon = state.level1.resultStatus === "won";
    const accent = isWon ? palette.completedGlow : palette.hazardGlow;
    const deckLabel = levelCfg.name.split(" · ")[0].toUpperCase();
    const title = isWon ? `${deckLabel} CLEARED` : "RIGGING FAULT";

    const boxW = 470;
    const boxH = 128;
    const bx = (W - boxW) / 2;
    const by = (H - boxH) / 2;

    ctx.save();
    ctx.fillStyle = "rgba(4, 12, 20, 0.88)";
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 12);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 18px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = accent;
    ctx.fillText(title, W / 2, by + 28);

    ctx.font = "500 12.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = palette.textLight;
    ctx.fillText(state.level1.resultReason, W / 2, by + 56);

    ctx.font = "600 12px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = palette.brassBright;
    ctx.fillText(
      `Score: ${state.level1.score}  ·  Time: ${state.level1.elapsedSec.toFixed(1)}s`,
      W / 2,
      by + 80
    );

    ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = palette.textMuted;
    ctx.fillText("Click Retry or press R for a clean reset", W / 2, by + 104);
    ctx.restore();
  }

  function render() {
    const progress = state.tutorial.aligned ? 1 : state.traceProgress / 100;

    drawBackground(state.time);
    drawAtmosphere();
    drawCannonBallastObject();
    drawBlueprintPanel(ZONES.miniTable, 18, "Scale 1:1 Source Draft", !state.tutorial.aligned);
    drawBlueprintPanel(ZONES.giantWall, 24, "Projected Deck Bulkhead", state.tutorial.aligned);
    drawBlueprintShape(ZONES.miniTable, 2, progress, state.objects.stylus.state);
    drawBlueprintShape(ZONES.giantWall, 3, progress, state.objects.blueprintTarget.state);
    drawRiggingAndPantograph();
    drawMirrorAndSwitchObjects();
    drawInteractiveNodes(state.time);
    drawCornerCalibration();
    drawPointerReticle();
    drawResultOverlay();
  }

  function updateHud() {
    const levelCfg = LEVELS[state.currentLevel] || LEVELS[1];
    const totalCP = state.level1.checkpoints.length;
    const clearedCP = state.level1.creditCount;

    if (hud.stage) {
      if (state.level1.resultStatus === "won") {
        hud.stage.textContent = `${levelCfg.name.split(" · ")[0]} · Cleared`;
      } else if (state.level1.resultStatus === "failed") {
        hud.stage.textContent = `${levelCfg.name.split(" · ")[0]} · Fault`;
      } else {
        hud.stage.textContent = levelCfg.name;
      }
    }
    if (hud.mirror) {
      hud.mirror.hidden = !levelCfg.mirrorsActive;
      hud.mirror.textContent = `Mirrors: ${state.mirrorAngleDeg}°`;
    }
    if (hud.trace) {
      hud.trace.textContent = `Goal: ${clearedCP}/${totalCP} (${Math.round(state.traceProgress)}%)`;
    }
    if (hud.score) {
      hud.score.textContent = `Score: ${state.level1.score}`;
    }
    if (hud.time) {
      if (levelCfg.timeLimitSec) {
        const rem = Math.max(0, levelCfg.timeLimitSec - state.level1.elapsedSec).toFixed(1);
        hud.time.textContent = state.level1.hudFrozen ? `Left: ${rem}s (Locked)` : `Left: ${rem}s`;
      } else {
        const t = state.level1.elapsedSec.toFixed(1);
        hud.time.textContent = state.level1.hudFrozen ? `Time: ${t}s (Locked)` : `Time: ${t}s`;
      }
    }
    if (hud.deviation) {
      const dev = state.level1.currentDeviationPx;
      hud.deviation.textContent = Number.isFinite(dev) ? `Dev: ${dev.toFixed(1)}px` : "Dev: —";
    }
    if (hud.next) {
      const showNext = state.currentLevel === 1 && state.level1.resultStatus === "won";
      hud.next.hidden = !showNext;
    }
    if (hud.mute) {
      hud.mute.textContent = state.audio.enabled ? "Sound: On (M)" : "Sound: Muted (M)";
      if (hud.mute.classList) {
        hud.mute.classList.toggle("is-muted", !state.audio.enabled);
      }
    }
    if (hud.status && state.level1.resultReason) {
      hud.status.textContent = state.level1.resultReason;
    }
    if (hud.pointer) {
      if (state.pointer.inside) {
        const tag = state.pointer.activeCorner ? ` ${state.pointer.activeCorner}` : "";
        hud.pointer.textContent = `Ptr: ${Math.round(state.pointer.x)}, ${Math.round(state.pointer.y)}${tag}`;
      } else {
        hud.pointer.textContent = "Ptr: —";
      }
    }
  }

  function stepLinkageScale() {
    selectObject("linkageScale");
    const scaleObj = state.objects.linkageScale;
    scaleObj.scaleFactor =
      scaleObj.scaleFactor >= 1.6 ? 1.0 : Number((scaleObj.scaleFactor + 0.3).toFixed(1));
    if (scaleObj.scaleFactor === 1.6) {
      scaleObj.state = "completed";
    }
  }

  function moveTracerToUV(u, v) {
    const stylus = state.objects.stylus;
    const minUV = 0.08;
    const maxUV = 0.92;
    stylus.uv.u = Math.min(Math.max(u, minUV), maxUV);
    stylus.uv.v = Math.min(Math.max(v, minUV), maxUV);
    stylus.position = zonePoint(ZONES.miniTable, stylus.uv);
    selectObject("stylus");
    updateTutorialProgress();
  }

  /**
   * Unified action dispatcher shared by both pointer and keyboard inputs.
   */
  function dispatchAction(actionName, payload) {
    if ((state.level1.completed || state.level1.failed) && actionName !== "resetDeck") {
      return;
    }
    if (
      actionName !== "resetDeck" &&
      state.objects.cannonBallast.active &&
      state.hazardCycle.phase === "active"
    ) {
      triggerInvalidFeedback(state.level1.projectedWallPos, "Ballast surge active");
      triggerBallastFailure();
      updateHud();
      return;
    }
    state.input.lastAction = actionName;
    switch (actionName) {
      case "moveTracerUV":
        moveTracerToUV(payload.u, payload.v);
        break;
      case "moveTracerDelta":
        moveTracerToUV(
          state.objects.stylus.uv.u + payload.du,
          state.objects.stylus.uv.v + payload.dv
        );
        break;
      case "alignApex":
        completeTutorialAlignment();
        break;
      case "stepScale":
        stepLinkageScale();
        break;
      case "toggleSwitch":
        selectObject("mirrorSwitch");
        toggleMirrorSwitch();
        break;
      case "toggleMute":
        state.audio.enabled = !state.audio.enabled;
        break;
      case "resetDeck":
        handleRetry();
        return;
      default:
        break;
    }
    updateHud();
  }

  function clearHeldInput() {
    state.input.heldKeys.clear();
    state.pointer.isDown = false;
    state.draggingStylus = false;
    state.input.blurCount += 1;
  }

  function handleKeyDown(ev) {
    if (ev.target && (ev.target.tagName === "INPUT" || ev.target.tagName === "TEXTAREA")) {
      return;
    }
    unlockAudio();
    const code = ev.code;

    if (
      INPUT_BINDINGS.moveUp.includes(code) ||
      INPUT_BINDINGS.moveDown.includes(code) ||
      INPUT_BINDINGS.moveLeft.includes(code) ||
      INPUT_BINDINGS.moveRight.includes(code)
    ) {
      ev.preventDefault();
      state.input.heldKeys.add(code);
      return;
    }

    if (ev.repeat) {
      return;
    }

    if (INPUT_BINDINGS.alignApex.includes(code)) {
      ev.preventDefault();
      dispatchAction("alignApex");
    } else if (INPUT_BINDINGS.stepScale.includes(code)) {
      ev.preventDefault();
      dispatchAction("stepScale");
    } else if (INPUT_BINDINGS.toggleSwitch.includes(code)) {
      ev.preventDefault();
      dispatchAction("toggleSwitch");
    } else if (INPUT_BINDINGS.toggleMute.includes(code)) {
      ev.preventDefault();
      state.audio.enabled = !state.audio.enabled;
      updateHud();
    } else if (INPUT_BINDINGS.resetDeck.includes(code)) {
      ev.preventDefault();
      dispatchAction("resetDeck");
    }
  }

  function handleKeyUp(ev) {
    state.input.heldKeys.delete(ev.code);
  }

  function handlePointerEvent(ev) {
    const mapped = clientToLogical(ev.clientX, ev.clientY);
    state.pointer.clientX = ev.clientX;
    state.pointer.clientY = ev.clientY;
    state.pointer.x = mapped.x;
    state.pointer.y = mapped.y;
    state.pointer.rawX = mapped.rawX;
    state.pointer.rawY = mapped.rawY;
    state.pointer.inside = true;
    state.pointer.activeCorner = findNearestCorner(mapped.x, mapped.y);

    if (ev.type === "pointerdown") {
      unlockAudio();
      state.pointer.isDown = true;
      const stylus = state.objects.stylus;
      const targetPt = zonePoint(ZONES.miniTable, TUTORIAL.targetUV);
      const distTarget = Math.hypot(mapped.x - targetPt.x, mapped.y - targetPt.y);

      if (!state.tutorial.aligned && distTarget <= 26) {
        dispatchAction("alignApex");
      } else if (hitTestObject(stylus, mapped.x, mapped.y)) {
        selectObject("stylus");
        state.draggingStylus = true;
      } else if (hitTestObject(state.objects.mirrorSwitch, mapped.x, mapped.y)) {
        dispatchAction("toggleSwitch");
      } else if (hitTestObject(state.objects.linkageScale, mapped.x, mapped.y)) {
        dispatchAction("stepScale");
      } else if (hitTestObject(state.objects.mirrorPanel, mapped.x, mapped.y)) {
        selectObject("mirrorPanel");
      } else if (hitTestObject(state.objects.cannonBallast, mapped.x, mapped.y)) {
        selectObject("cannonBallast");
      } else if (hitTestObject(state.objects.blueprintTarget, mapped.x, mapped.y)) {
        selectObject("blueprintTarget");
      }
    } else if (ev.type === "pointermove" && state.draggingStylus) {
      const uv = pointToMiniUV(mapped.x, mapped.y);
      dispatchAction("moveTracerUV", uv);
    } else if (ev.type === "pointerup") {
      state.pointer.isDown = false;
      state.draggingStylus = false;
    }

    updateHud();
  }

  function handlePointerLeave() {
    state.pointer.inside = false;
    state.pointer.isDown = false;
    state.draggingStylus = false;
    state.pointer.activeCorner = null;
    updateHud();
  }

  function handleRetry() {
    state.retryCount += 1;
    clearHeldInput();
    resetInteractiveObjects();
    state.bubbles = seedBubbles(22);
    if (hud.status) {
      hud.status.textContent = `${CONFIG.logicalWidth}×${CONFIG.logicalHeight} → ${state.displayWidth}×${state.displayHeight}px`;
    }
    updateHud();
    console.info(`[${CONFIG.id}] Interactive objects reset (retry #${state.retryCount})`);
  }

  function verifyResetReproduction() {
    const before = cloneData(OPENING_SNAPSHOT);
    // Mutate every object away from its opening arrangement
    state.objects.stylus.position.x += 40;
    state.objects.stylus.state = "completed";
    state.objects.linkageScale.scaleFactor = 1.6;
    state.objects.linkageScale.state = "selected";
    state.objects.mirrorSwitch.toggled = true;
    state.objects.mirrorSwitch.state = "completed";
    state.objects.mirrorPanel.angleDeg = 135;
    state.objects.mirrorPanel.state = "selected";
    state.objects.blueprintTarget.traceProgress = 100;
    state.objects.blueprintTarget.state = "completed";
    state.objects.cannonBallast.position.x += 65;
    state.objects.cannonBallast.state = "selected";

    resetInteractiveObjects(1);
    const after = snapshotObjectsState();
    const matches = JSON.stringify(before) === JSON.stringify(after);
    return { matches, objectCount: Object.keys(state.objects).length };
  }

  function verifyCorners(rects) {
    const testRects = rects || [
      { label: "960x540", left: 100, top: 60, width: 960, height: 540 },
      { label: "640x360", left: 40, top: 80, width: 640, height: 360 },
    ];

    const results = testRects.map((r) => {
      const tl = clientToLogical(r.left, r.top, r);
      const tr = clientToLogical(r.left + r.width, r.top, r);
      const bl = clientToLogical(r.left, r.top + r.height, r);
      const br = clientToLogical(r.left + r.width, r.top + r.height, r);
      const ok =
        Math.abs(tl.x - 0) < 0.01 &&
        Math.abs(tl.y - 0) < 0.01 &&
        Math.abs(tr.x - CONFIG.logicalWidth) < 0.01 &&
        Math.abs(tr.y - 0) < 0.01 &&
        Math.abs(bl.x - 0) < 0.01 &&
        Math.abs(bl.y - CONFIG.logicalHeight) < 0.01 &&
        Math.abs(br.x - CONFIG.logicalWidth) < 0.01 &&
        Math.abs(br.y - CONFIG.logicalHeight) < 0.01;
      return { size: r.label, ok, tl, tr, bl, br };
    });

    const allOk = results.every((entry) => entry.ok);
    return { allOk, results };
  }

  function loop(timestamp) {
    if (!state.lastTimestamp) {
      state.lastTimestamp = timestamp;
    }
    const rawDt = (timestamp - state.lastTimestamp) / 1000;
    state.lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), CONFIG.maxDt);

    update(dt);
    render();
    state.rafId = window.requestAnimationFrame(loop);
  }

  function verifySetup() {
    const cornerCheck = verifyCorners();
    const resetCheck = verifyResetReproduction();
    const checks = {
      canvasFound: Boolean(canvas),
      context2dReady: Boolean(ctx),
      hudElementsFound: Boolean(
        hud.stage &&
          hud.trace &&
          hud.score &&
          hud.time &&
          hud.deviation &&
          hud.pointer &&
          hud.status &&
          hud.retry
      ),
      logicalSize: `${CONFIG.logicalWidth}x${CONFIG.logicalHeight}`,
      cornersAtTwoSizesOk: cornerCheck.allOk,
      interactiveObjects: resetCheck.objectCount,
      resetReproducesOpening: resetCheck.matches,
    };

    if (!checks.canvasFound || !checks.context2dReady || !cornerCheck.allOk || !resetCheck.matches) {
      console.error(`[${CONFIG.id}] Interactive objects verification FAILED:`, checks);
      return false;
    }

    console.info(
      `[${CONFIG.id}] ${CONFIG.title} interactive objects ready (Step ${CONFIG.step}) — checks passed`,
      checks
    );
    return true;
  }

  function bindEvents() {
    window.addEventListener("resize", fitCanvasToWindow);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", clearHeldInput);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        clearHeldInput();
      }
    });

    if (canvas) {
      canvas.addEventListener("pointerenter", handlePointerEvent);
      canvas.addEventListener("pointermove", handlePointerEvent);
      canvas.addEventListener("pointerdown", handlePointerEvent);
      canvas.addEventListener("pointerup", handlePointerEvent);
      canvas.addEventListener("pointerleave", handlePointerLeave);
    }

    if (hud.next) {
      hud.next.addEventListener("click", () => {
        unlockAudio();
        if (state.currentLevel === 1 && state.level1.resultStatus === "won") {
          loadLevel(2);
        }
      });
    }

    if (hud.mute) {
      hud.mute.addEventListener("click", () => {
        unlockAudio();
        state.audio.enabled = !state.audio.enabled;
        updateHud();
      });
    }

    if (hud.retry) {
      hud.retry.addEventListener("click", () => {
        unlockAudio();
        dispatchAction("resetDeck");
      });
    }
  }

  function init() {
    fitCanvasToWindow();
    state.bubbles = seedBubbles(22);
    state.silt = seedSilt(26);
    updateHud();
    bindEvents();

    if (verifySetup()) {
      state.rafId = window.requestAnimationFrame(loop);
    }
  }

  window.G1308 = {
    CONFIG,
    LEVELS,
    LEVEL2_CONSTRAINTS,
    ZONES,
    INPUT_BINDINGS,
    state,
    loadLevel,
    clientToLogical,
    verifyCorners,
    fitCanvasToWindow,
    scaleAroundPivotUV,
    spriteBoundsOverlap,
    hitTestObject,
    unlockAudio,
    playSoundCue,
    AUDIO_CUES,
    checkVictoryConditions,
    resolveLevelResult,
    evaluateLevel1Mechanics,
    completeTutorialAlignment,
    toggleMirrorSwitch,
    selectObject,
    dispatchAction,
    clearHeldInput,
    resetInteractiveObjects,
    verifyResetReproduction,
  };
  init();
})();
