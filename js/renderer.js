/* js/renderer.js — High-DPI Canvas Engine, Offscreen Fog of War & 2x PNG Snapshot */
(function () {
  'use strict';
  const NH = (window.NerveHall = window.NerveHall || {});

  const fogCanvas = document.createElement('canvas');
  const fogCtx = fogCanvas.getContext('2d');

  NH.initCanvas = function () {
    NH.canvas = document.getElementById('mapCanvas');
    NH.ctx = NH.canvas ? NH.canvas.getContext('2d') : null;
  };

  NH.resizeCanvas = function () {
    const canvas = NH.canvas, ctx = NH.ctx;
    if (!canvas || !ctx || !canvas.parentElement) return;
    const dpr = window.devicePixelRatio || 1;
    const r = canvas.parentElement.getBoundingClientRect();
    const w = Math.max(1, Math.floor(r.width));
    const h = Math.max(1, Math.floor(r.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fogCanvas.width = w;
    fogCanvas.height = h;
    NH.render();
  };

  function haloText(c, txt, x, y, color, font, align) {
    c.font = font;
    c.textAlign = align || 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 3.2;
    c.strokeStyle = 'rgba(8, 12, 18, 0.94)';
    c.strokeText(txt, x, y);
    c.fillStyle = color;
    c.fillText(txt, x, y);
  }

  function drawPinShape(c, sx, sy, shape, color, isSel, isPlanned) {
    const r = isSel ? 7.5 : 5.8;
    c.save();
    c.translate(sx, sy);
    if (isSel) {
      c.beginPath();
      c.arc(0, 0, r + 5, 0, Math.PI * 2);
      c.strokeStyle = '#f0c26b';
      c.lineWidth = 1.6;
      c.stroke();
    }
    if (isPlanned) c.setLineDash([3, 2]);
    c.fillStyle = isPlanned ? 'rgba(10, 15, 24, 0.88)' : color;
    c.strokeStyle = isPlanned ? color : '#080c14';
    c.lineWidth = isPlanned ? 2 : 1.5;

    if (shape === 'star') {
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r + 2 : (r + 2) * 0.48;
        const a = i * Math.PI / 5 - Math.PI / 2;
        if (i === 0) c.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      c.closePath(); c.fill(); c.stroke();
    } else if (shape === 'diamond') {
      c.beginPath(); c.moveTo(0, -r - 1); c.lineTo(r + 1, 0); c.lineTo(0, r + 1); c.lineTo(-r - 1, 0); c.closePath(); c.fill(); c.stroke();
    } else if (shape === 'hex') {
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3 - Math.PI / 6;
        if (i === 0) c.moveTo(Math.cos(a) * (r + 0.6), Math.sin(a) * (r + 0.6));
        else c.lineTo(Math.cos(a) * (r + 0.6), Math.sin(a) * (r + 0.6));
      }
      c.closePath(); c.fill(); c.stroke();
    } else if (shape === 'square') {
      c.beginPath(); c.rect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7); c.fill(); c.stroke();
    } else if (shape === 'triangle') {
      c.beginPath(); c.moveTo(0, -r - 1); c.lineTo(r + 1, r); c.lineTo(-r - 1, r); c.closePath(); c.fill(); c.stroke();
    } else if (shape === 'x') {
      c.setLineDash([]); c.strokeStyle = '#080c14'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(-r * 0.75, -r * 0.75); c.lineTo(r * 0.75, r * 0.75); c.moveTo(r * 0.75, -r * 0.75); c.lineTo(-r * 0.75, r * 0.75); c.stroke();
      c.strokeStyle = color; c.lineWidth = 2; c.stroke();
    } else if (shape === 'dot') {
      c.beginPath(); c.arc(0, 0, r * 0.72, 0, Math.PI * 2); c.fill(); c.stroke();
    } else {
      c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); c.stroke();
    }
    c.restore();
  }

  NH.renderScene = function (c, w, h, isSnapshot) {
    const state = NH.state;
    const rt = NH.runtime;
    const cam = rt.cam;
    const B = NH.BOUNDS;
    const COASTLINE = NH.COASTLINE;
    const w2s = NH.worldToScreen;

    // 1. Deep void background
    c.fillStyle = '#0a0f18';
    c.fillRect(0, 0, w, h);

    // 2. Old Lands 3,000 x 3,000 km Landmass clipped cleanly to the curved East Coastline
    const bTL = w2s(B.west, B.north);
    const bBL = w2s(B.west, B.south);
    c.save();
    c.beginPath();
    c.moveTo(bTL.x, bTL.y);
    for (let i = 0; i < COASTLINE.length; i++) {
      const p = w2s(COASTLINE[i][0], COASTLINE[i][1]);
      c.lineTo(p.x, p.y);
    }
    c.lineTo(bBL.x, bBL.y);
    c.closePath();
    c.fillStyle = '#111a29';
    c.fill();
    c.restore();

    // 3. Treacherous Ocean east of Coastline
    c.save();
    c.beginPath();
    const c0 = w2s(COASTLINE[0][0], COASTLINE[0][1]);
    c.moveTo(c0.x, -400);
    c.lineTo(c0.x, c0.y);
    for (let i = 1; i < COASTLINE.length; i++) {
      const p = w2s(COASTLINE[i][0], COASTLINE[i][1]);
      c.lineTo(p.x, p.y);
    }
    const cL = w2s(COASTLINE[COASTLINE.length - 1][0], COASTLINE[COASTLINE.length - 1][1]);
    c.lineTo(cL.x, h + 400);
    c.lineTo(w + 600, h + 400);
    c.lineTo(w + 600, -400);
    c.closePath();
    c.fillStyle = '#091f38';
    c.fill();

    // Ocean wave contour ripples
    c.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    c.lineWidth = 1.2;
    [26, 65, 120].forEach(function (off) {
      c.beginPath();
      for (let i = 0; i < COASTLINE.length; i++) {
        const p = w2s(COASTLINE[i][0] + off, COASTLINE[i][1]);
        if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y);
      }
      c.stroke();
    });

    // Curved Blue Coastline
    c.beginPath();
    for (let i = 0; i < COASTLINE.length; i++) {
      const p = w2s(COASTLINE[i][0], COASTLINE[i][1]);
      if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y);
    }
    c.strokeStyle = '#38bdf8';
    c.lineWidth = 1.8;
    c.stroke();
    c.restore();

    // 4. Frozen Northern Edge (Y > +330)
    const nY = w2s(0, B.north).y;
    if (nY > 0) {
      const grad = c.createLinearGradient(0, nY - 90, 0, nY);
      grad.addColorStop(0, 'rgba(186, 230, 253, 0.24)');
      grad.addColorStop(1, 'rgba(186, 230, 253, 0.06)');
      c.fillStyle = grad;
      c.fillRect(0, 0, w, nY);
      c.save();
      c.strokeStyle = 'rgba(186, 230, 253, 0.14)';
      c.lineWidth = 1;
      for (let hx = -h; hx < w + h; hx += 20) {
        c.beginPath(); c.moveTo(hx, 0); c.lineTo(hx + nY, nY); c.stroke();
      }
      c.beginPath(); c.moveTo(0, nY); c.lineTo(w, nY);
      c.strokeStyle = 'rgba(186, 230, 253, 0.55)';
      c.setLineDash([8, 6]);
      c.lineWidth = 1.5;
      c.stroke();
      c.restore();
    }

    // 5. Adaptive Gridlines & 4 Equal Quadrants (NO ocean wall east of curved coastline)
    if (state.settings.showGrid) {
      const tl = NH.screenToWorld(0, 0), br = NH.screenToWorld(w, h);
      const step = cam.scale < 0.22 ? 500 : cam.scale < 0.55 ? 200 : cam.scale < 1.1 ? 100 : 50;
      const minX = Math.floor(tl.x / step) * step, maxX = Math.ceil(br.x / step) * step;
      const minY = Math.floor(br.y / step) * step, maxY = Math.ceil(tl.y / step) * step;

      for (let gx = minX; gx <= maxX; gx += step) {
        const sx = w2s(gx, 0).x;
        const maj = gx % (step * 2) === 0 || gx === 0;
        c.beginPath(); c.moveTo(sx, 0); c.lineTo(sx, h);
        c.strokeStyle = gx === 0 ? 'rgba(212,162,76,0.22)' : maj ? 'rgba(148,163,184,0.13)' : 'rgba(148,163,184,0.05)';
        c.lineWidth = 1; c.stroke();
        if (maj && sx > 26 && sx < w - 26) {
          c.fillStyle = 'rgba(148,163,184,0.58)'; c.font = '10px ui-monospace, monospace'; c.textAlign = 'center';
          c.fillText((gx >= 0 ? '+' : '') + gx, sx, 13);
        }
      }
      for (let gy = minY; gy <= maxY; gy += step) {
        const sy = w2s(0, gy).y;
        const maj = gy % (step * 2) === 0 || gy === 0;
        c.beginPath(); c.moveTo(0, sy); c.lineTo(w, sy);
        c.strokeStyle = gy === 0 ? 'rgba(212,162,76,0.22)' : maj ? 'rgba(148,163,184,0.13)' : 'rgba(148,163,184,0.05)';
        c.lineWidth = 1; c.stroke();
        if (maj && sy > 24 && sy < h - 85) {
          c.fillStyle = 'rgba(148,163,184,0.58)'; c.font = '10px ui-monospace, monospace'; c.textAlign = 'left';
          c.fillText((gy >= 0 ? '+' : '') + gy, 6, sy - 3);
        }
      }

      c.save();
      c.setLineDash([7, 6]);
      c.strokeStyle = 'rgba(212, 162, 76, 0.36)'; c.lineWidth = 1.3;
      const qv1 = w2s(B.midX, B.north), qv2 = w2s(B.midX, B.south);
      c.beginPath(); c.moveTo(qv1.x, qv1.y); c.lineTo(qv2.x, qv2.y); c.stroke();
      const qh1 = w2s(B.west, B.midY), qh2 = w2s(NH.coastXAtY(B.midY), B.midY);
      c.beginPath(); c.moveTo(qh1.x, qh1.y); c.lineTo(qh2.x, qh2.y); c.stroke();

      // World outer land borders ONLY on West, North, and South (stopping at coastline — NEVER a dashed box wall in the ocean!)
      c.strokeStyle = 'rgba(148, 163, 184, 0.34)';
      const nEast = w2s(NH.coastXAtY(B.north), B.north);
      const sEast = w2s(NH.coastXAtY(B.south), B.south);
      c.beginPath();
      c.moveTo(nEast.x, nEast.y);
      c.lineTo(bTL.x, bTL.y);
      c.lineTo(bBL.x, bBL.y);
      c.lineTo(sEast.x, sEast.y);
      c.stroke();
      c.restore();

      const wf = '700 11.5px -apple-system, sans-serif';
      const pNE = w2s(-500, -400); haloText(c, 'NE QUADRANT', pNE.x, pNE.y, 'rgba(212,162,76,0.42)', wf);
      const pNW = w2s(-2000, -400); haloText(c, 'NW QUADRANT', pNW.x, pNW.y, 'rgba(148,163,184,0.38)', wf);
      const pSW = w2s(-2000, -1900); haloText(c, 'SW QUADRANT', pSW.x, pSW.y, 'rgba(148,163,184,0.38)', wf);
      const pSE = w2s(-500, -1900); haloText(c, 'SE QUADRANT (OPEN COASTLINE)', pSE.x, pSE.y, 'rgba(56,189,248,0.48)', wf);
      const pOc = w2s(420, -250); haloText(c, 'TREACHEROUS OCEAN', pOc.x, pOc.y, 'rgba(56,189,248,0.68)', '700 12px -apple-system, sans-serif');
      haloText(c, '(Great Salt Water)', pOc.x, pOc.y + 16, 'rgba(56,189,248,0.46)', '600 10px -apple-system, sans-serif');
      const pNF = w2s(-1255, 365); haloText(c, 'FROZEN NORTHERN EDGE (Y = +330)', pNF.x, pNF.y, 'rgba(186,230,253,0.68)', '700 11px -apple-system, sans-serif');
    }

    // 6. Terrain, Rivers, Borders & Faint Circle Zones
    if (state.settings.showTerrain) {
      for (let i = 0; i < state.terrain.length; i++) {
        const tf = state.terrain[i];
        if (!tf.visible) continue;
        const col = NH.TERRAIN_COLORS[tf.type] || '#94a3b8';
        c.save();
        if (tf.shape === 'circle') {
          const p = w2s(tf.cx || 0, tf.cy || 0);
          const rPx = (tf.radius || 50) * cam.scale;
          c.beginPath(); c.arc(p.x, p.y, rPx, 0, Math.PI * 2);
          c.fillStyle = col; c.globalAlpha = 0.07; c.fill();
          c.globalAlpha = 0.36; c.strokeStyle = col; c.lineWidth = 1.2; c.setLineDash([6, 4]); c.stroke();
        } else if (tf.points && tf.points.length >= 2) {
          c.beginPath();
          tf.points.forEach(function (pt, idx) {
            const p = w2s(pt[0], pt[1]);
            if (idx === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y);
          });
          if (tf.type === 'Forest' || tf.type === 'Swamp' || tf.type === 'Desert') {
            c.strokeStyle = col; c.lineWidth = Math.max(10, 20 * cam.scale);
            c.globalAlpha = 0.22; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
          } else if (tf.type === 'Border') {
            c.strokeStyle = col; c.lineWidth = 2; c.setLineDash([8, 5]); c.stroke();
          } else if (tf.type === 'Mountain') {
            c.strokeStyle = col; c.lineWidth = 2.4; c.stroke();
            c.fillStyle = col;
            for (let j = 0; j < tf.points.length - 1; j++) {
              const p1 = w2s(tf.points[j][0], tf.points[j][1]);
              const p2 = w2s(tf.points[j + 1][0], tf.points[j + 1][1]);
              const cnt = Math.max(1, Math.floor(Math.hypot(p2.x - p1.x, p2.y - p1.y) / 22));
              for (let k = 0; k < cnt; k++) {
                const t = (k + 0.5) / cnt;
                const mx = p1.x + (p2.x - p1.x) * t, my = p1.y + (p2.y - p1.y) * t;
                c.beginPath(); c.moveTo(mx, my - 6); c.lineTo(mx + 5, my + 2); c.lineTo(mx - 5, my + 2); c.closePath(); c.fill();
              }
            }
          } else {
            c.strokeStyle = col; c.lineWidth = Math.max(2, Math.min(4, cam.scale * 2.2));
            c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
          }
        }
        c.restore();
      }
    }

    // 7. Ground-Ears Perimeter Seismic Rings (Separate from #B13 Towers)
    if (state.settings.showSeismic) {
      for (let i = 0; i < state.seismicRings.length; i++) {
        const sr = state.seismicRings[i];
        if (!sr.active) continue;
        const p = w2s(sr.x, sr.y);
        c.save();
        c.beginPath(); c.arc(p.x, p.y, sr.radius * cam.scale, 0, Math.PI * 2);
        c.setLineDash(sr.status === 'PLANNED' ? [3, 5] : [5, 4]);
        c.strokeStyle = 'rgba(212, 162, 76, 0.45)'; c.lineWidth = 1.3; c.stroke();
        c.restore();
      }
    }

    // 8. Multi-Airbase RAF Combat-Radius Rings
    const airbases = state.locations.filter(function (l) {
      return l.status === 'BUILT' && Array.isArray(l.tags) && l.tags.includes('Airbase');
    });
    const rafSources = state.settings.rafAirbaseId === 'ALL'
      ? (airbases.length ? airbases : [{ x: 0, y: 0 }])
      : [state.locations.find(function (l) { return l.id === state.settings.rafAirbaseId; }) || { x: 0, y: 0 }];

    for (let s = 0; s < rafSources.length; s++) {
      const sp = w2s(rafSources[s].x, rafSources[s].y);
      for (let rIdx = 0; rIdx < NH.RAF_SPECS.length; rIdx++) {
        const ring = NH.RAF_SPECS[rIdx];
        if (!state.settings[ring.key]) continue;
        const rPx = ring.km * cam.scale;
        c.save();
        c.beginPath(); c.arc(sp.x, sp.y, rPx, 0, Math.PI * 2);
        c.strokeStyle = ring.color; c.globalAlpha = 0.65; c.lineWidth = 1.4; c.setLineDash([10, 6]); c.stroke();
        c.setLineDash([]); c.globalAlpha = 0.92;
        if (rPx > 28) haloText(c, ring.name + ' (' + NH.fmtKm(ring.km) + ' km)', sp.x, sp.y - rPx + 10, ring.color, '700 9.5px ui-monospace, monospace');
        c.restore();
      }
    }

    // 9. #B13 Towers & Radar Rings (NO hardcoded 100 km Seismic on towers)
    const conn = NH.computeTowerConnectivity();
    if (state.settings.showTowers) {
      for (let i = 0; i < state.towers.length; i++) {
        const tw = state.towers[i];
        if (!tw.active) continue;
        const p = w2s(tw.x, tw.y);
        const st = conn.statusById[tw.id];
        const planned = tw.status === 'PLANNED';
        const isolated = st === 'ISOLATED';

        if (state.settings.towerRangeMode !== 'off') {
          const rKm = state.settings.towerRangeMode === 'custom'
            ? (Number(tw.customRange) || 250)
            : Number(state.settings.towerRangeMode);
          const rPx = rKm * cam.scale;
          c.save();
          c.beginPath(); c.arc(p.x, p.y, rPx, 0, Math.PI * 2);
          c.fillStyle = isolated ? 'rgba(245, 158, 11, 0.04)' : planned ? 'rgba(212, 162, 76, 0.03)' : 'rgba(56, 189, 248, 0.04)';
          c.fill();
          c.setLineDash(planned ? [3, 4] : [6, 4]);
          c.strokeStyle = isolated ? 'rgba(245, 158, 11, 0.6)' : planned ? 'rgba(212, 162, 76, 0.5)' : 'rgba(56, 189, 248, 0.42)';
          c.lineWidth = 1.2; c.stroke();
          c.restore();
        }

        c.save();
        c.fillStyle = isolated ? '#f59e0b' : planned ? '#d4a24c' : '#38bdf8';
        c.beginPath(); c.arc(p.x, p.y, 3.6, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#080c14'; c.lineWidth = 1.1; c.stroke();

        const showTwLbl = state.settings.forceLabels || cam.scale >= 0.4;
        if (showTwLbl) {
          const suffix = isolated ? ' [ISOLATED]' : planned ? ' [PLANNED]' : '';
          haloText(c, tw.name + suffix, p.x, p.y + 11, isolated ? '#fbbf24' : planned ? '#f0c26b' : '#7dd3fc', '600 9.5px -apple-system, sans-serif');
        }
        c.restore();
      }
    }

    // 10. Roads, Switchbacks, Tunnels, Pipelines & Buried Power Cables
    for (let i = 0; i < state.roads.length; i++) {
      const rd = state.roads[i];
      if (rd.type === 'PowerCable' && !state.settings.showPowerCables) continue;
      if (rd.type !== 'PowerCable' && !state.settings.showRoads) continue;
      const pts = NH.getRoadSampledPoints(rd);
      if (pts.length < 2) continue;
      const st = NH.ROAD_STYLES[rd.type] || NH.ROAD_STYLES.Highway;
      c.save();
      c.beginPath();
      for (let j = 0; j < pts.length; j++) {
        const p = w2s(pts[j][0], pts[j][1]);
        if (j === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y);
      }
      c.strokeStyle = st.color; c.lineWidth = st.width;
      c.setLineDash(rd.status === 'PLANNED' ? [5, 5] : st.dash);
      c.globalAlpha = rd.status === 'PLANNED' ? 0.72 : 1;
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.stroke();
      c.restore();
    }

    // Live Draft Previews (Road / Ring / Terrain / Grid Box)
    if (!isSnapshot && rt.toolMode === 'draw_road' && rt.roadDraftPts.length) {
      c.save(); c.beginPath();
      const rdShapeEl = document.getElementById('rdShape');
      const previewPts = (rdShapeEl && rdShapeEl.value === 'curved') ? NH.sampleCatmullRom(rt.roadDraftPts, 12) : rt.roadDraftPts;
      previewPts.forEach(function (pt, idx) {
        const p = w2s(pt[0], pt[1]);
        if (idx === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y);
      });
      c.strokeStyle = '#f0c26b'; c.lineWidth = 2.4; c.setLineDash([5, 4]); c.stroke(); c.setLineDash([]);
      rt.roadDraftPts.forEach(function (pt) {
        const p = w2s(pt[0], pt[1]);
        c.fillStyle = '#f0c26b'; c.beginPath(); c.arc(p.x, p.y, 4, 0, Math.PI * 2); c.fill();
      });
      c.restore();
    }

    if (!isSnapshot && rt.toolMode === 'draw_ring' && rt.ringDrawCenter) {
      const cp = w2s(rt.ringDrawCenter.x, rt.ringDrawCenter.y);
      c.save();
      c.fillStyle = '#f0c26b';
      c.beginPath(); c.arc(cp.x, cp.y, 5, 0, Math.PI * 2); c.fill();
      if (rt.ringDrawCursor) {
        const rKm = Math.round(NH.distKm(rt.ringDrawCenter.x, rt.ringDrawCenter.y, rt.ringDrawCursor.x, rt.ringDrawCursor.y));
        const rPx = rKm * cam.scale;
        const ep = w2s(rt.ringDrawCursor.x, rt.ringDrawCursor.y);
        c.beginPath(); c.arc(cp.x, cp.y, rPx, 0, Math.PI * 2);
        c.strokeStyle = '#f0c26b'; c.lineWidth = 2.2; c.setLineDash([6, 4]); c.stroke();
        c.beginPath(); c.moveTo(cp.x, cp.y); c.lineTo(ep.x, ep.y);
        c.strokeStyle = 'rgba(240, 194, 107, 0.7)'; c.lineWidth = 1.4; c.stroke();
        c.setLineDash([]);
        haloText(c, 'R = ' + NH.fmtKm(rKm) + ' km', (cp.x + ep.x) / 2, (cp.y + ep.y) / 2 - 10, '#f0c26b', '700 11px ui-monospace, monospace');
      }
      c.restore();
    }

    if (!isSnapshot && rt.toolMode === 'draw_terrain' && rt.terDraftPts.length) {
      c.save(); c.beginPath();
      const terTypeEl = document.getElementById('terType');
      rt.terDraftPts.forEach(function (pt, idx) {
        const p = w2s(pt[0], pt[1]);
        if (idx === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y);
      });
      c.strokeStyle = (terTypeEl && NH.TERRAIN_COLORS[terTypeEl.value]) || '#fff';
      c.lineWidth = 2.5; c.setLineDash([5, 4]); c.stroke(); c.setLineDash([]);
      rt.terDraftPts.forEach(function (pt) {
        const p = w2s(pt[0], pt[1]);
        c.fillStyle = '#fff'; c.beginPath(); c.arc(p.x, p.y, 4, 0, Math.PI * 2); c.fill();
      });
      c.restore();
    }

    if (!isSnapshot && rt.gridBoxDraft) {
      const gb = rt.gridBoxDraft;
      const p1 = w2s(Math.min(gb.x1, gb.x2), Math.max(gb.y1, gb.y2));
      const p2 = w2s(Math.max(gb.x1, gb.x2), Math.min(gb.y1, gb.y2));
      c.save();
      c.fillStyle = 'rgba(212, 162, 76, 0.12)';
      c.strokeStyle = '#f0c26b'; c.lineWidth = 2; c.setLineDash([6, 4]);
      c.fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
      c.strokeRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
      const bw = Math.abs(gb.x2 - gb.x1), bh = Math.abs(gb.y2 - gb.y1);
      haloText(c, NH.fmtKm(bw) + ' × ' + NH.fmtKm(bh) + ' km', (p1.x + p2.x) / 2, p1.y - 10, '#f0c26b', '700 10.5px ui-monospace, monospace');
      c.restore();
    }

    // 11. Fog of War (Offscreen Canvas Compositing)
    if (state.settings.fogEnabled) {
      fogCtx.clearRect(0, 0, w, h);
      fogCtx.fillStyle = 'rgba(4, 8, 14, 0.72)';
      fogCtx.fillRect(0, 0, w, h);
      fogCtx.globalCompositeOperation = 'destination-out';

      for (let i = 0; i < state.towers.length; i++) {
        const tw = state.towers[i];
        if (!tw.active || tw.status !== 'BUILT') continue;
        if (conn.statusById[tw.id] !== 'LINKED') continue;
        const p = w2s(tw.x, tw.y);
        fogCtx.beginPath(); fogCtx.arc(p.x, p.y, 300 * cam.scale, 0, Math.PI * 2); fogCtx.fill();
      }
      for (let i = 0; i < state.locations.length; i++) {
        const loc = state.locations[i];
        if (loc.status !== 'BUILT') continue;
        if (['Capital', 'Province', 'Vassal', 'Base'].includes(loc.type)) {
          const p = w2s(loc.x, loc.y);
          fogCtx.beginPath(); fogCtx.arc(p.x, p.y, 60 * cam.scale, 0, Math.PI * 2); fogCtx.fill();
        }
      }
      for (let i = 0; i < state.fogReveals.length; i++) {
        const rev = state.fogReveals[i];
        const p = w2s(rev.x, rev.y);
        fogCtx.beginPath(); fogCtx.arc(p.x, p.y, rev.r * cam.scale, 0, Math.PI * 2); fogCtx.fill();
      }
      fogCtx.globalCompositeOperation = 'source-over';
      c.drawImage(fogCanvas, 0, 0, w, h);
    }

    // 12. Cities & Locations
    if (state.settings.showCities) {
      for (let i = 0; i < state.locations.length; i++) {
        const loc = state.locations[i];
        const p = w2s(loc.x, loc.y);
        if (p.x < -80 || p.x > w + 80 || p.y < -80 || p.y > h + 80) continue;
        const st = NH.CITY_STYLES[loc.type] || NH.CITY_STYLES.Landmark;
        const isSel = loc.id === rt.selectedCityId;
        drawPinShape(c, p.x, p.y, st.shape, st.color, isSel, loc.status === 'PLANNED');

        const isMinor = ['Ruins', 'Base', 'Landmark', 'Resource'].includes(loc.type);
        const showLbl = isSel || state.settings.forceLabels || !isMinor || cam.scale >= 0.35;
        if (showLbl) {
          const clean = loc.name.replace(/\s*\(#[^)]+\)/g, '');
          const lbl = loc.status === 'PLANNED' ? (clean + ' [PLANNED]') : clean;
          haloText(c, lbl, p.x, p.y - 13, isSel ? '#f0c26b' : '#e2e8f0', isSel ? '700 11px -apple-system, sans-serif' : '600 10.5px -apple-system, sans-serif');
        }
      }
    }

    // 13. Non-Saved Range-Circle Planning Preview
    if (!isSnapshot && rt.rangeCircle.active) {
      const rc = rt.rangeCircle;
      const p = w2s(rc.x, rc.y);
      const rPx = rc.r * cam.scale;
      c.save();
      c.beginPath(); c.arc(p.x, p.y, rPx, 0, Math.PI * 2);
      c.fillStyle = 'rgba(56, 189, 248, 0.08)'; c.fill();
      c.strokeStyle = '#38bdf8'; c.lineWidth = 1.8; c.setLineDash([8, 5]); c.stroke();
      c.setLineDash([]);
      c.fillStyle = '#38bdf8'; c.beginPath(); c.arc(p.x, p.y, 4.5, 0, Math.PI * 2); c.fill();
      haloText(c, 'Preview: ' + NH.fmtKm(rc.r) + ' km @ (' + rc.x + ', ' + rc.y + ')', p.x, p.y - rPx - 10, '#7dd3fc', '700 10.5px ui-monospace, monospace');
      c.restore();
    }

    // 14. Snap Indicator (Road / Ring / Ruler / Range Circle / Exact Knife)
    if (!isSnapshot && rt.snapPreview) {
      const p = w2s(rt.snapPreview.x, rt.snapPreview.y);
      c.save();
      c.beginPath(); c.arc(p.x, p.y, 11, 0, Math.PI * 2);
      c.strokeStyle = rt.toolMode === 'eraser' ? '#ef4444' : '#22c55e';
      c.lineWidth = 2; c.stroke();
      c.restore();
    }

    // 15. Eraser Brush Cursor (Red Dashed Circle) or Knife Indicator
    if (!isSnapshot && rt.toolMode === 'eraser' && rt.eraser.cursorWorld) {
      const ep = w2s(rt.eraser.cursorWorld.x, rt.eraser.cursorWorld.y);
      c.save();
      if (rt.eraser.subMode === 'brush') {
        const rPx = Math.max(4, rt.eraser.radiusKm * cam.scale);
        c.beginPath(); c.arc(ep.x, ep.y, rPx, 0, Math.PI * 2);
        c.fillStyle = 'rgba(239, 68, 68, 0.14)'; c.fill();
        c.strokeStyle = '#ef4444'; c.lineWidth = 1.8; c.setLineDash([6, 4]); c.stroke();
        c.setLineDash([]);
        c.strokeStyle = '#fca5a5'; c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(ep.x - 5, ep.y); c.lineTo(ep.x + 5, ep.y);
        c.moveTo(ep.x, ep.y - 5); c.lineTo(ep.x, ep.y + 5);
        c.stroke();
      } else {
        // Exact Knife crosshair
        c.strokeStyle = '#ef4444'; c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(ep.x - 10, ep.y - 10); c.lineTo(ep.x + 10, ep.y + 10);
        c.moveTo(ep.x + 10, ep.y - 10); c.lineTo(ep.x - 10, ep.y + 10);
        c.stroke();
      }
      c.restore();
    }

    // 16. Distance Ruler
    if (!isSnapshot && rt.toolMode === 'ruler' && rt.rulerPts.length) {
      c.save();
      c.beginPath();
      rt.rulerPts.forEach(function (pt, idx) {
        const p = w2s(pt[0], pt[1]);
        if (idx === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y);
      });
      c.strokeStyle = '#f0c26b'; c.lineWidth = 2.2; c.setLineDash([6, 4]); c.stroke(); c.setLineDash([]);
      rt.rulerPts.forEach(function (pt, idx) {
        const p = w2s(pt[0], pt[1]);
        c.fillStyle = '#f0c26b'; c.beginPath(); c.arc(p.x, p.y, 4.5, 0, Math.PI * 2); c.fill();
        if (idx > 0) {
          const prev = w2s(rt.rulerPts[idx - 1][0], rt.rulerPts[idx - 1][1]);
          const d = Math.round(NH.distKm(rt.rulerPts[idx - 1][0], rt.rulerPts[idx - 1][1], pt[0], pt[1]));
          haloText(c, NH.fmtKm(d) + ' km', (prev.x + p.x) / 2, (prev.y + p.y) / 2 - 10, '#f0c26b', '700 11px ui-monospace, monospace');
        }
      });
      c.restore();
    }

    // 17. Active Crosshair
    if (!isSnapshot && rt.selectedCoord) {
      const p = w2s(rt.selectedCoord.x, rt.selectedCoord.y);
      c.save();
      c.strokeStyle = '#f0c26b'; c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(p.x - 12, p.y); c.lineTo(p.x - 4, p.y);
      c.moveTo(p.x + 4, p.y);  c.lineTo(p.x + 12, p.y);
      c.moveTo(p.x, p.y - 12); c.lineTo(p.x, p.y - 4);
      c.moveTo(p.x, p.y + 4);  c.lineTo(p.x, p.y + 12);
      c.stroke();

      const now = performance.now();
      if (now < rt.pulseUntil) {
        const prog = 1 - (rt.pulseUntil - now) / 1300;
        const pr = 10 + (prog * 36) % 36;
        c.beginPath(); c.arc(p.x, p.y, pr, 0, Math.PI * 2);
        c.strokeStyle = 'rgba(240, 194, 107, ' + Math.max(0, 1 - pr / 46) + ')';
        c.lineWidth = 2; c.stroke();
        requestAnimationFrame(NH.render);
      }
      c.restore();
    }
  };

  NH.updateScaleBar = function () {
    const scale = NH.runtime.cam.scale;
    const barKm = scale < 0.18 ? 500 : scale < 0.45 ? 200 : scale < 1.0 ? 100 : 50;
    const px = Math.max(24, Math.min(220, Math.round(barKm * scale)));
    const st = document.getElementById('scaleText'), sl = document.getElementById('scaleLine');
    if (st) st.textContent = NH.fmtKm(barKm) + ' km';
    if (sl) sl.style.width = px + 'px';
  };

  NH.render = function () {
    const canvas = NH.canvas, ctx = NH.ctx;
    if (!canvas || !ctx) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w > 0 && h > 0) {
      NH.renderScene(ctx, w, h, false);
      NH.updateScaleBar();
    }
  };

  NH.exportPngSnapshot = function () {
    const canvas = NH.canvas;
    if (!canvas) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const snap = document.createElement('canvas');
    snap.width = w * 2; snap.height = h * 2;
    const sc = snap.getContext('2d');
    sc.scale(2, 2);
    NH.renderScene(sc, w, h, true);

    sc.fillStyle = 'rgba(10, 15, 24, 0.9)'; sc.fillRect(14, 14, 325, 44);
    sc.strokeStyle = 'rgba(212, 162, 76, 0.65)'; sc.lineWidth = 1; sc.strokeRect(14, 14, 325, 44);
    sc.fillStyle = '#f0c26b'; sc.font = '700 13px sans-serif'; sc.textAlign = 'left';
    sc.fillText('OLD LANDS — SOVEREIGN NERVE HALL (v2.3)', 24, 33);
    sc.fillStyle = '#94a3b8'; sc.font = '10.5px ui-monospace, monospace';
    sc.fillText('Origin: Eternal Citadel (0,0) • ' + new Date().toISOString().slice(0, 10), 24, 49);

    const scale = NH.runtime.cam.scale;
    const barKm = scale < 0.18 ? 500 : scale < 0.45 ? 200 : scale < 1.0 ? 100 : 50;
    const barPx = Math.max(24, Math.min(220, Math.round(barKm * scale)));
    sc.fillStyle = 'rgba(10, 15, 24, 0.9)'; sc.fillRect(14, h - 42, Math.max(95, barPx + 24), 28);
    sc.strokeStyle = '#f0c26b'; sc.lineWidth = 2;
    sc.beginPath(); sc.moveTo(24, h - 22); sc.lineTo(24 + barPx, h - 22); sc.stroke();
    sc.fillStyle = '#e2e8f0'; sc.font = '700 10.5px ui-monospace, monospace';
    sc.fillText(NH.fmtKm(barKm) + ' km', 24, h - 29);

    const a = document.createElement('a');
    a.href = snap.toDataURL('image/png');
    a.download = 'old_lands_snapshot_v2_3.png';
    a.click();
    if (NH.showToast) NH.showToast('Downloaded old_lands_snapshot_v2_3.png');
  };
})();
