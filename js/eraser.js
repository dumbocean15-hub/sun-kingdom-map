/* js/eraser.js — Universal Layer-Filtered Brush Eraser & Exact Knife Splitter */
(function () {
  'use strict';
  const NH = (window.NerveHall = window.NerveHall || {});

  NH.isRoadAllowedByEraser = function (rd) {
    const L = NH.runtime.eraser.layers;
    if (rd.type === 'PowerCable') return !!L.powerSpines;
    if (rd.type === 'Tunnel' || rd.type === 'Pipeline') return !!L.tunnelsPipes;
    return !!L.surfaceRoads;
  };

  /* Clip a polyline against circle (ex, ey, er), returning { modified, pieces: [pts, ...] } */
  function clipPolylineByCircle(pts, ex, ey, er, simplifyAfter) {
    if (!pts || pts.length < 2) return { modified: false, pieces: [] };
    let modified = false;
    const rawSegs = [];

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const rem = NH.segCircleClipOutside(a, b, ex, ey, er);
      if (rem.length === 1 &&
          Math.abs(rem[0][0][0] - a[0]) < 1e-6 && Math.abs(rem[0][0][1] - a[1]) < 1e-6 &&
          Math.abs(rem[0][1][0] - b[0]) < 1e-6 && Math.abs(rem[0][1][1] - b[1]) < 1e-6) {
        rawSegs.push([a, b]);
      } else {
        modified = true;
        for (let k = 0; k < rem.length; k++) rawSegs.push(rem[k]);
      }
    }

    if (!modified) return { modified: false, pieces: [pts] };

    // Stitch contiguous sub-segments into clean polylines
    const chains = [];
    for (let i = 0; i < rawSegs.length; i++) {
      const s = rawSegs[i];
      if (!chains.length) {
        chains.push([s[0], s[1]]);
      } else {
        const cur = chains[chains.length - 1];
        const lastPt = cur[cur.length - 1];
        if (NH.distKm(lastPt[0], lastPt[1], s[0][0], s[0][1]) <= 0.35) {
          cur.push(s[1]);
        } else {
          chains.push([s[0], s[1]]);
        }
      }
    }

    const pieces = [];
    for (let i = 0; i < chains.length; i++) {
      let ch = chains[i];
      if (NH.polylineLength(ch) < 2) continue;
      if (simplifyAfter && ch.length > 4) ch = NH.simplifyPolyline(ch, 0.35);
      pieces.push(ch);
    }
    return { modified: true, pieces: pieces };
  }

  /* Clip a circular ring road against eraser circle (ex, ey, er) into 0 or 1 smooth open arc */
  function clipRingByCircle(ring, ex, ey, er) {
    const cx = ring.cx, cy = ring.cy, R = ring.r;
    const d = NH.distKm(ex, ey, cx, cy);

    // Completely outside OR eraser strictly inside ring hole without touching rim
    if (d >= R + er - 1e-6 || d + er < R - 1e-6) {
      return { modified: false, pieces: null };
    }
    // Eraser covers entire ring
    if (d + R <= er + 1e-6) {
      return { modified: true, pieces: [] };
    }
    // Exact circle-circle rim intersection
    let cosAlpha = (R * R + d * d - er * er) / (2 * R * d);
    cosAlpha = Math.max(-1, Math.min(1, cosAlpha));
    const alpha = Math.acos(cosAlpha);
    const theta0 = Math.atan2(ey - cy, ex - cx);

    const startA = theta0 + alpha;
    const endA = theta0 - alpha + Math.PI * 2;
    const arcPts = NH.sampleArc(cx, cy, R, startA, endA, 4);
    if (NH.polylineLength(arcPts) < 3) {
      return { modified: true, pieces: [] };
    }
    return { modified: true, pieces: [arcPts] };
  }

  function stripPartSuffix(name) {
    return String(name || 'Route').replace(/\s*\([A-Z]\)$|\s*\(Part\s*\d+\)$/i, '');
  }

  function ensureUndoForStroke(strokeState) {
    if (strokeState && !strokeState.pushedUndo) {
      NH.pushUndo();
      strokeState.pushedUndo = true;
    }
  }

  /* Mode A — Brush Eraser at world point (ex, ey). 1 swipe = 1 Undo step via strokeState. */
  NH.applyBrushAt = function (ex, ey, strokeState) {
    const er = NH.runtime.eraser.radiusKm;
    const L = NH.runtime.eraser.layers;
    let changed = false;

    // 1. Roads / Power Spines / Tunnels & Pipelines
    if (L.surfaceRoads || L.powerSpines || L.tunnelsPipes) {
      const nextRoads = [];
      for (let i = 0; i < NH.state.roads.length; i++) {
        const rd = NH.state.roads[i];
        if (!NH.isRoadAllowedByEraser(rd)) { nextRoads.push(rd); continue; }

        if (rd.shape === 'ring' && rd.ring) {
          const res = clipRingByCircle(rd.ring, ex, ey, er);
          if (!res.modified) {
            nextRoads.push(rd);
          } else {
            ensureUndoForStroke(strokeState);
            changed = true;
            for (let k = 0; k < res.pieces.length; k++) {
              nextRoads.push({
                id: k === 0 ? rd.id : NH.uid('rd'),
                name: rd.name,
                type: rd.type,
                shape: 'straight',
                status: rd.status,
                points: res.pieces[k]
                // batchId intentionally detached
              });
            }
          }
        } else {
          const wasCurved = rd.shape === 'curved';
          const srcPts = wasCurved ? NH.getRoadSampledPoints(rd) : (rd.points || []);
          const res = clipPolylineByCircle(srcPts, ex, ey, er, wasCurved);
          if (!res.modified) {
            nextRoads.push(rd);
          } else {
            ensureUndoForStroke(strokeState);
            changed = true;
            const base = stripPartSuffix(rd.name);
            const labels = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
            for (let k = 0; k < res.pieces.length; k++) {
              const nm = res.pieces.length === 1 ? rd.name : (base + ' (' + (labels[k] || (k + 1)) + ')');
              nextRoads.push({
                id: k === 0 ? rd.id : NH.uid('rd'),
                name: nm,
                type: rd.type,
                shape: 'straight',
                status: rd.status,
                points: res.pieces[k]
                // batchId intentionally detached
              });
            }
          }
        }
      }
      if (changed) NH.state.roads = nextRoads;
    }

    // 2. Terrain (polylines trimmed/split; circle zones delete ONLY if center or rim touched)
    if (L.terrain) {
      let terChanged = false;
      const nextTerrain = [];
      for (let i = 0; i < NH.state.terrain.length; i++) {
        const tf = NH.state.terrain[i];
        if (tf.shape === 'circle') {
          const d = NH.distKm(ex, ey, tf.cx || 0, tf.cy || 0);
          const hitCenter = d <= er;
          const hitRim = Math.abs(d - (tf.radius || 0)) <= er;
          if (hitCenter || hitRim) {
            ensureUndoForStroke(strokeState);
            terChanged = true;
            changed = true;
          } else {
            nextTerrain.push(tf);
          }
        } else {
          const res = clipPolylineByCircle(tf.points || [], ex, ey, er, false);
          if (!res.modified) {
            nextTerrain.push(tf);
          } else {
            ensureUndoForStroke(strokeState);
            terChanged = true;
            changed = true;
            const base = stripPartSuffix(tf.name);
            const labels = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
            for (let k = 0; k < res.pieces.length; k++) {
              nextTerrain.push(Object.assign({}, tf, {
                id: k === 0 ? tf.id : NH.uid('ter'),
                name: res.pieces.length === 1 ? tf.name : (base + ' (' + (labels[k] || (k + 1)) + ')'),
                points: res.pieces[k]
              }));
            }
          }
        }
      }
      if (terChanged) NH.state.terrain = nextTerrain;
    }

    // 3. Towers & Seismic Rings (pins delete if center inside circle)
    if (L.towersSeismic) {
      const keepT = [];
      let twDel = false;
      for (let i = 0; i < NH.state.towers.length; i++) {
        const t = NH.state.towers[i];
        if (NH.distKm(ex, ey, t.x, t.y) <= er) {
          ensureUndoForStroke(strokeState);
          twDel = true; changed = true;
        } else {
          keepT.push(t);
        }
      }
      if (twDel) NH.state.towers = keepT;

      const keepS = [];
      let srDel = false;
      for (let i = 0; i < NH.state.seismicRings.length; i++) {
        const sr = NH.state.seismicRings[i];
        if (NH.distKm(ex, ey, sr.x, sr.y) <= er) {
          ensureUndoForStroke(strokeState);
          srDel = true; changed = true;
        } else {
          keepS.push(sr);
        }
      }
      if (srDel) NH.state.seismicRings = keepS;
    }

    // 4. Cities / Bases (pins delete if center inside circle)
    if (L.cities) {
      const keepL = [];
      let locDel = false;
      for (let i = 0; i < NH.state.locations.length; i++) {
        const loc = NH.state.locations[i];
        if (NH.distKm(ex, ey, loc.x, loc.y) <= er) {
          ensureUndoForStroke(strokeState);
          locDel = true; changed = true;
          if (NH.runtime.selectedCityId === loc.id) NH.runtime.selectedCityId = null;
        } else {
          keepL.push(loc);
        }
      }
      if (locDel) NH.state.locations = keepL;
    }

    if (changed) {
      if (strokeState) strokeState.modified = true;
      NH.purgeEmptyBatches();
      NH.render();
    }
    return changed;
  };

  /* Interpolated brush swipe so rapid mouse/finger drags never leave gaps */
  NH.applyBrushSegment = function (x1, y1, x2, y2, strokeState) {
    const d = NH.distKm(x1, y1, x2, y2);
    const step = Math.max(2, NH.runtime.eraser.radiusKm * 0.45);
    if (d <= step) return NH.applyBrushAt(x2, y2, strokeState);
    const n = Math.min(60, Math.ceil(d / step));
    let any = false;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (NH.applyBrushAt(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, strokeState)) any = true;
    }
    return any;
  };

  /* Snap finder for Exact Knife: Cities, Towers, and Route Intersections */
  NH.findKnifeSnapTarget = function (sx, sy) {
    let best = null, bestD = 16;

    // 1. Cities
    for (let i = 0; i < NH.state.locations.length; i++) {
      const l = NH.state.locations[i];
      const p = NH.worldToScreen(l.x, l.y);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bestD) { bestD = d; best = { x: l.x, y: l.y, label: l.name, kind: 'city' }; }
    }

    // 2. Towers
    for (let i = 0; i < NH.state.towers.length; i++) {
      const t = NH.state.towers[i];
      if (!t.active) continue;
      const p = NH.worldToScreen(t.x, t.y);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bestD) { bestD = d; best = { x: t.x, y: t.y, label: t.name, kind: 'tower' }; }
    }

    // 3. Nearby Route-vs-Route Intersections
    const wpt = NH.screenToWorld(sx, sy);
    const searchKm = 30 / NH.runtime.cam.scale;
    const nearbyRoads = [];
    for (let i = 0; i < NH.state.roads.length; i++) {
      const rd = NH.state.roads[i];
      const pts = NH.getRoadSampledPoints(rd);
      if (pts.length >= 2 && NH.pointToPolylineDist(wpt.x, wpt.y, pts).dist <= searchKm) {
        nearbyRoads.push({ rd: rd, pts: pts });
      }
    }
    for (let a = 0; a < nearbyRoads.length; a++) {
      for (let b = a + 1; b < nearbyRoads.length; b++) {
        if (NH.isSubterraneanRoute(nearbyRoads[a].rd.type) !== NH.isSubterraneanRoute(nearbyRoads[b].rd.type)) continue;
        const pA = nearbyRoads[a].pts, pB = nearbyRoads[b].pts;
        for (let i = 0; i < pA.length - 1; i++) {
          for (let j = 0; j < pB.length - 1; j++) {
            const inter = NH.segIntersect(pA[i], pA[i + 1], pB[j], pB[j + 1]);
            if (inter) {
              const sp = NH.worldToScreen(inter[0], inter[1]);
              const d = Math.hypot(sp.x - sx, sp.y - sy);
              if (d < bestD) {
                bestD = d;
                best = { x: inter[0], y: inter[1], label: 'Intersection', kind: 'intersection' };
              }
            }
          }
        }
      }
    }
    return best;
  };

  /* Mode B — Exact Knife (Split-at-Point, zero gap) */
  NH.applyKnifeAt = function (sx, sy) {
    const snap = NH.findKnifeSnapTarget(sx, sy);
    const wpt = snap ? { x: snap.x, y: snap.y } : NH.screenToWorld(sx, sy);
    const maxKm = Math.max(4, 15 / NH.runtime.cam.scale);
    const L = NH.runtime.eraser.layers;

    let bestHit = null;

    // Search allowed roads/rings
    for (let i = 0; i < NH.state.roads.length; i++) {
      const rd = NH.state.roads[i];
      if (!NH.isRoadAllowedByEraser(rd)) continue;
      if (rd.shape === 'ring' && rd.ring) {
        const dRim = Math.abs(NH.distKm(wpt.x, wpt.y, rd.ring.cx, rd.ring.cy) - rd.ring.r);
        if (dRim <= maxKm && (!bestHit || dRim < bestHit.dist)) {
          bestHit = { kind: 'ring', index: i, obj: rd, dist: dRim };
        }
      } else {
        const pts = rd.shape === 'curved' ? NH.getRoadSampledPoints(rd) : (rd.points || []);
        if (pts.length < 2) continue;
        const res = NH.pointToPolylineDist(wpt.x, wpt.y, pts);
        if (res.dist <= maxKm && (!bestHit || res.dist < bestHit.dist)) {
          bestHit = { kind: 'road', index: i, obj: rd, pts: pts, res: res, dist: res.dist };
        }
      }
    }

    // Search allowed terrain polylines
    if (L.terrain) {
      for (let i = 0; i < NH.state.terrain.length; i++) {
        const tf = NH.state.terrain[i];
        if (tf.shape === 'circle' || !tf.points || tf.points.length < 2) continue;
        const res = NH.pointToPolylineDist(wpt.x, wpt.y, tf.points);
        if (res.dist <= maxKm && (!bestHit || res.dist < bestHit.dist)) {
          bestHit = { kind: 'terrain', index: i, obj: tf, pts: tf.points, res: res, dist: res.dist };
        }
      }
    }

    if (!bestHit) {
      NH.showToast('Knife: Click closer to an allowed route, ring, or terrain line');
      return false;
    }

    if (bestHit.kind === 'ring') {
      const rd = bestHit.obj;
      const cx = rd.ring.cx, cy = rd.ring.cy, r = rd.ring.r;
      const theta = Math.atan2(wpt.y - cy, wpt.x - cx);
      const cutX = Math.round(cx + Math.cos(theta) * r);
      const cutY = Math.round(cy + Math.sin(theta) * r);
      const arc1 = NH.sampleArc(cx, cy, r, theta, theta + Math.PI, 4);
      const arc2 = NH.sampleArc(cx, cy, r, theta + Math.PI, theta + Math.PI * 2, 4);
      const base = stripPartSuffix(rd.name);

      NH.pushUndo();
      NH.state.roads.splice(bestHit.index, 1,
        { id: rd.id, name: base + ' (A)', type: rd.type, shape: 'straight', status: rd.status, points: arc1 },
        { id: NH.uid('rd'), name: base + ' (B)', type: rd.type, shape: 'straight', status: rd.status, points: arc2 }
      );
      NH.purgeEmptyBatches();
      NH.saveState();
      NH.refreshAll();
      NH.showToast('Sliced ring "' + base + '" into 2 arcs at (' + cutX + ', ' + cutY + ')');
      return true;
    }

    // Polyline road or terrain zero-gap split
    const pts = bestHit.pts;
    const res = bestHit.res;
    const totLen = NH.polylineLength(pts);
    if (res.along < 1 || totLen - res.along < 1) {
      NH.showToast('Knife: Too close to endpoint to split');
      return false;
    }

    const cutPt = [Math.round(res.proj[0] * 10) / 10, Math.round(res.proj[1] * 10) / 10];
    let p1 = pts.slice(0, res.segIdx + 1);
    if (NH.distKm(p1[p1.length - 1][0], p1[p1.length - 1][1], cutPt[0], cutPt[1]) > 0.1) p1.push(cutPt);
    let p2 = [cutPt].concat(pts.slice(res.segIdx + 1));
    if (p2.length >= 2 && NH.distKm(p2[0][0], p2[0][1], p2[1][0], p2[1][1]) <= 0.1) p2.splice(1, 1);

    if (p1.length < 2 || p2.length < 2) {
      NH.showToast('Knife: Segment too short to split');
      return false;
    }

    if (bestHit.kind === 'road' && bestHit.obj.shape === 'curved') {
      p1 = NH.simplifyPolyline(p1, 0.35);
      p2 = NH.simplifyPolyline(p2, 0.35);
    }

    NH.pushUndo();
    const base = stripPartSuffix(bestHit.obj.name);
    if (bestHit.kind === 'road') {
      const rd = bestHit.obj;
      NH.state.roads.splice(bestHit.index, 1,
        { id: rd.id, name: base + ' (A)', type: rd.type, shape: 'straight', status: rd.status, points: p1 },
        { id: NH.uid('rd'), name: base + ' (B)', type: rd.type, shape: 'straight', status: rd.status, points: p2 }
      );
    } else {
      const tf = bestHit.obj;
      NH.state.terrain.splice(bestHit.index, 1,
        Object.assign({}, tf, { id: tf.id, name: base + ' (A)', points: p1 }),
        Object.assign({}, tf, { id: NH.uid('ter'), name: base + ' (B)', points: p2 })
      );
    }

    NH.purgeEmptyBatches();
    NH.saveState();
    NH.refreshAll();
    NH.showToast('Split "' + base + '" at (' + Math.round(cutPt[0]) + ', ' + Math.round(cutPt[1]) + ')');
    return true;
  };

  NH.syncEraserUI = function () {
    const $ = NH.$;
    const er = NH.runtime.eraser;
    const panel = $('eraserPanel');
    if (panel) panel.style.display = NH.runtime.toolMode === 'eraser' ? 'block' : 'none';
    if ($('btnEraserModeBrush')) $('btnEraserModeBrush').classList.toggle('btn-active', er.subMode === 'brush');
    if ($('btnEraserModeKnife')) $('btnEraserModeKnife').classList.toggle('btn-active', er.subMode === 'knife');
    if ($('eraserRadiusWrap')) $('eraserRadiusWrap').style.display = er.subMode === 'brush' ? 'block' : 'none';
    if ($('eraserRadius')) $('eraserRadius').value = er.radiusKm;
    if ($('eraserRadiusVal')) $('eraserRadiusVal').textContent = er.radiusKm + ' km';
    if ($('erSurfaceRoads')) $('erSurfaceRoads').checked = er.layers.surfaceRoads;
    if ($('erPowerSpines')) $('erPowerSpines').checked = er.layers.powerSpines;
    if ($('erTunnelsPipes')) $('erTunnelsPipes').checked = er.layers.tunnelsPipes;
    if ($('erTerrain')) $('erTerrain').checked = er.layers.terrain;
    if ($('erTowersSeismic')) $('erTowersSeismic').checked = er.layers.towersSeismic;
    if ($('erCities')) $('erCities').checked = er.layers.cities;

    if (NH.canvas) {
      NH.canvas.classList.toggle('eraser-cursor', NH.runtime.toolMode === 'eraser' && er.subMode === 'brush');
    }
  };

  NH.initEraserUI = function () {
    const on = NH.on;
    const er = NH.runtime.eraser;

    on('btnEraserDone', 'click', function () { NH.setToolMode('pan'); });
    on('btnEraserModeBrush', 'click', function () {
      er.subMode = 'brush';
      NH.syncEraserUI();
      if (NH.updateModeBanner) NH.updateModeBanner();
      NH.render();
    });
    on('btnEraserModeKnife', 'click', function () {
      er.subMode = 'knife';
      NH.syncEraserUI();
      if (NH.updateModeBanner) NH.updateModeBanner();
      NH.render();
    });
    on('eraserRadius', 'input', function (e) {
      er.radiusKm = Math.max(5, Math.min(100, Number(e.target.value) || 25));
      NH.syncEraserUI();
      NH.render();
    });

    const mapLayer = [
      ['erSurfaceRoads', 'surfaceRoads'],
      ['erPowerSpines', 'powerSpines'],
      ['erTunnelsPipes', 'tunnelsPipes'],
      ['erTerrain', 'terrain'],
      ['erTowersSeismic', 'towersSeismic'],
      ['erCities', 'cities']
    ];
    mapLayer.forEach(function (pair) {
      on(pair[0], 'change', function (e) {
        er.layers[pair[1]] = e.target.checked;
      });
    });
  };
})();
