/* js/geometry.js — Spatial Transforms, Coastline Clipping, Circle Math, Routes & #B13 BFS */
(function () {
  'use strict';
  const NH = (window.NerveHall = window.NerveHall || {});

  NH.uid = function (p) {
    return p + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  };

  NH.distKm = function (x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
  };

  NH.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  NH.fmtCoord = function (x, y) {
    return '(' + (x >= 0 ? '+' : '') + x + ', ' + (y >= 0 ? '+' : '') + y + ')';
  };

  NH.fmtKm = function (val) {
    const n = Math.round(Number(val) || 0);
    return n.toLocaleString('en-US');
  };

  NH.fmtHrs = function (km, kph) {
    const h = km / kph;
    return h < 1 ? Math.round(h * 60) + 'm' : h.toFixed(1) + 'h';
  };

  NH.worldToScreen = function (wx, wy) {
    const c = NH.canvas;
    const cam = NH.runtime.cam;
    const w = c ? c.clientWidth : 800;
    const h = c ? c.clientHeight : 600;
    return {
      x: (wx - cam.x) * cam.scale + w / 2,
      y: -(wy - cam.y) * cam.scale + h / 2
    };
  };

  NH.screenToWorld = function (sx, sy) {
    const c = NH.canvas;
    const cam = NH.runtime.cam;
    const w = c ? c.clientWidth : 800;
    const h = c ? c.clientHeight : 600;
    return {
      x: (sx - w / 2) / cam.scale + cam.x,
      y: -(sy - h / 2) / cam.scale + cam.y
    };
  };

  NH.bearing16 = function (dx, dy) {
    if (Math.hypot(dx, dy) < 0.5) return 'Origin';
    const deg = (90 - Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
    const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
    return dirs[Math.round(deg / 22.5) % 16];
  };

  NH.coastXAtY = function (y) {
    const coast = NH.COASTLINE;
    if (y >= coast[0][1]) return coast[0][0];
    if (y <= coast[coast.length - 1][1]) return coast[coast.length - 1][0];
    for (let i = 0; i < coast.length - 1; i++) {
      const a = coast[i], b = coast[i + 1];
      if (y <= a[1] && y >= b[1]) {
        const t = (a[1] - y) / ((a[1] - b[1]) || 1);
        return a[0] + t * (b[0] - a[0]);
      }
    }
    return 225;
  };

  /* Exact analytical Y-interval clipping of a vertical line at X against COASTLINE.
     Returns sorted merged array of [yStart, yEnd] segments strictly on land (x <= coastXAtY(y)). */
  NH.getCoastlineValidYSegments = function (x, minY, maxY) {
    if (minY >= maxY) return [];
    const coast = NH.COASTLINE;
    const rawSegs = [];

    // Build piecewise segments covering (-Infinity..+Infinity)
    const pieces = [];
    pieces.push({ yHi: Infinity, xHi: coast[0][0], yLo: coast[0][1], xLo: coast[0][0] });
    for (let i = 0; i < coast.length - 1; i++) {
      pieces.push({
        yHi: coast[i][1], xHi: coast[i][0],
        yLo: coast[i + 1][1], xLo: coast[i + 1][0]
      });
    }
    const last = coast[coast.length - 1];
    pieces.push({ yHi: last[1], xHi: last[0], yLo: -Infinity, xLo: last[0] });

    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      const yA = Math.max(minY, p.yLo);
      const yB = Math.min(maxY, p.yHi);
      if (yA >= yB - 1e-9) continue;

      const xAt = function (yy) {
        if (!isFinite(p.yHi) || !isFinite(p.yLo) || Math.abs(p.yHi - p.yLo) < 1e-9) return p.xHi;
        const t = (p.yHi - yy) / (p.yHi - p.yLo);
        return p.xHi + t * (p.xLo - p.xHi);
      };

      const cA = xAt(yA);
      const cB = xAt(yB);
      const okA = x <= cA + 1e-9;
      const okB = x <= cB + 1e-9;

      if (okA && okB) {
        rawSegs.push([yA, yB]);
      } else if (okA !== okB) {
        // Solve linear interpolation for exact crossing Y where coastX(y) == x
        const frac = (x - cA) / ((cB - cA) || 1);
        const yCross = yA + frac * (yB - yA);
        if (okA) rawSegs.push([yA, yCross]);
        else rawSegs.push([yCross, yB]);
      }
    }

    if (!rawSegs.length) return [];
    rawSegs.sort(function (a, b) { return a[0] - b[0]; });
    const merged = [rawSegs[0].slice()];
    for (let i = 1; i < rawSegs.length; i++) {
      const prev = merged[merged.length - 1];
      if (rawSegs[i][0] <= prev[1] + 1e-4) {
        prev[1] = Math.max(prev[1], rawSegs[i][1]);
      } else {
        merged.push(rawSegs[i].slice());
      }
    }
    return merged.filter(function (s) { return (s[1] - s[0]) >= 1; });
  };

  NH.getQuadrant = function (x, y) {
    const B = NH.BOUNDS;
    if (x > NH.coastXAtY(y)) return 'Treacherous Ocean';
    if (y > B.north) return 'Frozen North';
    if (x < B.west || y < B.south) return 'Outside 3,000 km Grid';
    if (x >= B.midX && y >= B.midY) return 'NE QUADRANT';
    if (x < B.midX && y >= B.midY) return 'NW QUADRANT';
    if (x < B.midX && y < B.midY) return 'SW QUADRANT';
    return 'SE QUADRANT (OPEN COASTLINE)';
  };

  NH.sampleCatmullRom = function (pts, segsPerSpan) {
    const segs = segsPerSpan || 14;
    if (!pts || pts.length < 2) return pts || [];
    if (pts.length === 2) return pts;
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let s = 0; s < segs; s++) {
        const t = s / segs, t2 = t * t, t3 = t2 * t;
        const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        out.push([x, y]);
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  };

  NH.sampleRing = function (cx, cy, r, steps) {
    const n = steps || 72;
    const out = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return out;
  };

  NH.sampleArc = function (cx, cy, r, startAngle, endAngle, stepDeg) {
    let sweep = endAngle - startAngle;
    while (sweep <= 0) sweep += Math.PI * 2;
    const degStep = stepDeg || 4;
    const steps = Math.max(4, Math.ceil((sweep * 180 / Math.PI) / degStep));
    const out = [];
    for (let i = 0; i <= steps; i++) {
      const a = startAngle + (i / steps) * sweep;
      out.push([
        Math.round((cx + Math.cos(a) * r) * 10) / 10,
        Math.round((cy + Math.sin(a) * r) * 10) / 10
      ]);
    }
    return out;
  };

  NH.circleFromDiameter = function (x1, y1, x2, y2) {
    const d = NH.distKm(x1, y1, x2, y2);
    if (!isFinite(d) || d < 10) {
      return { ok: false, error: 'Diameter points must be at least 10 km apart.' };
    }
    return {
      ok: true,
      cx: Math.round(((x1 + x2) / 2) * 10) / 10,
      cy: Math.round(((y1 + y2) / 2) * 10) / 10,
      r: Math.round((d / 2) * 10) / 10
    };
  };

  NH.circleFrom3Points = function (x1, y1, x2, y2, x3, y3) {
    if ([x1, y1, x2, y2, x3, y3].some(function (v) { return typeof v !== 'number' || isNaN(v); })) {
      return { ok: false, error: 'Enter valid numeric coordinates for all 3 rim points.' };
    }
    const d = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));
    if (Math.abs(d) < 1e-4) {
      return { ok: false, error: 'Points are collinear or duplicate — cannot form a circle.' };
    }
    const sq1 = x1 * x1 + y1 * y1;
    const sq2 = x2 * x2 + y2 * y2;
    const sq3 = x3 * x3 + y3 * y3;
    const ux = (sq1 * (y2 - y3) + sq2 * (y3 - y1) + sq3 * (y1 - y2)) / d;
    const uy = (sq1 * (x3 - x2) + sq2 * (x1 - x3) + sq3 * (x2 - x1)) / d;
    const r = Math.hypot(x1 - ux, y1 - uy);
    if (!isFinite(r) || r < 5 || r > 5000) {
      return { ok: false, error: 'Resulting radius (' + Math.round(r) + ' km) is out of tactical range (5–5,000 km).' };
    }
    return {
      ok: true,
      cx: Math.round(ux * 10) / 10,
      cy: Math.round(uy * 10) / 10,
      r: Math.round(r * 10) / 10
    };
  };

  NH.getRoadSampledPoints = function (rd) {
    if (rd.shape === 'ring' && rd.ring) return NH.sampleRing(rd.ring.cx, rd.ring.cy, rd.ring.r, 72);
    if (rd.shape === 'curved') return NH.sampleCatmullRom(rd.points || [], 14);
    return rd.points || [];
  };

  NH.polylineLength = function (pts) {
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      total += NH.distKm(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    }
    return total;
  };

  NH.pointToSeg = function (px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    if (l2 === 0) return { dist: Math.hypot(px - x1, py - y1), t: 0, proj: [x1, y1] };
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
    const projX = x1 + t * dx, projY = y1 + t * dy;
    return { dist: Math.hypot(px - projX, py - projY), t: t, proj: [projX, projY] };
  };

  NH.pointToPolylineDist = function (px, py, pts) {
    let bestD = Infinity, bestAlong = 0, bestSegIdx = -1, bestT = 0, bestProj = null, acc = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const segL = NH.distKm(a[0], a[1], b[0], b[1]);
      const res = NH.pointToSeg(px, py, a[0], a[1], b[0], b[1]);
      if (res.dist < bestD) {
        bestD = res.dist;
        bestAlong = acc + res.t * segL;
        bestSegIdx = i;
        bestT = res.t;
        bestProj = res.proj;
      }
      acc += segL;
    }
    return { dist: bestD, along: bestAlong, segIdx: bestSegIdx, t: bestT, proj: bestProj };
  };

  NH.segIntersect = function (a1, a2, b1, b2) {
    const d1x = a2[0] - a1[0], d1y = a2[1] - a1[1];
    const d2x = b2[0] - b1[0], d2y = b2[1] - b1[1];
    const denom = d1x * d2y - d1y * d2x;
    if (Math.abs(denom) < 1e-6) return null;
    const t = ((b1[0] - a1[0]) * d2y - (b1[1] - a1[1]) * d2x) / denom;
    const u = ((b1[0] - a1[0]) * d1y - (b1[1] - a1[1]) * d1x) / denom;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      return [Math.round(a1[0] + t * d1x), Math.round(a1[1] + t * d1y)];
    }
    return null;
  };

  /* Exact analytical line-segment vs circle subtraction: returns 0, 1, or 2 sub-segments OUTSIDE circle (cx,cy,r). */
  NH.segCircleClipOutside = function (a, b, cx, cy, r) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const fx = a[0] - cx, fy = a[1] - cy;
    const A = dx * dx + dy * dy;
    if (A < 1e-9) return [];
    const B = 2 * (fx * dx + fy * dy);
    const C = fx * fx + fy * fy - r * r;
    const disc = B * B - 4 * A * C;

    if (disc <= 0) {
      // No intersection with boundary: either completely outside or completely inside
      const midX = (a[0] + b[0]) * 0.5, midY = (a[1] + b[1]) * 0.5;
      return (Math.hypot(midX - cx, midY - cy) <= r) ? [] : [[a, b]];
    }

    const sq = Math.sqrt(disc);
    const t1 = (-B - sq) / (2 * A);
    const t2 = (-B + sq) / (2 * A);

    // Inside interval on [0, 1] is [max(0, t1), min(1, t2)]
    const inStart = Math.max(0, t1);
    const inEnd = Math.min(1, t2);
    if (inStart >= inEnd - 1e-9) {
      return [[a, b]];
    }

    const out = [];
    const ptAt = function (t) {
      return [
        Math.round((a[0] + t * dx) * 10) / 10,
        Math.round((a[1] + t * dy) * 10) / 10
      ];
    };
    if (inStart > 1e-4) out.push([a, ptAt(inStart)]);
    if (inEnd < 1 - 1e-4) out.push([ptAt(inEnd), b]);
    return out;
  };

  NH.simplifyPolyline = function (pts, tolKm) {
    if (!pts || pts.length <= 2) return pts || [];
    const tol = tolKm || 0.4;
    let maxD = 0, idx = 0;
    const end = pts.length - 1;
    for (let i = 1; i < end; i++) {
      const d = NH.pointToSeg(pts[i][0], pts[i][1], pts[0][0], pts[0][1], pts[end][0], pts[end][1]).dist;
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol) {
      const left = NH.simplifyPolyline(pts.slice(0, idx + 1), tol);
      const right = NH.simplifyPolyline(pts.slice(idx), tol);
      return left.slice(0, -1).concat(right);
    }
    return [pts[0], pts[end]];
  };

  NH.getRoadEndpointLabel = function (rd) {
    if (rd.shape === 'ring' && rd.ring) {
      return 'Ring Center (' + rd.ring.cx + ', ' + rd.ring.cy + '), R = ' + NH.fmtKm(rd.ring.r) + ' km';
    }
    const pts = rd.points || [];
    if (pts.length < 2) return '—';
    const a = pts[0], b = pts[pts.length - 1];
    return '(' + a[0] + ', ' + a[1] + ') -> (' + b[0] + ', ' + b[1] + ')';
  };

  NH.isSubterraneanRoute = function (type) {
    return NH.SUBTERRANEAN_ROUTE_TYPES.has(type);
  };

  NH.isSurfaceRoute = function (type) {
    return NH.PUBLIC_ROUTE_TYPES.has(type);
  };

  /* Returns Set of batch keys `${batchId}__${type}__${status}` that have >= 4 lines (compressed in export). */
  NH.getCompressedRoadBatchKeys = function () {
    const counts = new Map();
    for (let i = 0; i < NH.state.roads.length; i++) {
      const r = NH.state.roads[i];
      if (!r.batchId) continue;
      const key = r.batchId + '__' + r.type + '__' + r.status;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const compressed = new Set();
    counts.forEach(function (cnt, key) { if (cnt >= 4) compressed.add(key); });
    return compressed;
  };

  NH.resolveRouteDisplayName = function (rd, compressedKeys) {
    if (rd.batchId) {
      const key = rd.batchId + '__' + rd.type + '__' + rd.status;
      if (!compressedKeys || compressedKeys.has(key)) {
        const b = NH.state.gridBatches.find(function (x) { return x.id === rd.batchId; });
        if (b) return b.name;
      }
    }
    return rd.name;
  };

  NH.formatConnectedRouteTag = function (rd, compressedKeys) {
    const baseName = NH.resolveRouteDisplayName(rd, compressedKeys);
    const meta = rd.status === 'PLANNED' ? (rd.type + ', PLANNED') : rd.type;
    return baseName + ' [' + meta + ']';
  };

  /* Live dynamic city-to-route connections (<= 10 km public / <= 3 km classified, honoring secret exclusion). */
  NH.getRoadConnectedStops = function (rd) {
    const isPublic = NH.PUBLIC_ROUTE_TYPES.has(rd.type);
    const snapKm = isPublic ? 10 : 3;
    const stops = [];

    if (rd.shape === 'ring' && rd.ring) {
      const cx = rd.ring.cx, cy = rd.ring.cy, r = rd.ring.r;
      for (let i = 0; i < NH.state.locations.length; i++) {
        const loc = NH.state.locations[i];
        if (isPublic && loc.secret) continue;
        const dCenter = NH.distKm(loc.x, loc.y, cx, cy);
        if (Math.abs(dCenter - r) <= snapKm) {
          const ang = (Math.atan2(loc.y - cy, loc.x - cx) + Math.PI * 2) % (Math.PI * 2);
          stops.push({ loc: loc, along: ang });
        }
      }
      stops.sort(function (a, b) { return a.along - b.along; });
      return stops.map(function (s) { return s.loc; });
    }

    const pts = NH.getRoadSampledPoints(rd);
    for (let i = 0; i < NH.state.locations.length; i++) {
      const loc = NH.state.locations[i];
      if (isPublic && loc.secret) continue;
      const r = NH.pointToPolylineDist(loc.x, loc.y, pts);
      if (r.dist <= snapKm) stops.push({ loc: loc, along: r.along });
    }
    stops.sort(function (a, b) { return a.along - b.along; });
    return stops.map(function (s) { return s.loc; });
  };

  NH.getCityConnectedRoutes = function (loc) {
    const list = [];
    for (let i = 0; i < NH.state.roads.length; i++) {
      const rd = NH.state.roads[i];
      const isPublic = NH.PUBLIC_ROUTE_TYPES.has(rd.type);
      if (isPublic && loc.secret) continue;
      const snapKm = isPublic ? 10 : 3;
      let hit = false;
      if (rd.shape === 'ring' && rd.ring) {
        hit = Math.abs(NH.distKm(loc.x, loc.y, rd.ring.cx, rd.ring.cy) - rd.ring.r) <= snapKm;
      } else {
        hit = NH.pointToPolylineDist(loc.x, loc.y, NH.getRoadSampledPoints(rd)).dist <= snapKm;
      }
      if (hit) list.push(rd);
    }
    return list;
  };

  NH.analyzeRoadGeometry = function (rd, includeIntersections) {
    const doInt = includeIntersections !== false;
    const pts = NH.getRoadSampledPoints(rd);
    const lengthKm = rd.shape === 'ring' && rd.ring
      ? Math.round(2 * Math.PI * rd.ring.r)
      : Math.round(NH.polylineLength(pts));
    const stops = NH.getRoadConnectedStops(rd);
    const intersections = [];

    if (doInt) {
      const compressedKeys = NH.getCompressedRoadBatchKeys();
      const rdSub = NH.isSubterraneanRoute(rd.type);
      const seenResolved = new Set();

      for (let k = 0; k < NH.state.roads.length; k++) {
        const other = NH.state.roads[k];
        if (other.id === rd.id) continue;
        // Block false intersections between subterranean (Tunnel/Pipeline/PowerCable) and surface (Highway/Switchback/DirtTrack) routes
        if (rdSub !== NH.isSubterraneanRoute(other.type)) continue;
        if (rd.batchId && other.batchId === rd.batchId) continue;

        const resolvedName = NH.resolveRouteDisplayName(other, compressedKeys);
        if (seenResolved.has(resolvedName)) continue;

        const opts = NH.getRoadSampledPoints(other);
        let found = null;
        for (let i = 0; i < pts.length - 1 && !found; i++) {
          for (let j = 0; j < opts.length - 1 && !found; j++) {
            found = NH.segIntersect(pts[i], pts[i + 1], opts[j], opts[j + 1]);
          }
        }
        if (found) {
          seenResolved.add(resolvedName);
          intersections.push({ name: resolvedName, coord: found });
        }
      }
    }
    return { lengthKm: lengthKm, stops: stops, intersections: intersections };
  };

  /* Helper: do two polylines intersect or meet within tolKm (cable junction)? */
  NH.polylinesTouchOrIntersect = function (ptsA, ptsB, tolKm) {
    const tol = tolKm || 5;
    for (let i = 0; i < ptsA.length - 1; i++) {
      for (let j = 0; j < ptsB.length - 1; j++) {
        if (NH.segIntersect(ptsA[i], ptsA[i + 1], ptsB[j], ptsB[j + 1])) return true;
      }
    }
    // Check endpoint proximity for T-junctions / near-touching cables
    for (let i = 0; i < ptsA.length; i++) {
      if (NH.pointToPolylineDist(ptsA[i][0], ptsA[i][1], ptsB).dist <= tol) return true;
    }
    for (let j = 0; j < ptsB.length; j++) {
      if (NH.pointToPolylineDist(ptsB[j][0], ptsB[j][1], ptsA).dist <= tol) return true;
    }
    return false;
  };

  /* Upgraded #B13 Connectivity BFS:
     Links active [BUILT] towers via <= 250 km wireless hop OR connected graph of intersecting [BUILT] PowerCable polylines. */
  NH.computeTowerConnectivity = function () {
    const map = {};
    const activeBuilt = NH.state.towers.filter(function (t) { return t.active && t.status === 'BUILT'; });
    const builtCables = NH.state.roads
      .filter(function (r) { return r.type === 'PowerCable' && r.status === 'BUILT'; })
      .map(function (r) { return NH.getRoadSampledPoints(r); })
      .filter(function (pts) { return pts.length >= 2; });

    // 1. Build connected components of intersecting/touching [BUILT] PowerCable polylines via Union-Find
    const nC = builtCables.length;
    const parent = [];
    for (let i = 0; i < nC; i++) parent.push(i);
    const find = function (x) {
      while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
      return x;
    };
    const union = function (a, b) {
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent[ra] = rb;
    };

    for (let i = 0; i < nC; i++) {
      for (let j = i + 1; j < nC; j++) {
        if (NH.polylinesTouchOrIntersect(builtCables[i], builtCables[j], 5)) {
          union(i, j);
        }
      }
    }

    // Map each cable component root -> array of attached towers, and whether component touches Citadel (0,0)
    const compTowers = new Map();
    const towerComps = new Map();
    const energizedComps = new Set();

    for (let c = 0; c < nC; c++) {
      const root = find(c);
      if (NH.pointToPolylineDist(0, 0, builtCables[c]).dist <= 10) {
        energizedComps.add(root);
      }
    }

    for (let ti = 0; ti < activeBuilt.length; ti++) {
      const tw = activeBuilt[ti];
      const comps = new Set();
      for (let c = 0; c < nC; c++) {
        if (NH.pointToPolylineDist(tw.x, tw.y, builtCables[c]).dist <= 10) {
          const root = find(c);
          comps.add(root);
          if (!compTowers.has(root)) compTowers.set(root, []);
          compTowers.get(root).push(tw);
        }
      }
      towerComps.set(tw.id, comps);
    }

    // 2. BFS from Citadel core (<= 15 km of (0,0)) + towers on Citadel-energized cable components
    const queue = [];
    const linkedIds = new Set();
    const enqueue = function (tw) {
      if (!linkedIds.has(tw.id)) {
        linkedIds.add(tw.id);
        queue.push(tw);
      }
    };

    for (let i = 0; i < activeBuilt.length; i++) {
      const t = activeBuilt[i];
      if (NH.distKm(t.x, t.y, 0, 0) <= 15) {
        enqueue(t);
      } else {
        const comps = towerComps.get(t.id);
        if (comps) {
          comps.forEach(function (root) {
            if (energizedComps.has(root)) enqueue(t);
          });
        }
      }
    }

    const visitedComps = new Set();
    while (queue.length) {
      const cur = queue.shift();
      // (a) Wireless 250 km relay hops
      for (let i = 0; i < activeBuilt.length; i++) {
        const nxt = activeBuilt[i];
        if (!linkedIds.has(nxt.id) && NH.distKm(cur.x, cur.y, nxt.x, nxt.y) <= 250) {
          enqueue(nxt);
        }
      }
      // (b) Connected PowerCable graph hops
      const comps = towerComps.get(cur.id);
      if (comps) {
        comps.forEach(function (root) {
          if (visitedComps.has(root)) return;
          visitedComps.add(root);
          const list = compTowers.get(root) || [];
          for (let j = 0; j < list.length; j++) enqueue(list[j]);
        });
      }
    }

    for (let i = 0; i < NH.state.towers.length; i++) {
      const t = NH.state.towers[i];
      if (!t.active) { map[t.id] = 'OFFLINE'; continue; }
      if (t.status !== 'BUILT') { map[t.id] = 'PLANNED'; continue; }
      map[t.id] = linkedIds.has(t.id) ? 'LINKED' : 'ISOLATED';
    }
    return { statusById: map };
  };

  NH.getPointCoverage = function (x, y) {
    const conn = NH.computeTowerConnectivity();
    let minD = Infinity;
    for (let i = 0; i < NH.state.towers.length; i++) {
      const t = NH.state.towers[i];
      if (!t.active || t.status !== 'BUILT') continue;
      if (conn.statusById[t.id] !== 'LINKED') continue;
      const d = NH.distKm(x, y, t.x, t.y);
      if (d < minD) minD = d;
    }
    const seismicHit = NH.state.seismicRings.some(function (sr) {
      return sr.active && sr.status === 'BUILT' && NH.distKm(x, y, sr.x, sr.y) <= sr.radius;
    });

    let radarText = 'Outside #B13 Grid';
    if (minD <= 250) radarText = 'Relay + Ground/Air Radar';
    else if (minD <= 300) radarText = 'Ground + Air Radar';
    else if (minD <= 450) radarText = 'Air Radar Only';

    if (seismicHit) radarText = (radarText === 'Outside #B13 Grid') ? 'Ground-Ears Seismic' : ('Seismic + ' + radarText);
    return { text: radarText, covered: minD <= 450 || seismicHit };
  };

  NH.getRafReachText = function (x, y) {
    const airbases = NH.state.locations.filter(function (l) {
      return l.status === 'BUILT' && Array.isArray(l.tags) && l.tags.includes('Airbase');
    });
    const sources = airbases.length ? airbases : [{ x: 0, y: 0 }];
    let minD = Infinity;
    for (let i = 0; i < sources.length; i++) {
      minD = Math.min(minD, NH.distKm(sources[i].x, sources[i].y, x, y));
    }
    const list = [];
    if (minD <= 525) list.push('Hoverer');
    if (minD <= 1100) list.push('Fighter(Int)');
    else if (minD <= 1800) list.push('Fighter(Drop)');
    if (minD <= 1600) list.push('Trans(Std)');
    else if (minD <= 3250) list.push('Trans(Aux)');
    if (minD <= 2250) list.push('Recon(Std)');
    else if (minD <= 3750) list.push('Recon(Ext)');
    return list.length ? 'RAF Reach: ' + list.join(', ') : 'Beyond RAF Combat Radius';
  };

  /* Compute ACTUAL live bounds of remaining roads/cables/towers belonging to a batch (or array of items). */
  NH.computeLiveBoundsFromItems = function (routesArr, towersArr) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const includePt = function (x, y) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    };
    if (routesArr) {
      for (let i = 0; i < routesArr.length; i++) {
        const rd = routesArr[i];
        if (rd.shape === 'ring' && rd.ring) {
          includePt(rd.ring.cx - rd.ring.r, rd.ring.cy - rd.ring.r);
          includePt(rd.ring.cx + rd.ring.r, rd.ring.cy + rd.ring.r);
        } else {
          const pts = rd.points || [];
          for (let j = 0; j < pts.length; j++) includePt(pts[j][0], pts[j][1]);
        }
      }
    }
    if (towersArr) {
      for (let i = 0; i < towersArr.length; i++) {
        includePt(towersArr[i].x, towersArr[i].y);
      }
    }
    if (!isFinite(minX)) return null;
    return {
      minX: Math.round(minX),
      maxX: Math.round(maxX),
      minY: Math.round(minY),
      maxY: Math.round(maxY)
    };
  };

  NH.getBatchLiveBounds = function (batchId) {
    const rds = NH.state.roads.filter(function (r) { return r.batchId === batchId; });
    const tws = NH.state.towers.filter(function (t) { return t.batchId === batchId; });
    return NH.computeLiveBoundsFromItems(rds, tws);
  };
})();
