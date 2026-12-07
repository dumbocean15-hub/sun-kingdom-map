/* js/grid-builder.js — Strict-Divisibility 1-Click Grid Builder & Batch Manager */
(function () {
  'use strict';
  const NH = (window.NerveHall = window.NerveHall || {});

  function gcd(a, b) {
    a = Math.abs(Math.round(a));
    b = Math.abs(Math.round(b));
    while (b !== 0) { const t = b; b = a % b; a = t; }
    return a || 1;
  }

  function lcm(a, b) {
    a = Math.abs(Math.round(a));
    b = Math.abs(Math.round(b));
    if (!a || !b) return 1;
    return Math.round((a / gcd(a, b)) * b);
  }

  NH.pointHitsBarrier = function (x, y) {
    const ters = NH.state.terrain;
    for (let i = 0; i < ters.length; i++) {
      const tf = ters[i];
      if (tf.passability !== 'Impassable Barrier') continue;
      if (tf.shape === 'circle') {
        if (NH.distKm(x, y, tf.cx || 0, tf.cy || 0) <= (tf.radius || 0)) return true;
      } else if (tf.points && tf.points.length >= 2) {
        if (NH.pointToPolylineDist(x, y, tf.points).dist <= 16) return true;
      }
    }
    return false;
  };

  /* Split/clip a straight segment A->B around all [Impassable Barrier] terrain features.
     Returns array of surviving [startPt, endPt] segments (each >= 5 km). */
  NH.clipSegmentAroundBarriers = function (a, b) {
    const barriers = NH.state.terrain.filter(function (tf) {
      return tf.passability === 'Impassable Barrier';
    });
    if (!barriers.length) return [[a, b]];

    // Step 1: Analytical clipping against all circle barriers first
    let segs = [[a, b]];
    for (let i = 0; i < barriers.length; i++) {
      const tf = barriers[i];
      if (tf.shape !== 'circle') continue;
      const next = [];
      for (let s = 0; s < segs.length; s++) {
        const pieces = NH.segCircleClipOutside(segs[s][0], segs[s][1], tf.cx || 0, tf.cy || 0, tf.radius || 0);
        for (let k = 0; k < pieces.length; k++) next.push(pieces[k]);
      }
      segs = next;
      if (!segs.length) return [];
    }

    // Step 2: Parametric capsule clipping against polyline barriers (16 km barrier width, exact binary-refined cut edges)
    const polyBarriers = barriers.filter(function (tf) {
      return tf.shape !== 'circle' && tf.points && tf.points.length >= 2;
    });
    if (!polyBarriers.length) {
      return segs.filter(function (sg) { return NH.distKm(sg[0][0], sg[0][1], sg[1][0], sg[1][1]) >= 5; });
    }

    const hitsPoly = function (x, y) {
      for (let i = 0; i < polyBarriers.length; i++) {
        if (NH.pointToPolylineDist(x, y, polyBarriers[i].points).dist <= 16) return true;
      }
      return false;
    };

    const out = [];
    for (let s = 0; s < segs.length; s++) {
      const p0 = segs[s][0], p1 = segs[s][1];
      const len = NH.distKm(p0[0], p0[1], p1[0], p1[1]);
      if (len < 5) continue;

      const samples = Math.max(8, Math.ceil(len / 2));
      const ptAt = function (t) {
        return [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t];
      };
      const refineEdge = function (tOut, tIn) {
        let lo = tOut, hi = tIn;
        for (let it = 0; it < 10; it++) {
          const mid = (lo + hi) * 0.5;
          const pm = ptAt(mid);
          if (hitsPoly(pm[0], pm[1])) hi = mid; else lo = mid;
        }
        return lo;
      };

      let inValid = !hitsPoly(p0[0], p0[1]);
      let curStartT = inValid ? 0 : null;
      let prevT = 0;

      for (let k = 1; k <= samples; k++) {
        const t = k / samples;
        const p = ptAt(t);
        const blocked = hitsPoly(p[0], p[1]);
        if (inValid && blocked) {
          const cutT = refineEdge(prevT, t);
          const sPt = ptAt(curStartT), ePt = ptAt(cutT);
          if (NH.distKm(sPt[0], sPt[1], ePt[0], ePt[1]) >= 5) {
            out.push([[Math.round(sPt[0]), Math.round(sPt[1])], [Math.round(ePt[0]), Math.round(ePt[1])]]);
          }
          inValid = false;
          curStartT = null;
        } else if (!inValid && !blocked) {
          const enterT = refineEdge(t, prevT);
          inValid = true;
          curStartT = enterT;
        }
        prevT = t;
      }

      if (inValid && curStartT !== null) {
        const sPt = ptAt(curStartT), ePt = ptAt(1);
        if (NH.distKm(sPt[0], sPt[1], ePt[0], ePt[1]) >= 5) {
          out.push([[Math.round(sPt[0]), Math.round(sPt[1])], [Math.round(ePt[0]), Math.round(ePt[1])]]);
        }
      }
    }
    return out;
  };

  /* Strict divisibility check for all enabled spacings */
  NH.validateGridConfig = function (cfg) {
    const errors = [];
    const width = cfg.maxX - cfg.minX;
    const height = cfg.maxY - cfg.minY;

    if (!isFinite(cfg.minX) || !isFinite(cfg.maxX) || !isFinite(cfg.minY) || !isFinite(cfg.maxY)) {
      return { valid: false, width: 0, height: 0, errors: ['Enter valid numeric bounds for X Min, X Max, Y Min, and Y Max.'], divisors: {}, suggestedBounds: null };
    }
    if (width <= 0 || height <= 0) {
      return { valid: false, width: width, height: height, errors: ['Bounds must have positive Width and Height (X Max > X Min and Y Max > Y Min).'], divisors: {}, suggestedBounds: null };
    }
    if (!Number.isInteger(width) || !Number.isInteger(height)) {
      return { valid: false, width: width, height: height, errors: ['Bounds must use whole-kilometer integer coordinates.'], divisors: {}, suggestedBounds: null };
    }

    const activeSpacings = [];
    const divisors = { roads: null, towers: null, cables: null };

    const getDivsInRange = function (lo, hi, fixedSet) {
      const g = gcd(width, height);
      if (fixedSet) {
        return fixedSet.filter(function (d) { return width % d === 0 && height % d === 0; });
      }
      const list = [];
      for (let d = lo; d <= hi; d++) {
        if (g % d === 0) list.push(d);
      }
      return list;
    };

    if (cfg.doRoads) {
      const s = cfg.roadStep;
      if (!Number.isInteger(s) || s < 10 || s > 200) {
        errors.push('Road spacing must be an integer between 10 and 200 km.');
        divisors.roads = getDivsInRange(10, 200, null);
      } else {
        activeSpacings.push(s);
        const rw = width % s, rh = height % s;
        if (rw !== 0 || rh !== 0) {
          const parts = [];
          if (rw !== 0) parts.push('Width ' + width + ' km (rem ' + rw + ')');
          if (rh !== 0) parts.push('Height ' + height + ' km (rem ' + rh + ')');
          errors.push('Road spacing ' + s + ' km does not evenly divide ' + parts.join(' & ') + '.');
          divisors.roads = getDivsInRange(10, 200, null);
        }
      }
    }

    if (cfg.doTowers) {
      const s = cfg.towerStep;
      activeSpacings.push(s);
      const rw = width % s, rh = height % s;
      if (rw !== 0 || rh !== 0) {
        const parts = [];
        if (rw !== 0) parts.push('Width ' + width + ' km (rem ' + rw + ')');
        if (rh !== 0) parts.push('Height ' + height + ' km (rem ' + rh + ')');
        errors.push('Tower spacing ' + s + ' km does not evenly divide ' + parts.join(' & ') + '.');
        divisors.towers = getDivsInRange(50, 200, [50, 100, 200]);
      }
    }

    if (cfg.doCables) {
      const s = cfg.cableStep;
      activeSpacings.push(s);
      const rw = width % s, rh = height % s;
      if (rw !== 0 || rh !== 0) {
        const parts = [];
        if (rw !== 0) parts.push('Width ' + width + ' km (rem ' + rw + ')');
        if (rh !== 0) parts.push('Height ' + height + ' km (rem ' + rh + ')');
        if (cfg.alignTowers) {
          if (!cfg.doTowers) {
            errors.push('Aligned Power Spine spacing ' + s + ' km does not evenly divide ' + parts.join(' & ') + '.');
            divisors.towers = getDivsInRange(50, 200, [50, 100, 200]);
          }
        } else {
          errors.push('Power Spine spacing ' + s + ' km does not evenly divide ' + parts.join(' & ') + '.');
          divisors.cables = getDivsInRange(50, 200, [50, 100, 200]);
        }
      }
    }

    let suggestedBounds = null;
    if (errors.length && activeSpacings.length) {
      let commonLcm = activeSpacings[0];
      for (let i = 1; i < activeSpacings.length; i++) commonLcm = lcm(commonLcm, activeSpacings[i]);
      const nearW = Math.max(commonLcm, Math.round(width / commonLcm) * commonLcm);
      const nearH = Math.max(commonLcm, Math.round(height / commonLcm) * commonLcm);
      suggestedBounds = {
        lcm: commonLcm,
        minX: cfg.minX,
        maxX: cfg.minX + nearW,
        minY: cfg.minY,
        maxY: cfg.minY + nearH,
        width: nearW,
        height: nearH
      };
    }

    return {
      valid: errors.length === 0,
      width: width,
      height: height,
      errors: errors,
      divisors: divisors,
      suggestedBounds: suggestedBounds
    };
  };

  NH.readGridConfigFromUI = function () {
    const $ = NH.$;
    const x1 = Number($('gbXMin').value), x2 = Number($('gbXMax').value);
    const y1 = Number($('gbYMin').value), y2 = Number($('gbYMax').value);
    if ([x1, x2, y1, y2].some(isNaN)) return null;

    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
    const doTowers = $('gbDoTowers').checked;
    const towerStep = Number($('gbTowerStep').value) || 100;
    const alignTowers = $('gbAlignTowers').checked;
    const cableStep = alignTowers ? towerStep : (Number($('gbCableStep').value) || 100);

    return {
      name: ($('gbName').value || '').trim() || 'Grid',
      minX: minX,
      maxX: maxX,
      minY: minY,
      maxY: maxY,
      status: $('gbStatus').value,
      clipCoast: $('gbClipCoast').checked,
      skipBarrier: $('gbSkipBarrier').checked,
      doRoads: $('gbDoRoads').checked,
      roadType: $('gbRoadType').value,
      roadStep: Number($('gbRoadStep').value),
      doTowers: doTowers,
      towerStep: towerStep,
      towerPower: $('gbTowerPower').value,
      doCables: $('gbDoCables').checked,
      alignTowers: alignTowers,
      cableStep: cableStep
    };
  };

  NH.buildGridPlan = function (explicitCfg) {
    const cfg = explicitCfg || NH.readGridConfigFromUI();
    if (!cfg) return null;

    const validation = NH.validateGridConfig(cfg);
    if (!validation.valid) {
      return { valid: false, cfg: cfg, validation: validation, roads: [], towers: [], cables: [] };
    }

    const minX = cfg.minX, maxX = cfg.maxX, minY = cfg.minY, maxY = cfg.maxY;
    const width = validation.width, height = validation.height;
    const roads = [], towers = [], cables = [];

    const makeLines = function (step, type, prefix, targetArr) {
      const nx = Math.round(width / step);
      const ny = Math.round(height / step);
      let hIdx = 1, vIdx = 1;

      // Horizontal lines: identical Y stepping direction minY -> maxY, always including exact minY & maxY
      for (let j = 0; j <= ny; j++) {
        const ry = minY + j * step;
        const effMaxX = cfg.clipCoast ? Math.min(maxX, Math.floor(NH.coastXAtY(ry))) : maxX;
        if (effMaxX <= minX) continue;
        const segs = cfg.skipBarrier
          ? NH.clipSegmentAroundBarriers([minX, ry], [effMaxX, ry])
          : [[[minX, ry], [effMaxX, ry]]];
        for (let k = 0; k < segs.length; k++) {
          targetArr.push({
            name: prefix + ' H' + String(hIdx++).padStart(2, '0'),
            type: type,
            shape: 'straight',
            status: cfg.status,
            points: [segs[k][0], segs[k][1]]
          });
        }
      }

      // Vertical lines: X stepping minX -> maxX, always including exact minX & maxX, clipping BOTH ocean & barriers
      for (let i = 0; i <= nx; i++) {
        const rx = minX + i * step;
        const yIntervals = cfg.clipCoast
          ? NH.getCoastlineValidYSegments(rx, minY, maxY)
          : [[minY, maxY]];
        for (let yi = 0; yi < yIntervals.length; yi++) {
          const yA = Math.round(yIntervals[yi][0]);
          const yB = Math.round(yIntervals[yi][1]);
          if (yB - yA < 2) continue;
          const segs = cfg.skipBarrier
            ? NH.clipSegmentAroundBarriers([rx, yA], [rx, yB])
            : [[[rx, yA], [rx, yB]]];
          for (let k = 0; k < segs.length; k++) {
            targetArr.push({
              name: prefix + ' V' + String(vIdx++).padStart(2, '0'),
              type: type,
              shape: 'straight',
              status: cfg.status,
              points: [segs[k][0], segs[k][1]]
            });
          }
        }
      }
    };

    if (cfg.doRoads) makeLines(cfg.roadStep, cfg.roadType, cfg.name + ' ' + cfg.roadType, roads);
    if (cfg.doCables) makeLines(cfg.cableStep, 'PowerCable', cfg.name + ' Spine', cables);

    if (cfg.doTowers) {
      const nx = Math.round(width / cfg.towerStep);
      const ny = Math.round(height / cfg.towerStep);
      let tIdx = 1;
      // Identical Y stepping direction (minY -> maxY) across Roads, Towers, and Aligned Power Spines
      for (let j = 0; j <= ny; j++) {
        const ry = minY + j * cfg.towerStep;
        for (let i = 0; i <= nx; i++) {
          const rx = minX + i * cfg.towerStep;
          if (cfg.clipCoast && rx > NH.coastXAtY(ry)) continue;
          if (cfg.skipBarrier && NH.pointHitsBarrier(rx, ry)) continue;
          towers.push({
            name: cfg.name + '-T' + String(tIdx++).padStart(2, '0'),
            x: rx,
            y: ry,
            status: cfg.status,
            active: true,
            customRange: 250,
            powerFeed: cfg.towerPower,
            notes: cfg.name + ' grid mast.'
          });
        }
      }
    }

    return {
      valid: true,
      cfg: cfg,
      validation: validation,
      name: cfg.name,
      status: cfg.status,
      bounds: { minX: minX, maxX: maxX, minY: minY, maxY: maxY },
      roadStep: cfg.doRoads ? cfg.roadStep : null,
      roadType: cfg.doRoads ? cfg.roadType : null,
      towerStep: cfg.doTowers ? cfg.towerStep : null,
      towerPower: cfg.doTowers ? cfg.towerPower : null,
      cableStep: cfg.doCables ? cfg.cableStep : null,
      roads: roads,
      towers: towers,
      cables: cables
    };
  };

  NH.updateGridPreview = function () {
    const $ = NH.$;
    const plan = NH.buildGridPlan();
    const box = $('gbPreview'), warn = $('gbWarn'), errBox = $('gbErrorBox'), dims = $('gbDimsBar'), btnGen = $('btnGbGenerate');
    if (!box || !warn || !errBox || !btnGen) return;

    if (!plan) {
      if (dims) dims.textContent = 'Span: Invalid bounds';
      errBox.style.display = 'none';
      box.textContent = 'Enter valid numeric bounds.';
      warn.style.display = 'none';
      btnGen.disabled = true;
      return;
    }

    const v = plan.validation;
    if (dims) {
      dims.textContent = 'Span: ' + NH.fmtKm(v.width) + ' × ' + NH.fmtKm(v.height) + ' km  (X: ' + plan.cfg.minX + '..' + plan.cfg.maxX + ', Y: ' + plan.cfg.minY + '..' + plan.cfg.maxY + ')';
    }

    if (!plan.valid) {
      btnGen.disabled = true;
      warn.style.display = 'none';
      box.textContent = 'Blocked: Fix spacing divisibility or adjust bounds before generating.';
      errBox.style.display = 'block';
      errBox.innerHTML = '';

      const head = document.createElement('div');
      head.className = 'div-err-head';
      head.textContent = 'Strict Divisibility Blocked';
      errBox.appendChild(head);

      const ul = document.createElement('ul');
      ul.className = 'div-err-list';
      v.errors.forEach(function (msg) {
        const li = document.createElement('li');
        li.textContent = msg;
        ul.appendChild(li);
      });
      errBox.appendChild(ul);

      // (a) Clickable exact valid divisors within range for the current box
      const addDivSection = function (label, list, onPick) {
        if (!Array.isArray(list)) return;
        const sec = document.createElement('div');
        sec.className = 'div-fix-sec';
        const lbl = document.createElement('div');
        lbl.className = 'div-fix-label';
        lbl.textContent = label;
        sec.appendChild(lbl);
        if (!list.length) {
          const none = document.createElement('div');
          none.style.color = 'var(--muted)';
          none.style.fontSize = '10.5px';
          none.textContent = 'No exact divisor in allowed range for this box — use Apply Bounds below.';
          sec.appendChild(none);
        } else {
          const chips = document.createElement('div');
          chips.className = 'div-chips';
          list.forEach(function (d) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'div-chip';
            btn.textContent = d + ' km';
            btn.addEventListener('click', function () { onPick(d); NH.updateGridPreview(); });
            chips.appendChild(btn);
          });
          sec.appendChild(chips);
        }
        errBox.appendChild(sec);
      };

      addDivSection('Exact Valid Road Spacings (10–200 km):', v.divisors.roads, function (d) {
        $('gbRoadStep').value = d;
        const p = $('gbRoadPreset');
        if (p) p.value = ['10','25','50','100','200'].includes(String(d)) ? String(d) : 'custom';
      });
      addDivSection('Exact Valid Tower Spacings (50/100/200 km):', v.divisors.towers, function (d) {
        $('gbTowerStep').value = String(d);
        if ($('gbAlignTowers').checked) $('gbCableStep').value = String(d);
      });
      addDivSection('Exact Valid Power Spine Spacings (50/100/200 km):', v.divisors.cables, function (d) {
        $('gbCableStep').value = String(d);
      });

      // (b) Nearest valid X Max / Y Max bounds with 1-click Apply Bounds
      if (v.suggestedBounds) {
        const sb = v.suggestedBounds;
        const sec = document.createElement('div');
        sec.className = 'div-fix-sec';
        const lbl = document.createElement('div');
        lbl.className = 'div-fix-label';
        lbl.textContent = 'Or Snap Box to Nearest Valid Bounds (LCM ' + sb.lcm + ' km):';
        sec.appendChild(lbl);

        const row = document.createElement('div');
        row.className = 'div-bounds-row';
        const txt = document.createElement('span');
        txt.className = 'div-bounds-text';
        txt.textContent = 'Start (' + sb.minX + ', ' + sb.maxY + ') → End (' + sb.maxX + ', ' + sb.minY + ') [' + NH.fmtKm(sb.width) + ' × ' + NH.fmtKm(sb.height) + ' km]';
        const applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.className = 'btn btn-emerald btn-xs';
        applyBtn.textContent = 'Apply Bounds';
        applyBtn.addEventListener('click', function () {
          $('gbXMin').value = sb.minX;
          $('gbYMin').value = sb.maxY;
          $('gbXMax').value = sb.maxX;
          $('gbYMax').value = sb.minY;
          NH.updateGridPreview();
          if (NH.showToast) NH.showToast('Applied exact divisible bounds (' + sb.width + ' × ' + sb.height + ' km)');
        });
        row.appendChild(txt);
        row.appendChild(applyBtn);
        sec.appendChild(row);
        errBox.appendChild(sec);
      }
      return;
    }

    errBox.style.display = 'none';
    const total = plan.roads.length + plan.towers.length + plan.cables.length;
    btnGen.disabled = total === 0;
    box.textContent = 'Will create: ' + plan.roads.length + ' roads, ' + plan.towers.length + ' towers, ' + plan.cables.length + ' power spines (' + total + ' total)';
    warn.style.display = total > 250 ? 'block' : 'none';
  };

  NH.commitGridPlan = function (plan) {
    if (!plan || !plan.valid) return;
    const batchId = NH.uid('gb');
    NH.pushUndo();
    for (let i = 0; i < plan.roads.length; i++) {
      NH.state.roads.push(Object.assign({}, plan.roads[i], { id: NH.uid('rd'), batchId: batchId }));
    }
    for (let i = 0; i < plan.cables.length; i++) {
      NH.state.roads.push(Object.assign({}, plan.cables[i], { id: NH.uid('rd'), batchId: batchId }));
    }
    for (let i = 0; i < plan.towers.length; i++) {
      NH.state.towers.push(Object.assign({}, plan.towers[i], { id: NH.uid('tw'), batchId: batchId }));
    }
    NH.state.gridBatches.push({
      id: batchId,
      name: plan.name,
      status: plan.status,
      bounds: plan.bounds,
      roadStep: plan.roadStep,
      roadType: plan.roadType,
      towerStep: plan.towerStep,
      towerPower: plan.towerPower,
      cableStep: plan.cableStep
    });
    NH.purgeEmptyBatches();
    NH.saveState();
    NH.refreshAll();
    NH.showToast('Generated "' + plan.name + '" (' + plan.roads.length + ' rds, ' + plan.towers.length + ' tw, ' + plan.cables.length + ' sp)');
  };

  NH.renderGridBatches = function () {
    NH.purgeEmptyBatches();
    const box = NH.$('gridBatchList');
    if (!box) return;
    box.innerHTML = '';
    if (!NH.state.gridBatches.length) {
      box.innerHTML = '<div style="font-size:11px; color:var(--dim);">No active grid batches.</div>';
      return;
    }
    for (let i = 0; i < NH.state.gridBatches.length; i++) {
      const b = NH.state.gridBatches[i];
      const rCnt = NH.state.roads.filter(function (r) { return r.batchId === b.id && r.type !== 'PowerCable'; }).length;
      const cCnt = NH.state.roads.filter(function (r) { return r.batchId === b.id && r.type === 'PowerCable'; }).length;
      const tCnt = NH.state.towers.filter(function (t) { return t.batchId === b.id; }).length;
      const liveB = NH.getBatchLiveBounds(b.id) || b.bounds;

      const div = document.createElement('div');
      div.className = 'list-item';
      div.innerHTML =
        '<div class="item-main">' +
          '<div class="item-title">' +
            '<span>' + NH.esc(b.name) + '</span>' +
            (b.status === 'PLANNED' ? '<span class="badge badge-planned">PLANNED</span>' : '<span class="badge badge-linked">BUILT</span>') +
          '</div>' +
          '<div class="item-meta">Live X[' + liveB.minX + '..' + liveB.maxX + '] Y[' + liveB.minY + '..' + liveB.maxY + ']</div>' +
          '<div class="item-note">' + rCnt + ' roads • ' + tCnt + ' ' + (tCnt === 1 ? 'tower' : 'towers') + ' • ' + cCnt + ' spines</div>' +
        '</div>' +
        '<div style="display:flex; flex-direction:column; gap:3px;">' +
          '<button class="btn btn-xs btn-cyan" data-a="flip">Flip BUILT/PLANNED</button>' +
          '<button class="btn btn-xs btn-danger" data-a="del">Delete Batch</button>' +
        '</div>';

      div.addEventListener('click', function (e) {
        const a = e.target.dataset && e.target.dataset.a;
        if (a === 'flip') {
          e.stopPropagation();
          NH.pushUndo();
          b.status = b.status === 'BUILT' ? 'PLANNED' : 'BUILT';
          NH.state.roads.forEach(function (r) { if (r.batchId === b.id) r.status = b.status; });
          NH.state.towers.forEach(function (t) { if (t.batchId === b.id) t.status = b.status; });
          NH.saveState(); NH.refreshAll();
          NH.showToast('Flipped "' + b.name + '" to ' + b.status);
          return;
        }
        if (a === 'del') {
          e.stopPropagation();
          NH.confirmDialog('Delete Grid Batch', 'Delete all remaining roads, towers, and power spines in "' + b.name + '"?', function () {
            NH.pushUndo();
            NH.state.roads = NH.state.roads.filter(function (r) { return r.batchId !== b.id; });
            NH.state.towers = NH.state.towers.filter(function (t) { return t.batchId !== b.id; });
            NH.state.gridBatches = NH.state.gridBatches.filter(function (x) { return x.id !== b.id; });
            NH.saveState(); NH.refreshAll();
            NH.showToast('Deleted batch "' + b.name + '"');
          });
          return;
        }
        NH.fitBox(liveB.minX - 60, liveB.maxX + 60, liveB.minY - 60, liveB.maxY + 60);
        if (NH.closeMobile) NH.closeMobile();
      });
      box.appendChild(div);
    }
  };

  NH.initGridBuilderUI = function () {
    const $ = NH.$, on = NH.on;
    ['gbName','gbXMin','gbXMax','gbYMin','gbYMax','gbStatus','gbClipCoast','gbSkipBarrier',
     'gbDoRoads','gbRoadType','gbRoadStep','gbDoTowers','gbTowerStep','gbTowerPower',
     'gbDoCables','gbCableStep'].forEach(function (id) {
      on(id, 'input', NH.updateGridPreview);
      on(id, 'change', NH.updateGridPreview);
    });

    on('gbRoadPreset', 'change', function (e) {
      if (e.target.value !== 'custom') $('gbRoadStep').value = e.target.value;
      NH.updateGridPreview();
    });
    on('gbRoadStep', 'input', function () {
      const v = $('gbRoadStep').value;
      const p = $('gbRoadPreset');
      if (p) p.value = ['10','25','50','100','200'].includes(v) ? v : 'custom';
    });
    on('gbAlignTowers', 'change', function () {
      const aligned = $('gbAlignTowers').checked;
      $('gbCableStep').disabled = aligned;
      if (aligned) $('gbCableStep').value = $('gbTowerStep').value;
      NH.updateGridPreview();
    });
    on('gbTowerStep', 'change', function () {
      if ($('gbAlignTowers').checked) $('gbCableStep').value = $('gbTowerStep').value;
      NH.updateGridPreview();
    });
    on('btnGridDrawBox', 'click', function () {
      NH.setToolMode(NH.runtime.toolMode === 'draw_grid_box' ? 'pan' : 'draw_grid_box');
      if (NH.closeMobile) NH.closeMobile();
    });
    on('btnGbGenerate', 'click', function () {
      const plan = NH.buildGridPlan();
      if (!plan || !plan.valid) {
        NH.showToast('Grid blocked: fix divisibility errors first');
        return;
      }
      const total = plan.roads.length + plan.towers.length + plan.cables.length;
      if (total === 0) { NH.showToast('Nothing to create (check toggles/bounds)'); return; }
      if (total > 250) {
        NH.confirmDialog(
          'Dense Grid Warning',
          'This will create ' + total + ' objects (' + plan.roads.length + ' roads, ' + plan.towers.length + ' towers, ' + plan.cables.length + ' power spines). Proceed?',
          function () { NH.commitGridPlan(plan); }
        );
      } else {
        NH.commitGridPlan(plan);
      }
    });
  };
})();
