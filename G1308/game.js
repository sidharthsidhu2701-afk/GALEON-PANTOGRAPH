(() => {
  "use strict";

  const CONFIG = {
    id: "G1308",
    title: "Galleon Pantograph",
    step: "02/20",
    logicalWidth: 960,
    logicalHeight: 540,
    aspectRatio: 960 / 540,
    mirrorStepDeg: 45,
    cornerSnapPx: 26,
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

  // Logical 960x540 playfield regions (left margin 42, right margin 42, gap 28).
  const ZONES = {
    miniTable: { x: 42, y: 148, w: 218, h: 230, label: "MINIATURE BLUEPRINT" },
    riggingDeck: { x: 288, y: 86, w: 306, h: 356, label: "PANTOGRAPH RIGGING" },
    giantWall: { x: 622, y: 78, w: 296, h: 372, label: "BULKHEAD WALL" },
  };

  const LOGICAL_CORNERS = [
    { id: "TL", x: 0, y: 0, align: "left", base: "top" },
    { id: "TR", x: CONFIG.logicalWidth, y: 0, align: "right", base: "top" },
    { id: "BL", x: 0, y: CONFIG.logicalHeight, align: "left", base: "bottom" },
    { id: "BR", x: CONFIG.logicalWidth, y: CONFIG.logicalHeight, align: "right", base: "bottom" },
  ];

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
    frameCount: 0,
  };

  function seedBubbles(count) {
    const list = [];
    for (let i = 0; i < count; i += 1) {
      list.push({
        x: Math.random() * CONFIG.logicalWidth,
        y: Math.random() * CONFIG.logicalHeight,
        r: 1.2 + Math.random() * 3.2,
        speed: 12 + Math.random() * 22,
        swayAmp: 5 + Math.random() * 10,
        swayFreq: 0.7 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.08 + Math.random() * 0.2,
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

    // Reserve exact frame space inside the stage (accounting for border width).
    const borderPx = 4; // 2px left + 2px right (and top + bottom)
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
    grad.addColorStop(0.55, "#081d2c");
    grad.addColorStop(1, palette.waterBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle sunlit underwater caustic shafts through upper deck grates.
    ctx.save();
    for (let i = 0; i < 5; i += 1) {
      const baseX = 110 + i * 185 + Math.sin(time * 0.35 + i * 1.3) * 20;
      const shaftGrad = ctx.createLinearGradient(baseX, 0, baseX + 90, H * 0.85);
      shaftGrad.addColorStop(0, "rgba(104, 230, 216, 0.085)");
      shaftGrad.addColorStop(1, "rgba(104, 230, 216, 0)");
      ctx.fillStyle = shaftGrad;
      ctx.beginPath();
      ctx.moveTo(baseX - 30, 0);
      ctx.lineTo(baseX + 52, 0);
      ctx.lineTo(baseX + 158, H * 0.9);
      ctx.lineTo(baseX + 26, H * 0.9);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHullTimber() {
    const { logicalWidth: W, logicalHeight: H, palette } = CONFIG;

    // Lower deck floor and upper ceiling beams.
    ctx.fillStyle = palette.timberDark;
    ctx.fillRect(0, 0, W, 40);
    ctx.fillRect(0, H - 52, W, 52);

    // Deck planking trim bands.
    ctx.fillStyle = palette.timberMid;
    ctx.fillRect(0, 40, W, 9);
    ctx.fillRect(0, H - 61, W, 9);

    ctx.strokeStyle = "rgba(0, 0, 0, 0.42)";
    ctx.lineWidth = 2;
    for (let x = 0; x < W; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, H - 61);
      ctx.lineTo(x, H);
      ctx.stroke();

      // Structural galleon rib columns in background.
      ctx.fillStyle = "rgba(33, 21, 14, 0.42)";
      ctx.fillRect(x + 20, 49, 16, H - 110);
    }

    // Brass rivets along top & bottom trim.
    ctx.fillStyle = palette.brass;
    for (let x = 24; x < W; x += 48) {
      ctx.beginPath();
      ctx.arc(x, 44.5, 2, 0, Math.PI * 2);
      ctx.arc(x, H - 56.5, 2, 0, Math.PI * 2);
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
    ctx.lineWidth = 2.5;
    ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);

    ctx.fillStyle = palette.brassBright;
    const b = 8;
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
    ctx.font = "700 10.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = palette.brassBright;
    ctx.textAlign = "center";
    ctx.fillText(zone.label, zone.x + zone.w / 2, zone.y - 8);

    if (subtitle) {
      ctx.font = "500 10.5px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = palette.textMuted;
      ctx.fillText(subtitle, zone.x + zone.w / 2, zone.y + zone.h + 15);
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
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(miniTable.x + 56, miniTable.y + 166);
    ctx.lineTo(miniTable.x + miniTable.w / 2, miniTable.y + 64);
    ctx.lineTo(miniTable.x + miniTable.w - 56, miniTable.y + 166);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Giant bulkhead matching scaled preview outline.
    ctx.save();
    ctx.strokeStyle = "rgba(104, 230, 216, 0.55)";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(giantWall.x + 58, giantWall.y + 292);
    ctx.lineTo(giantWall.x + giantWall.w / 2, giantWall.y + 82);
    ctx.lineTo(giantWall.x + giantWall.w - 58, giantWall.y + 292);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Center rigging playfield frame.
    ctx.save();
    ctx.strokeStyle = "rgba(200, 155, 75, 0.35)";
    ctx.lineWidth = 1.75;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(riggingDeck.x, riggingDeck.y, riggingDeck.w, riggingDeck.h);
    ctx.setLineDash([]);

    ctx.font = "700 10.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = palette.brassBright;
    ctx.textAlign = "center";
    ctx.fillText(riggingDeck.label, riggingDeck.x + riggingDeck.w / 2, riggingDeck.y - 8);

    // Idle pantograph linkage preview anchored inside rigging zone.
    const pulse = Math.sin(time * 1.4) * 11;
    const p0 = { x: riggingDeck.x + 48, y: riggingDeck.y + 278 };
    const p1 = { x: riggingDeck.x + 146 + pulse, y: riggingDeck.y + 158 };
    const p2 = { x: riggingDeck.x + 252, y: riggingDeck.y + 202 + pulse * 0.5 };

    ctx.strokeStyle = palette.brass;
    ctx.lineWidth = 5;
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
      ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = palette.timberDark;
      ctx.lineWidth = 1.75;
      ctx.stroke();
    }

    // Center badge confirming Step 02 layout.
    ctx.fillStyle = "rgba(7, 20, 31, 0.84)";
    ctx.strokeStyle = "rgba(104, 230, 216, 0.4)";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(riggingDeck.x + 34, riggingDeck.y + 24, riggingDeck.w - 68, 50, 7);
    ctx.fill();
    ctx.stroke();

    ctx.font = "700 12px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = palette.textLight;
    ctx.fillText("STEP 02 · CANVAS LAYOUT", riggingDeck.x + riggingDeck.w / 2, riggingDeck.y + 45);
    ctx.font = "500 10.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = palette.blueprintLine;
    ctx.fillText("960×540 Logical Playfield + Pointer Map", riggingDeck.x + riggingDeck.w / 2, riggingDeck.y + 62);
    ctx.restore();
  }

  function drawCornerCalibration() {
    const { palette } = CONFIG;
    const arm = 18;

    ctx.save();
    for (const c of LOGICAL_CORNERS) {
      const active = state.pointer.inside && state.pointer.activeCorner === c.id;
      const sx = c.x === 0 ? 1 : -1;
      const sy = c.y === 0 ? 1 : -1;

      ctx.strokeStyle = active ? palette.hazardGlow : palette.blueprintLine;
      ctx.lineWidth = active ? 3.5 : 2;
      ctx.beginPath();
      ctx.moveTo(c.x + sx * 1, c.y + sy * arm);
      ctx.lineTo(c.x + sx * 1, c.y + sy * 1);
      ctx.lineTo(c.x + sx * arm, c.y + sy * 1);
      ctx.stroke();

      ctx.font = "600 10px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = active ? palette.hazardGlow : "rgba(236, 228, 207, 0.72)";
      ctx.textAlign = c.align;
      ctx.textBaseline = c.base;
      const lx = c.x + sx * 8;
      const ly = c.y + sy * 8;
      ctx.fillText(`${c.id} (${c.x},${c.y})`, lx, ly);
    }
    ctx.restore();
  }

  function drawPointerReticle() {
    if (!state.pointer.inside) {
      return;
    }
    const { x, y, isDown, activeCorner } = state.pointer;
    const color = activeCorner
      ? CONFIG.palette.hazardGlow
      : isDown
        ? CONFIG.palette.brassBright
        : CONFIG.palette.blueprintLine;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.arc(x, y, isDown ? 9 : 7, 0, Math.PI * 2);
    ctx.moveTo(x - 13, y);
    ctx.lineTo(x - 4, y);
    ctx.moveTo(x + 4, y);
    ctx.lineTo(x + 13, y);
    ctx.moveTo(x, y - 13);
    ctx.lineTo(x, y - 4);
    ctx.moveTo(x, y + 4);
    ctx.lineTo(x, y + 13);
    ctx.stroke();

    const label = `${Math.round(x)}, ${Math.round(y)}${activeCorner ? ` [${activeCorner}]` : ""}`;
    ctx.font = "600 10.5px 'Segoe UI', system-ui, sans-serif";
    const padX = 5;
    const textW = ctx.measureText(label).width;
    const bx = x + 14 + textW + padX * 2 > CONFIG.logicalWidth ? x - textW - padX * 2 - 14 : x + 14;
    const by = y + 26 > CONFIG.logicalHeight ? y - 28 : y + 10;

    ctx.fillStyle = "rgba(5, 15, 25, 0.88)";
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.fillRect(bx, by, textW + padX * 2, 18);
    ctx.strokeRect(bx, by, textW + padX * 2, 18);

    ctx.fillStyle = color;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(label, bx + padX, by + 9.5);
    ctx.restore();
  }

  function drawBubbles() {
    ctx.save();
    for (const b of state.bubbles) {
      const swayX = Math.sin(state.time * b.swayFreq + b.phase) * b.swayAmp;
      ctx.strokeStyle = `rgba(140, 235, 228, ${b.alpha.toFixed(3)})`;
      ctx.lineWidth = 1.1;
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
    drawBlueprintPanel(ZONES.miniTable, 18, "Scale 1:1 Source Draft");
    drawBlueprintPanel(ZONES.giantWall, 24, "Projected Deck Bulkhead");
    drawScaffoldPreview(state.time);
    drawBubbles();
    drawCornerCalibration();
    drawPointerReticle();
  }

  function updateHud() {
    if (hud.mirror) {
      hud.mirror.textContent = `Mirrors: ${state.mirrorAngleDeg}°`;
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
      console.info(
        `[${CONFIG.id}] Pointer down logical=(${mapped.x.toFixed(1)}, ${mapped.y.toFixed(1)})` +
          (state.pointer.activeCorner ? ` corner=${state.pointer.activeCorner}` : "")
      );
    } else if (ev.type === "pointerup") {
      state.pointer.isDown = false;
    }

    updateHud();
  }

  function handlePointerLeave() {
    state.pointer.inside = false;
    state.pointer.isDown = false;
    state.pointer.activeCorner = null;
    updateHud();
  }

  function handleRetry() {
    state.retryCount += 1;
    state.mirrorAngleDeg = 0;
    state.traceProgress = 0;
    state.switchCount = 0;
    state.pointer.isDown = false;
    state.bubbles = seedBubbles(24);
    updateHud();
    console.info(`[${CONFIG.id}] Deck reset requested (retry #${state.retryCount})`);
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
      displaySize: `${state.displayWidth}x${state.displayHeight}`,
      cornersAtTwoSizesOk: cornerCheck.allOk,
      dpr: state.dpr,
    };

    if (!checks.canvasFound || !checks.context2dReady || !cornerCheck.allOk) {
      console.error(`[${CONFIG.id}] Layout verification FAILED:`, checks, cornerCheck.results);
      if (hud.status) {
        hud.status.textContent = "Error: Layout verification failed";
      }
      return false;
    }

    console.info(
      `[${CONFIG.id}] ${CONFIG.title} layout ready (Step ${CONFIG.step}) — checks passed`,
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
    state.bubbles = seedBubbles(24);
    updateHud();
    bindEvents();

    if (verifySetup()) {
      state.rafId = window.requestAnimationFrame(loop);
    }
  }

  window.G1308 = { CONFIG, ZONES, state, clientToLogical, verifyCorners, fitCanvasToWindow };
  init();
})();
