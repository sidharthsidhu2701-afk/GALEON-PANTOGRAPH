(() => {
  "use strict";

  const CONFIG = {
    id: "G1308",
    title: "Galleon Pantograph",
    step: "03/20",
    logicalWidth: 960,
    logicalHeight: 540,
    aspectRatio: 960 / 540,
    mirrorStepDeg: 45,
    cornerSnapPx: 26,
    tutorialSnapPx: 24,
    maxDt: 0.05,
    palette: {
      // Muted, low-contrast sunken background
      waterTop: "#092131",
      waterMid: "#061522",
      waterBottom: "#030b13",
      bgRib: "#121b22",
      bgTimber: "#1b1410",
      bgTimberDark: "#110c09",
      bgRope: "rgba(116, 108, 92, 0.34)",
      bgSeaweed: "rgba(14, 48, 52, 0.55)",
      bgMetalDim: "#263038",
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
      hazardDimLight: "#5a6672",
      hazardGlow: "#f08448",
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
  // Represents an astrolabe sail crest to trace from mini table to giant wall.
  const BLUEPRINT_SHAPE = [
    { u: 0.22, v: 0.78 },
    { u: 0.5, v: 0.22 },
    { u: 0.78, v: 0.78 },
  ];

  // Tutorial first-interaction points in normalized mini-table coordinates.
  const TUTORIAL = {
    startUV: { u: 0.22, v: 0.78 },
    targetUV: { u: 0.5, v: 0.22 },
  };

  const LOGICAL_CORNERS = [
    { id: "TL", x: 0, y: 0, align: "left", base: "top" },
    { id: "TR", x: CONFIG.logicalWidth, y: 0, align: "right", base: "top" },
    { id: "BL", x: 0, y: CONFIG.logicalHeight, align: "left", base: "bottom" },
    { id: "BR", x: CONFIG.logicalWidth, y: CONFIG.logicalHeight, align: "right", base: "bottom" },
  ];

  // Background portholes & inactive hazard placements (fixed, dormant in tutorial).
  const PORTHOLES = [
    { x: 152, y: 88, r: 22 },
    { x: 440, y: 66, r: 16 },
  ];

  const BALLAST_BAY = {
    x: 298,
    y: 448,
    w: 286,
    h: 34,
    ballX: 356,
    ballY: 465,
    ballR: 13,
    active: false, // Later hazard — intentionally inactive in Step 03 tutorial room.
  };

  const MIRROR_PANEL = {
    x: 598,
    y: 122,
    w: 20,
    h: 64,
    angleDeg: 0,
    active: false, // Rotates 45° via switches in a later step.
  };

  const playfieldStage = document.getElementById("playfield-stage");
  const viewportFrame = document.getElementById("viewport-frame");
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;

  const hud = {
    stage: document.getElementById("hud-stage"),
    mirror: document.getElementById("hud-mirror"),
    trace: document.getElementById("hud-trace"),
    pointer: document.getElementById("hud-pointer"),
    status: document.getElementById("hud-status"),
    retry: document.getElementById("btn-retry"),
  };

  function zonePoint(zone, uv) {
    return {
      x: zone.x + zone.w * uv.u,
      y: zone.y + zone.h * uv.v,
    };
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

  const state = {
    time: 0,
    lastTimestamp: 0,
    rafId: 0,
    dpr: 1,
    displayWidth: CONFIG.logicalWidth,
    displayHeight: CONFIG.logicalHeight,
    mirrorAngleDeg: 0,
    traceProgress: 0,
    switchCount: 0,
    retryCount: 0,
    draggingStylus: false,
    tutorial: {
      stylusUV: { u: TUTORIAL.startUV.u, v: TUTORIAL.startUV.v },
      aligned: false,
      hintDismissed: false,
      successPulse: 0,
    },
    hazards: {
      ballastActive: false,
      mirrorsActive: false,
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

  function drawBackground(time) {
    const { logicalWidth: W, logicalHeight: H, palette } = CONFIG;

    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, palette.waterTop);
    grad.addColorStop(0.5, palette.waterMid);
    grad.addColorStop(1, palette.waterBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle horizontal deck wall planking (low contrast so foreground pops).
    ctx.save();
    ctx.strokeStyle = "rgba(0, 0, 0, 0.28)";
    ctx.lineWidth = 1;
    for (let y = 64; y < H - 56; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Muted curved galleon ribs receding in the background.
    for (let x = 22; x < W; x += 116) {
      ctx.fillStyle = "rgba(17, 13, 10, 0.56)";
      ctx.fillRect(x, 42, 20, H - 94);
      ctx.fillStyle = "rgba(56, 40, 28, 0.22)";
      ctx.fillRect(x + 2, 42, 3, H - 94);
    }

    // Murky distant portholes showing pelagic depth.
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

      ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ph.x - ph.r + 3, ph.y);
      ctx.lineTo(ph.x + ph.r - 3, ph.y);
      ctx.stroke();
    }

    // Soft underwater caustic light shafts from upper deck grates.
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

    // Background hanging ropes and drifting kelp silhouettes (low contrast).
    ctx.strokeStyle = palette.bgRope;
    ctx.lineWidth = 2;
    const ropes = [
      [274, 44, 270, 148],
      [608, 44, 610, 118],
      [888, 44, 898, 128],
    ];
    for (const [x1, y1, x2, y2] of ropes) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo((x1 + x2) / 2 + Math.sin(time * 0.8 + x1) * 4, (y1 + y2) / 2, x2, y2);
      ctx.stroke();
    }

    // Subtle kelp fronds along far lower edges.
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

    // Ceiling & floor timber beams.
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

    // Muted ceiling rivets.
    ctx.fillStyle = "rgba(160, 124, 64, 0.48)";
    for (let x = 24; x < W; x += 48) {
      ctx.beginPath();
      ctx.arc(x, 42.5, 1.8, 0, Math.PI * 2);
      ctx.arc(x, H - 56.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Gentle edge vignette to draw focus inward to interactive deck zones.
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

  function drawInactiveHazards() {
    const { palette } = CONFIG;

    // 1) Stowed / locked cannon ballast carriage beneath rigging deck (future hazard).
    ctx.save();
    ctx.fillStyle = "rgba(8, 13, 18, 0.72)";
    ctx.fillRect(BALLAST_BAY.x, BALLAST_BAY.y, BALLAST_BAY.w, BALLAST_BAY.h);
    ctx.strokeStyle = "rgba(90, 102, 114, 0.48)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(BALLAST_BAY.x, BALLAST_BAY.y, BALLAST_BAY.w, BALLAST_BAY.h);

    // Rail grooves (inactive, dull iron).
    ctx.strokeStyle = "rgba(104, 118, 130, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(BALLAST_BAY.x + 12, BALLAST_BAY.y + 11);
    ctx.lineTo(BALLAST_BAY.x + BALLAST_BAY.w - 12, BALLAST_BAY.y + 11);
    ctx.moveTo(BALLAST_BAY.x + 12, BALLAST_BAY.y + 23);
    ctx.lineTo(BALLAST_BAY.x + BALLAST_BAY.w - 12, BALLAST_BAY.y + 23);
    ctx.stroke();

    // Resting cast-iron ballast sphere locked in chock clamp.
    ctx.fillStyle = palette.hazardDim;
    ctx.beginPath();
    ctx.arc(BALLAST_BAY.ballX, BALLAST_BAY.ballY, BALLAST_BAY.ballR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "rgba(155, 175, 190, 0.25)";
    ctx.beginPath();
    ctx.arc(BALLAST_BAY.ballX - 4, BALLAST_BAY.ballY - 4, 4, 0, Math.PI * 2);
    ctx.fill();

    // Locking clamp bracket.
    ctx.strokeStyle = "rgba(150, 130, 92, 0.55)";
    ctx.lineWidth = 2;
    ctx.strokeRect(BALLAST_BAY.ballX - 17, BALLAST_BAY.ballY - 12, 34, 24);

    ctx.font = "600 9.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "rgba(148, 168, 180, 0.65)";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(
      "BALLAST RAIL · LOCKED (INACTIVE)",
      BALLAST_BAY.x + BALLAST_BAY.w - 10,
      BALLAST_BAY.y + BALLAST_BAY.h / 2
    );
    ctx.restore();

    // 2) Dormant mirror panel bezel between rigging deck and bulkhead wall.
    ctx.save();
    const mx = MIRROR_PANEL.x + MIRROR_PANEL.w / 2;
    const my = MIRROR_PANEL.y + MIRROR_PANEL.h / 2;
    ctx.translate(mx, my);

    // 45-degree tick ring (muted to signal locked/inactive in tutorial).
    ctx.strokeStyle = "rgba(140, 162, 174, 0.26)";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(52, 82, 98, 0.55)";
    ctx.strokeStyle = "rgba(150, 130, 92, 0.55)";
    ctx.lineWidth = 2;
    ctx.fillRect(-5, -24, 10, 48);
    ctx.strokeRect(-5, -24, 10, 48);

    ctx.font = "600 8.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "rgba(148, 168, 180, 0.65)";
    ctx.textAlign = "center";
    ctx.fillText("MIRROR", 0, -33);
    ctx.fillText("0° IDLE", 0, 38);
    ctx.restore();
  }

  function drawBlueprintPanel(zone, gridStep, subtitle, highlighted) {
    const { palette } = CONFIG;

    ctx.save();
    // Drop shadow separates usable panel clearly from deep sunken background.
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(zone.x + 5, zone.y + 6, zone.w, zone.h);

    ctx.fillStyle = palette.blueprintBg;
    ctx.fillRect(zone.x, zone.y, zone.w, zone.h);

    // Blueprint drafting grid.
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

    // Brass rim with dark outer keyline for strong figure-ground contrast.
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 5;
    ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);

    ctx.strokeStyle = highlighted ? palette.blueprintLine : palette.brass;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);

    // Corner brass gussets.
    ctx.fillStyle = palette.brassBright;
    const b = 9;
    const corners = [
      [zone.x, zone.y],
      [zone.x + zone.w - b, zone.y],
      [zone.x, zone.y + zone.h - b],
      [zone.x + zone.w - b, zone.y + zone.h - b],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillRect(cx, cy, b, b);
    }

    // Header label plate.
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

  function drawBlueprintShape(zone, strokeWidth, glowProgress) {
    const { palette } = CONFIG;
    const pts = BLUEPRINT_SHAPE.map((uv) => zonePoint(zone, uv));

    ctx.save();
    // Base dashed drafting guide.
    ctx.strokeStyle = glowProgress >= 1 ? palette.blueprintGlow : palette.blueprintLine;
    ctx.lineWidth = strokeWidth;
    ctx.setLineDash(glowProgress >= 1 ? [] : [6, 5]);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    // Active traced leg from vertex 0 -> current stylus/target progress.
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

    // Center keel crossbar for nautical astrolabe feel.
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

    // Dark outline for high contrast against deep galleon background.
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = width + 4;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    // Main burnished brass bar.
    ctx.strokeStyle = palette.brass;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    // Specular edge highlight.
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

    // Subtle recessed rigging deck bay (darker midground behind bright brass arms).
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

    // Compute live linked positions from the miniature stylus.
    const miniStylus = zonePoint(miniTable, state.tutorial.stylusUV);
    const wallNib = zonePoint(giantWall, state.tutorial.stylusUV);

    // Anchor pedestal inside rigging deck.
    const anchor = { x: riggingDeck.x + 56, y: riggingDeck.y + 300 };
    const inputPin = {
      x: riggingDeck.x + 68 + state.tutorial.stylusUV.u * 78,
      y: riggingDeck.y + 112 + state.tutorial.stylusUV.v * 165,
    };
    const outputPin = {
      x: riggingDeck.x + 190 + state.tutorial.stylusUV.u * 88,
      y: riggingDeck.y + 72 + state.tutorial.stylusUV.v * 195,
    };
    const elbowA = solveTwoLinkElbow(anchor, inputPin, 128, 128, true);
    const elbowB = solveTwoLinkElbow(inputPin, outputPin, 108, 108, false);

    // Translucent cyan optical guide cables connecting mini stylus -> rig -> wall nib.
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

    // Upper ceiling pulley wheel above the anchor linkage.
    ctx.save();
    const pulley = { x: riggingDeck.x + 152, y: riggingDeck.y + 22 };
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(pulley.x, pulley.y, 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = palette.brass;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pulley.x, pulley.y + 11);
    ctx.lineTo(elbowB.x, elbowB.y);
    ctx.strokeStyle = "rgba(212, 162, 77, 0.35)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    // High-contrast linked brass pantograph bars.
    drawBrassArm(anchor, elbowA, 8);
    drawBrassArm(elbowA, inputPin, 7);
    drawBrassArm(inputPin, elbowB, 7);
    drawBrassArm(elbowB, outputPin, 7);

    // Brass mounting plate at fixed anchor.
    ctx.save();
    ctx.fillStyle = palette.brassDark;
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(anchor.x - 16, anchor.y - 10, 32, 24, 5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    drawPivotPin(anchor, 6.5, palette.brassBright);
    drawPivotPin(elbowA, 5.5, palette.brassBright);
    drawPivotPin(inputPin, 6.5, palette.blueprintLine);
    drawPivotPin(elbowB, 5.5, palette.brassBright);
    drawPivotPin(outputPin, 6.5, palette.blueprintGlow);

    // Tutorial room badge inside upper rigging deck (stays out of arm sweep).
    ctx.save();
    ctx.font = "700 10.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = state.tutorial.aligned ? palette.blueprintGlow : palette.textMuted;
    ctx.textAlign = "center";
    ctx.fillText(
      state.tutorial.aligned
        ? "ALIGNMENT LOCKED · READY FOR NEXT MECHANIC"
        : "TUTORIAL ROOM · HAZARDS DORMANT",
      riggingDeck.x + riggingDeck.w / 2,
      riggingDeck.y + riggingDeck.h - 14
    );
    ctx.restore();
  }

  function drawInteractiveNodes(time) {
    const { palette } = CONFIG;
    const { miniTable, giantWall } = ZONES;
    const miniStart = zonePoint(miniTable, TUTORIAL.startUV);
    const miniTarget = zonePoint(miniTable, TUTORIAL.targetUV);
    const miniStylus = zonePoint(miniTable, state.tutorial.stylusUV);
    const wallNib = zonePoint(giantWall, state.tutorial.stylusUV);

    // Target apex ring on miniature blueprint.
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);
    ctx.save();
    if (!state.tutorial.aligned) {
      // Guiding dashed trajectory arrow before first alignment succeeds.
      ctx.strokeStyle = `rgba(250, 224, 158, ${(0.45 + pulse * 0.4).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(miniStart.x, miniStart.y);
      ctx.lineTo(miniTarget.x, miniTarget.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Pulsing halo around the first interaction target apex.
      ctx.strokeStyle = `rgba(105, 239, 224, ${(0.35 + pulse * 0.55).toFixed(2)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(miniTarget.x, miniTarget.y, 12 + pulse * 7, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Apex target jewel.
    ctx.fillStyle = state.tutorial.aligned ? palette.blueprintGlow : palette.brassBright;
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(miniTarget.x, miniTarget.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Projected glowing nib on giant bulkhead wall.
    ctx.shadowColor = palette.blueprintLine;
    ctx.shadowBlur = state.tutorial.aligned ? 18 : 10;
    ctx.fillStyle = state.tutorial.aligned ? palette.blueprintGlow : palette.ivory;
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(wallNib.x, wallNib.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Draggable foreground stylus handle on the miniature blueprint.
    ctx.shadowColor = state.draggingStylus ? palette.brassBright : palette.blueprintLine;
    ctx.shadowBlur = state.draggingStylus ? 16 : 8;
    ctx.fillStyle = palette.ivory;
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(miniStylus.x, miniStylus.y, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = state.tutorial.aligned ? palette.blueprintLine : palette.hazardGlow;
    ctx.beginPath();
    ctx.arc(miniStylus.x, miniStylus.y, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Short first-interaction hint — REMOVED immediately once alignment succeeds.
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

    // Subtle celebration ring fading out right after success.
    if (state.tutorial.successPulse > 0) {
      const r = 14 + (1 - state.tutorial.successPulse) * 42;
      ctx.strokeStyle = `rgba(184, 255, 246, ${state.tutorial.successPulse.toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(wallNib.x, wallNib.y, r, 0, Math.PI * 2);
      ctx.stroke();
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

      if (active) {
        ctx.font = "600 9.5px 'Segoe UI', system-ui, sans-serif";
        ctx.fillStyle = palette.hazardGlow;
        ctx.textAlign = c.align;
        ctx.textBaseline = c.base;
        ctx.fillText(`${c.id} (${c.x},${c.y})`, c.x + sx * 6, c.y + sy * 6);
      }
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
    if (state.tutorial.aligned) {
      return;
    }
    state.tutorial.stylusUV = { u: TUTORIAL.targetUV.u, v: TUTORIAL.targetUV.v };
    state.tutorial.aligned = true;
    state.tutorial.hintDismissed = true;
    state.tutorial.successPulse = 1;
    state.draggingStylus = false;
    state.traceProgress = 100;
    updateHud();
    console.info(`[${CONFIG.id}] First interaction complete — hint removed, bulkhead aligned!`);
  }

  function updateTutorialProgress() {
    if (state.tutorial.aligned) {
      return;
    }
    const startPt = zonePoint(ZONES.miniTable, TUTORIAL.startUV);
    const targetPt = zonePoint(ZONES.miniTable, TUTORIAL.targetUV);
    const stylusPt = zonePoint(ZONES.miniTable, state.tutorial.stylusUV);
    const totalDist = Math.hypot(targetPt.x - startPt.x, targetPt.y - startPt.y);
    const remDist = Math.hypot(targetPt.x - stylusPt.x, targetPt.y - stylusPt.y);

    state.traceProgress = Math.max(0, Math.min(99, ((totalDist - remDist) / totalDist) * 100));
    if (remDist <= CONFIG.tutorialSnapPx) {
      completeTutorialAlignment();
    }
  }

  function update(dt) {
    state.time += dt;
    state.frameCount += 1;

    if (state.tutorial.successPulse > 0) {
      state.tutorial.successPulse = Math.max(0, state.tutorial.successPulse - dt * 1.4);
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

  function render() {
    const progress = state.tutorial.aligned ? 1 : state.traceProgress / 100;

    drawBackground(state.time);
    drawAtmosphere();
    drawInactiveHazards();
    drawBlueprintPanel(ZONES.miniTable, 18, "Scale 1:1 Source Draft", !state.tutorial.aligned);
    drawBlueprintPanel(ZONES.giantWall, 24, "Projected Deck Bulkhead", state.tutorial.aligned);
    drawBlueprintShape(ZONES.miniTable, 2, progress);
    drawBlueprintShape(ZONES.giantWall, 3, progress);
    drawRiggingAndPantograph();
    drawInteractiveNodes(state.time);
    drawCornerCalibration();
    drawPointerReticle();
  }

  function updateHud() {
    if (hud.stage) {
      hud.stage.textContent = state.tutorial.aligned ? "Deck I · Aligned" : "Deck I · Tutorial";
    }
    if (hud.mirror) {
      hud.mirror.textContent = `Mirrors: ${state.mirrorAngleDeg}° (Idle)`;
    }
    if (hud.trace) {
      hud.trace.textContent = `Trace: ${Math.round(state.traceProgress)}%`;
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
      state.pointer.isDown = true;
      const stylusPt = zonePoint(ZONES.miniTable, state.tutorial.stylusUV);
      const targetPt = zonePoint(ZONES.miniTable, TUTORIAL.targetUV);
      const distStylus = Math.hypot(mapped.x - stylusPt.x, mapped.y - stylusPt.y);
      const distTarget = Math.hypot(mapped.x - targetPt.x, mapped.y - targetPt.y);

      if (!state.tutorial.aligned && distTarget <= 26) {
        completeTutorialAlignment();
      } else if (distStylus <= 28) {
        state.draggingStylus = true;
      }
    } else if (ev.type === "pointermove" && state.draggingStylus) {
      state.tutorial.stylusUV = pointToMiniUV(mapped.x, mapped.y);
      updateTutorialProgress();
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
    state.mirrorAngleDeg = 0;
    state.traceProgress = 0;
    state.switchCount = 0;
    state.draggingStylus = false;
    state.pointer.isDown = false;
    state.tutorial.stylusUV = { u: TUTORIAL.startUV.u, v: TUTORIAL.startUV.v };
    state.tutorial.aligned = false;
    state.tutorial.hintDismissed = false;
    state.tutorial.successPulse = 0;
    state.bubbles = seedBubbles(22);
    updateHud();
    console.info(`[${CONFIG.id}] Tutorial deck reset (retry #${state.retryCount}) — hint restored`);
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
    const checks = {
      canvasFound: Boolean(canvas),
      context2dReady: Boolean(ctx),
      hudElementsFound: Boolean(
        hud.stage && hud.mirror && hud.trace && hud.pointer && hud.status && hud.retry
      ),
      logicalSize: `${CONFIG.logicalWidth}x${CONFIG.logicalHeight}`,
      cornersAtTwoSizesOk: cornerCheck.allOk,
      hazardsInactive: !state.hazards.ballastActive && !state.hazards.mirrorsActive,
      firstHintVisible: !state.tutorial.hintDismissed,
    };

    if (!checks.canvasFound || !checks.context2dReady || !cornerCheck.allOk) {
      console.error(`[${CONFIG.id}] Scene verification FAILED:`, checks);
      return false;
    }

    console.info(
      `[${CONFIG.id}] ${CONFIG.title} scene art ready (Step ${CONFIG.step}) — checks passed`,
      checks
    );
    return true;
  }

  function bindEvents() {
    window.addEventListener("resize", fitCanvasToWindow);

    if (canvas) {
      canvas.addEventListener("pointerenter", handlePointerEvent);
      canvas.addEventListener("pointermove", handlePointerEvent);
      canvas.addEventListener("pointerdown", handlePointerEvent);
      canvas.addEventListener("pointerup", handlePointerEvent);
      canvas.addEventListener("pointerleave", handlePointerLeave);
    }

    if (hud.retry) {
      hud.retry.addEventListener("click", handleRetry);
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
    ZONES,
    state,
    clientToLogical,
    verifyCorners,
    fitCanvasToWindow,
    completeTutorialAlignment,
  };
  init();
})();
