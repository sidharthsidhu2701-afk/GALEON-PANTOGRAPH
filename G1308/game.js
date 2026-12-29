(() => {
  "use strict";

  const CONFIG = {
    id: "G1308",
    title: "Galleon Pantograph",
    step: "01/20",
    logicalWidth: 1280,
    logicalHeight: 720,
    mirrorStepDeg: 45,
    maxDt: 0.05,
    palette: {
      waterTop: "#0c2b3e",
      waterBottom: "#050f19",
      timberDark: "#1d140e",
      timberMid: "#342217",
      timberLight: "#513624",
      brass: "#c89b4b",
      brassBright: "#f1d18a",
      blueprintBg: "#0d2538",
      blueprintGrid: "rgba(92, 214, 205, 0.16)",
      blueprintLine: "#68e6d8",
      hazardIron: "#565d65",
      hazardGlow: "#e87842",
      textLight: "#ece4cf",
      textMuted: "#98b1bd",
    },
  };

  const ZONES = {
    miniTable: { x: 88, y: 210, w: 290, h: 300, label: "MINIATURE BLUEPRINT" },
    riggingDeck: { x: 400, y: 126, w: 390, h: 468, label: "PANTOGRAPH RIGGING" },
    giantWall: { x: 822, y: 108, w: 370, h: 504, label: "BULKHEAD WALL" },
  };

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;

  const hud = {
    stage: document.getElementById("hud-stage"),
    mirror: document.getElementById("hud-mirror"),
    trace: document.getElementById("hud-trace"),
    status: document.getElementById("hud-status"),
  };

  const state = {
    time: 0,
    lastTimestamp: 0,
    rafId: 0,
    dpr: 1,
    mirrorAngleDeg: 0,
    traceProgress: 0,
    switchCount: 0,
    bubbles: [],
    frameCount: 0,
  };

  function seedBubbles(count) {
    const list = [];
    for (let i = 0; i < count; i += 1) {
      list.push({
        x: Math.random() * CONFIG.logicalWidth,
        y: Math.random() * CONFIG.logicalHeight,
        r: 1.5 + Math.random() * 4.2,
        speed: 14 + Math.random() * 28,
        swayAmp: 6 + Math.random() * 14,
        swayFreq: 0.7 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.08 + Math.random() * 0.2,
      });
    }
    return list;
  }

  function resizeCanvas() {
    if (!canvas || !ctx) {
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.dpr = dpr;
    canvas.width = Math.round(CONFIG.logicalWidth * dpr);
    canvas.height = Math.round(CONFIG.logicalHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawBackground(time) {
    const { logicalWidth: W, logicalHeight: H, palette } = CONFIG;

    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, palette.waterTop);
    grad.addColorStop(0.55, "#081d2c");
    grad.addColorStop(1, palette.waterBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle sunlit underwater caustic shafts through upper deck grates.
    ctx.save();
    for (let i = 0; i < 5; i += 1) {
      const baseX = 160 + i * 240 + Math.sin(time * 0.35 + i * 1.3) * 26;
      const shaftGrad = ctx.createLinearGradient(baseX, 0, baseX + 120, H * 0.85);
      shaftGrad.addColorStop(0, "rgba(104, 230, 216, 0.085)");
      shaftGrad.addColorStop(1, "rgba(104, 230, 216, 0)");
      ctx.fillStyle = shaftGrad;
      ctx.beginPath();
      ctx.moveTo(baseX - 40, 0);
      ctx.lineTo(baseX + 70, 0);
      ctx.lineTo(baseX + 210, H * 0.9);
      ctx.lineTo(baseX + 35, H * 0.9);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHullTimber() {
    const { logicalWidth: W, logicalHeight: H, palette } = CONFIG;

    // Lower deck floor and upper ceiling beams.
    ctx.fillStyle = palette.timberDark;
    ctx.fillRect(0, 0, W, 56);
    ctx.fillRect(0, H - 72, W, 72);

    // Deck planking seams.
    ctx.fillStyle = palette.timberMid;
    ctx.fillRect(0, 56, W, 12);
    ctx.fillRect(0, H - 84, W, 12);

    ctx.strokeStyle = "rgba(0, 0, 0, 0.4)";
    ctx.lineWidth = 2;
    for (let x = 0; x < W; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, H - 84);
      ctx.lineTo(x, H);
      ctx.stroke();

      // Structural galleon rib columns in background.
      ctx.fillStyle = "rgba(33, 21, 14, 0.42)";
      ctx.fillRect(x + 28, 68, 22, H - 152);
    }

    // Brass rivets along top & bottom trim.
    ctx.fillStyle = palette.brass;
    for (let x = 32; x < W; x += 64) {
      ctx.beginPath();
      ctx.arc(x, 62, 2.5, 0, Math.PI * 2);
      ctx.arc(x, H - 78, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBlueprintPanel(zone, gridStep, subtitle) {
    const { palette } = CONFIG;

    ctx.save();
    ctx.fillStyle = palette.blueprintBg;
    ctx.fillRect(zone.x, zone.y, zone.w, zone.h);

    // Blueprint grid.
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

    // Brass border & corner brackets.
    ctx.strokeStyle = palette.brass;
    ctx.lineWidth = 3;
    ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);

    ctx.fillStyle = palette.brassBright;
    const b = 10;
    const corners = [
      [zone.x, zone.y],
      [zone.x + zone.w - b, zone.y],
      [zone.x, zone.y + zone.h - b],
      [zone.x + zone.w - b, zone.y + zone.h - b],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillRect(cx, cy, b, b);
    }

    // Header label.
    ctx.font = "700 12px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = palette.brassBright;
    ctx.textAlign = "center";
    ctx.fillText(zone.label, zone.x + zone.w / 2, zone.y - 10);

    if (subtitle) {
      ctx.font = "500 12px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = palette.textMuted;
      ctx.fillText(subtitle, zone.x + zone.w / 2, zone.y + zone.h + 20);
    }
    ctx.restore();
  }

  function drawScaffoldPreview(time) {
    const { palette } = CONFIG;
    const { miniTable, riggingDeck, giantWall } = ZONES;

    // Miniature blueprint preview outline (target shape placeholder).
    ctx.save();
    ctx.strokeStyle = palette.blueprintLine;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(miniTable.x + 80, miniTable.y + 215);
    ctx.lineTo(miniTable.x + 145, miniTable.y + 92);
    ctx.lineTo(miniTable.x + 210, miniTable.y + 215);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Giant bulkhead matching scaled preview outline.
    ctx.save();
    ctx.strokeStyle = "rgba(104, 230, 216, 0.55)";
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(giantWall.x + 74, giantWall.y + 392);
    ctx.lineTo(giantWall.x + 185, giantWall.y + 114);
    ctx.lineTo(giantWall.x + 296, giantWall.y + 392);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Center rigging area placeholder frame.
    ctx.save();
    ctx.strokeStyle = "rgba(200, 155, 75, 0.35)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(riggingDeck.x, riggingDeck.y, riggingDeck.w, riggingDeck.h);
    ctx.setLineDash([]);

    ctx.font = "700 12px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = palette.brassBright;
    ctx.textAlign = "center";
    ctx.fillText(riggingDeck.label, riggingDeck.x + riggingDeck.w / 2, riggingDeck.y - 10);

    // Subtle idle pantograph arm silhouette (visual anchor for setup verification).
    const pulse = Math.sin(time * 1.4) * 14;
    const p0 = { x: riggingDeck.x + 64, y: riggingDeck.y + 360 };
    const p1 = { x: riggingDeck.x + 185 + pulse, y: riggingDeck.y + 210 };
    const p2 = { x: riggingDeck.x + 318, y: riggingDeck.y + 260 + pulse * 0.5 };

    ctx.strokeStyle = palette.brass;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    ctx.fillStyle = palette.brassBright;
    for (const pt of [p0, p1, p2]) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = palette.timberDark;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Center badge confirming Step 01 setup.
    ctx.fillStyle = "rgba(7, 20, 31, 0.82)";
    ctx.strokeStyle = "rgba(104, 230, 216, 0.4)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(riggingDeck.x + 48, riggingDeck.y + 34, riggingDeck.w - 96, 62, 8);
    ctx.fill();
    ctx.stroke();

    ctx.font = "700 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = palette.textLight;
    ctx.fillText("STEP 01 · PROJECT SETUP", riggingDeck.x + riggingDeck.w / 2, riggingDeck.y + 60);
    ctx.font = "500 12px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = palette.blueprintLine;
    ctx.fillText("Canvas, HUD & Loop Initialized", riggingDeck.x + riggingDeck.w / 2, riggingDeck.y + 80);
    ctx.restore();
  }

  function drawBubbles() {
    ctx.save();
    for (const b of state.bubbles) {
      const swayX = Math.sin(state.time * b.swayFreq + b.phase) * b.swayAmp;
      ctx.strokeStyle = `rgba(140, 235, 228, ${b.alpha.toFixed(3)})`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(b.x + swayX, b.y, b.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function update(dt) {
    state.time += dt;
    state.frameCount += 1;

    for (const b of state.bubbles) {
      b.y -= b.speed * dt;
      if (b.y < -b.r * 2) {
        b.y = CONFIG.logicalHeight + b.r * 2;
        b.x = Math.random() * CONFIG.logicalWidth;
      }
    }
  }

  function render() {
    drawBackground(state.time);
    drawHullTimber();
    drawBlueprintPanel(ZONES.miniTable, 24, "Scale 1:1 Source Draft");
    drawBlueprintPanel(ZONES.giantWall, 32, "Projected Deck Bulkhead");
    drawScaffoldPreview(state.time);
    drawBubbles();
  }

  function updateHud() {
    if (hud.mirror) {
      hud.mirror.textContent = `Mirrors: ${state.mirrorAngleDeg}°`;
    }
    if (hud.trace) {
      hud.trace.textContent = `Trace: ${Math.round(state.traceProgress)}%`;
    }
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
    const checks = {
      canvasFound: Boolean(canvas),
      context2dReady: Boolean(ctx),
      hudElementsFound: Boolean(hud.stage && hud.mirror && hud.trace && hud.status),
      logicalSize: `${CONFIG.logicalWidth}x${CONFIG.logicalHeight}`,
      mirrorIncrement: `${CONFIG.mirrorStepDeg}deg`,
      dpr: state.dpr,
    };

    if (!checks.canvasFound || !checks.context2dReady) {
      console.error(`[${CONFIG.id}] Setup verification FAILED:`, checks);
      if (hud.status) {
        hud.status.textContent = "Error: Canvas initialization failed";
      }
      return false;
    }

    console.info(
      `[${CONFIG.id}] ${CONFIG.title} initialized (Step ${CONFIG.step}) — checks passed`,
      checks
    );
    return true;
  }

  function init() {
    resizeCanvas();
    state.bubbles = seedBubbles(28);
    updateHud();

    window.addEventListener("resize", resizeCanvas);

    if (verifySetup()) {
      state.rafId = window.requestAnimationFrame(loop);
    }
  }

  window.G1308 = { CONFIG, ZONES, state };
  init();
})();
