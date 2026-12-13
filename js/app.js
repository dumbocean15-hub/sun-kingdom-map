/* js/app.js — Safe DOM Helpers, Error Catcher, Sidebar CRUD, Mouse/Touch & Bootstrap */
(function () {
  'use strict';
  const NH = (window.NerveHall = window.NerveHall || {});

  /* =========================================================================
     0. SAFE DOM HELPERS (ZERO-CRASH GUARANTEE)
     ========================================================================= */
  const $ = (NH.$ = function (id) { return document.getElementById(id); });
  const on = (NH.on = function (id, ev, fn) {
    const el = $(id);
    if (el) el.addEventListener(ev, fn);
  });

  /* =========================================================================
     1. ON-SCREEN ERROR CATCHER & DEBUG MODAL
     ========================================================================= */
  function shortFileName(file) {
    if (!file) return '(unknown)';
    const parts = String(file).split('/');
    return parts.length > 2 ? parts.slice(-2).join('/') : String(file);
  }

  function recordError(entry) {
    NH.runtime.errorLog.push(entry);
    if (NH.runtime.errorLog.length > 100) NH.runtime.errorLog.shift();
    updateDebugUI();
    if (NH.showToast) {
      NH.showToast('Runtime Error caught — tap Debug (' + NH.runtime.errorLog.length + ')');
    }
  }

  function updateDebugUI() {
    const badge = $('debugBadge');
    const summary = $('debugSummary');
    const pre = $('debugLogPre');
    const count = NH.runtime.errorLog.length;

    if (badge) {
      badge.textContent = String(count);
      badge.style.display = count > 0 ? 'inline-flex' : 'none';
    }
    if (summary) {
      summary.textContent = count === 0
        ? 'No runtime errors recorded. App running cleanly (v' + NH.VERSION + ').'
        : count + ' runtime ' + (count === 1 ? 'error' : 'errors') + ' captured with file & line details:';
    }
    if (pre) {
      if (!count) {
        pre.textContent = 'Sovereign Nerve Hall v' + NH.VERSION + ' — Diagnostics Ready\n' +
          'Storage Key: ' + NH.STORAGE_KEY + '\n' +
          'Locations: ' + NH.state.locations.length + ' | Towers: ' + NH.state.towers.length +
          ' | Routes: ' + NH.state.roads.length + ' | Terrain: ' + NH.state.terrain.length +
          ' | Batches: ' + NH.state.gridBatches.length;
      } else {
        pre.textContent = NH.runtime.errorLog.map(function (e, i) {
          return '#' + (i + 1) + ' [' + e.time + '] ' + e.type + ': ' + e.message +
            '\n   File: ' + shortFileName(e.file) + ' (Line ' + e.line + ', Col ' + e.col + ')' +
            (e.stack ? '\n   Stack: ' + e.stack : '');
        }).join('\n\n');
      }
    }
  }

  // Drain any early errors caught during script load
  if (Array.isArray(window.__NH_EARLY_ERRORS) && window.__NH_EARLY_ERRORS.length) {
    window.__NH_EARLY_ERRORS.forEach(function (e) { NH.runtime.errorLog.push(e); });
    window.__NH_EARLY_ERRORS.length = 0;
  }

  window.onerror = function (message, source, lineno, colno, error) {
    recordError({
      time: new Date().toISOString().slice(11, 19),
      type: 'Error',
      message: String(message || 'Unknown error'),
      file: source || '(script)',
      line: lineno || 0,
      col: colno || 0,
      stack: error && error.stack ? String(error.stack) : ''
    });
    return false;
  };

  window.addEventListener('unhandledrejection', function (ev) {
    const r = ev.reason;
    recordError({
      time: new Date().toISOString().slice(11, 19),
      type: 'UnhandledRejection',
      message: r && r.message ? String(r.message) : String(r || 'Promise rejected'),
      file: '(promise)',
      line: 0,
      col: 0,
      stack: r && r.stack ? String(r.stack) : ''
    });
  });

  /* =========================================================================
     2. TOAST, CLIPBOARD, DOWNLOAD & MODALS
     ========================================================================= */
  let toastTimer = null;
  NH.showToast = function (msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2300);
  };

  NH.copyText = function (txt, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () {
        NH.showToast(okMsg || 'Copied!');
      }).catch(function () {
        fallbackCopy(txt, okMsg);
      });
    } else {
      fallbackCopy(txt, okMsg);
    }
  };

  function fallbackCopy(txt, okMsg) {
    const ta = document.createElement('textarea');
    ta.value = txt;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); NH.showToast(okMsg || 'Copied!'); }
    catch (e) { NH.showToast('Copy failed'); }
    document.body.removeChild(ta);
  }

  NH.downloadFile = function (filename, text) {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  };

  let confirmCb = null;
  NH.confirmDialog = function (title, text, onOk) {
    const t = $('cmTitle'), tx = $('cmText'), m = $('confirmModal');
    if (t) t.textContent = title;
    if (tx) tx.textContent = text;
    confirmCb = onOk;
    if (m) m.classList.add('open');
  };

  on('cmCancel', 'click', function () { const m = $('confirmModal'); if (m) m.classList.remove('open'); confirmCb = null; });
  on('cmOk', 'click', function () { const m = $('confirmModal'); if (m) m.classList.remove('open'); if (confirmCb) confirmCb(); confirmCb = null; });

  on('btnDebugLog', 'click', function () { updateDebugUI(); const m = $('debugModal'); if (m) m.classList.add('open'); });
  on('btnDebugClose', 'click', function () { const m = $('debugModal'); if (m) m.classList.remove('open'); });
  on('btnDebugCopy', 'click', function () { const pre = $('debugLogPre'); if (pre) NH.copyText(pre.textContent, 'Copied Debug Log'); });
  on('btnDebugClear', 'click', function () { NH.runtime.errorLog.length = 0; updateDebugUI(); NH.showToast('Debug log cleared'); });

  /* =========================================================================
     3. CAMERA HELPERS, RANGE CIRCLE STATS & READOUT BAR
     ========================================================================= */
  NH.focusCoord = function (x, y, pulse) {
    const cam = NH.runtime.cam;
    cam.x = x; cam.y = y;
    if (cam.scale < 0.65) cam.scale = 1.0;
    if (pulse !== false) NH.runtime.pulseUntil = performance.now() + 1300;
    NH.updateReadout(x, y);
    NH.render();
  };

  NH.fitBox = function (minX, maxX, minY, maxY) {
    const c = NH.canvas;
    const w = (c && c.clientWidth) || 800, h = (c && c.clientHeight) || 600;
    const cam = NH.runtime.cam;
    cam.x = (minX + maxX) / 2;
    cam.y = (minY + maxY) / 2;
    cam.scale = Math.max(0.14, Math.min(5, Math.min((w * 0.88) / Math.max(50, maxX - minX), (h * 0.8) / Math.max(50, maxY - minY))));
    NH.render();
  };

  function getRangeCircleStats() {
    const rc = NH.runtime.rangeCircle;
    let sites = 0, towers = 0;
    for (let i = 0; i < NH.state.locations.length; i++) {
      if (NH.distKm(NH.state.locations[i].x, NH.state.locations[i].y, rc.x, rc.y) <= rc.r) sites++;
    }
    for (let i = 0; i < NH.state.towers.length; i++) {
      const t = NH.state.towers[i];
      if (t.active && NH.distKm(t.x, t.y, rc.x, rc.y) <= rc.r) towers++;
    }
    return { sites: sites, towers: towers };
  }

  function updateRangeCircleUI() {
    const rc = NH.runtime.rangeCircle;
    const rIn = $('rcRadius');
    if (rIn) rIn.value = rc.r;
    const st = getRangeCircleStats();
    const box = $('rcStats');
    if (box) {
      box.textContent = rc.active
        ? ('Center (' + rc.x + ', ' + rc.y + ') • R = ' + NH.fmtKm(rc.r) + ' km • Inside: ' + st.sites + ' sites, ' + st.towers + ' #B13 ' + (st.towers === 1 ? 'tower' : 'towers'))
        : 'Inactive — enable Range Circle in top bar & click map';
    }
  }

  NH.updateReadout = function (wx, wy) {
    const rt = NH.runtime;
    const rx = Math.round(wx), ry = Math.round(wy);
    rt.selectedCoord = { x: rx, y: ry };
    const elC = $('roCoord'), elZ = $('roZone'), elD = $('roDist'), elDet = $('roDetails');
    if (!elC || !elZ || !elD || !elDet) return;

    if (rt.toolMode === 'ruler' && rt.rulerPts.length >= 2) {
      const tot = NH.polylineLength(rt.rulerPts);
      elC.textContent = 'Ruler: ' + NH.fmtKm(tot) + ' km (' + rt.rulerPts.length + ' pts)';
      elZ.textContent = 'End: (' + rx + ', ' + ry + ')';
      elD.textContent = '';
      elDet.innerHTML =
        '<span>Hwy(55): <b>' + NH.fmtHrs(tot, 55) + '</b></span> • ' +
        '<span>Wave-Fang(65): <b>' + NH.fmtHrs(tot, 65) + '</b></span> • ' +
        '<span>Hoverer(300): <b>' + NH.fmtHrs(tot, 300) + '</b></span> • ' +
        '<span>Trans(520): <b>' + NH.fmtHrs(tot, 520) + '</b></span> • ' +
        '<span>Recon(680): <b>' + NH.fmtHrs(tot, 680) + '</b></span> • ' +
        '<span>Star-Bearer(900): <b>' + NH.fmtHrs(tot, 900) + '</b></span> • ' +
        '<span>Fighter(1100/2300): <b>' + NH.fmtHrs(tot, 1100) + '/' + NH.fmtHrs(tot, 2300) + '</b></span>';
      return;
    }

    if (rt.toolMode === 'range_circle' && rt.rangeCircle.active) {
      const st = getRangeCircleStats();
      elC.textContent = 'Circle: R = ' + NH.fmtKm(rt.rangeCircle.r) + ' km';
      elZ.textContent = 'Center (' + rt.rangeCircle.x + ', ' + rt.rangeCircle.y + ')';
      elD.textContent = st.sites + ' locations • ' + st.towers + ' #B13 ' + (st.towers === 1 ? 'tower' : 'towers') + ' inside';
      elDet.innerHTML = '<span>Click anywhere on map to move preview center (non-saved planning aid)</span>';
      return;
    }

    const quad = NH.getQuadrant(rx, ry);
    const dCit = Math.round(NH.distKm(0, 0, rx, ry));
    const brg = NH.bearing16(rx, ry);
    const cov = NH.getPointCoverage(rx, ry);
    const raf = NH.getRafReachText(rx, ry);

    elC.textContent = NH.fmtCoord(rx, ry) + ' km';
    elZ.textContent = quad;
    elD.textContent = dCit === 0 ? 'At Eternal Citadel (0, 0)' : (NH.fmtKm(dCit) + ' km ' + brg + ' of Citadel');
    elDet.innerHTML = '<span class="' + (cov.covered ? 'ok' : 'warn') + '">' + (cov.covered ? '●' : '○') + ' ' + NH.esc(cov.text) + '</span> • <span>' + NH.esc(raf) + '</span>';
  };

  on('btnCopyOrder', 'click', function () {
    const rx = NH.runtime.selectedCoord.x, ry = NH.runtime.selectedCoord.y;
    const hit = NH.state.locations.find(function (l) { return l.id === NH.runtime.selectedCityId && l.x === rx && l.y === ry; });
    const title = hit ? (hit.name + ' (' + rx + ', ' + ry + ')') : ('Target (' + rx + ', ' + ry + ')');
    const quad = NH.getQuadrant(rx, ry);
    const dCit = Math.round(NH.distKm(0, 0, rx, ry));
    const brg = NH.bearing16(rx, ry);
    const cov = NH.getPointCoverage(rx, ry);
    const raf = NH.getRafReachText(rx, ry);
    NH.copyText(title + ' • ' + quad + ' • ' + NH.fmtKm(dCit) + ' km ' + brg + ' of Eternal Citadel (0, 0) • #B13: ' + cov.text + ' • ' + raf, 'Copied AI Order!');
  });

  /* =========================================================================
     4. SIDEBAR RENDERERS & CRUD
     ========================================================================= */
  const sidebar = $('sidebar');
  const mobileBackdrop = $('mobileBackdrop');

  NH.closeMobile = function () {
    if (sidebar) sidebar.classList.remove('mobile-open');
    if (mobileBackdrop) mobileBackdrop.classList.remove('visible');
  };

  function openTab(name) {
    document.querySelectorAll('.tab-btn').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === name); });
    document.querySelectorAll('.pane').forEach(function (p) { p.classList.toggle('active', p.id === 'pane-' + name); });
    if (window.innerWidth <= 920) {
      if (sidebar) sidebar.classList.add('mobile-open');
      if (mobileBackdrop) mobileBackdrop.classList.add('visible');
    } else if (sidebar && sidebar.classList.contains('collapsed')) {
      sidebar.classList.remove('collapsed');
      setTimeout(NH.resizeCanvas, 220);
    }
  }

  on('btnToggleSidebar', 'click', function () {
    if (window.innerWidth <= 920) {
      const o = sidebar.classList.toggle('mobile-open');
      mobileBackdrop.classList.toggle('visible', o);
    } else {
      sidebar.classList.toggle('collapsed');
      setTimeout(NH.resizeCanvas, 220);
    }
  });
  on('mobileBackdrop', 'click', NH.closeMobile);
  document.querySelectorAll('.tab-btn').forEach(function (b) {
    b.addEventListener('click', function () { openTab(b.dataset.tab); });
  });

  /* --- CITIES --- */
  function renderCities() {
    const searchEl = $('citySearch');
    const q = (searchEl ? searchEl.value : '').trim().toLowerCase();
    const box = $('cityList');
    if (!box) return;
    box.innerHTML = '';

    const compressedKeys = NH.getCompressedRoadBatchKeys();
    const filt = NH.runtime.activeCityFilter;

    const filtered = NH.state.locations.filter(function (l) {
      if (q && !(l.name.toLowerCase().includes(q) || (l.notes || '').toLowerCase().includes(q) || l.type.toLowerCase().includes(q))) return false;
      if (filt === 'Friendly') return ['Capital', 'Base', 'Resource'].includes(l.type);
      if (filt === 'Vassal') return l.type === 'Vassal';
      if (filt === 'Province') return l.type === 'Province';
      if (filt === 'Hostile') return l.type === 'Hostile';
      if (filt === 'Ruins') return l.type === 'Ruins';
      if (filt === 'Planned') return l.status === 'PLANNED';
      return true;
    });

    for (let i = 0; i < filtered.length; i++) {
      const loc = filtered[i];
      const st = NH.CITY_STYLES[loc.type] || NH.CITY_STYLES.Landmark;
      const d = Math.round(NH.distKm(0, 0, loc.x, loc.y));
      const tagsHtml = (loc.tags || []).map(function (t) { return '<span class="badge badge-tag">' + NH.esc(t) + '</span>'; }).join('');
      const connRoutes = NH.getCityConnectedRoutes(loc);
      const uniqueLabels = [];
      const seenL = new Set();
      connRoutes.forEach(function (r) {
        const lbl = NH.formatConnectedRouteTag(r, compressedKeys);
        if (!seenL.has(lbl)) { seenL.add(lbl); uniqueLabels.push(lbl); }
      });
      const connText = uniqueLabels.length ? ('Connected Routes: ' + uniqueLabels.join(', ')) : '';

      const div = document.createElement('div');
      div.className = 'list-item' + (loc.id === NH.runtime.selectedCityId ? ' selected' : '');
      div.innerHTML =
        '<div class="item-main">' +
          '<div class="item-title">' +
            '<span class="dot" style="background:' + st.color + '"></span>' +
            '<span>' + NH.esc(loc.name) + '</span>' +
            (loc.status === 'PLANNED' ? '<span class="badge badge-planned">PLANNED</span>' : '') +
            (loc.secret ? '<span class="badge badge-secret">SECRET</span>' : '') +
            tagsHtml +
          '</div>' +
          '<div class="item-meta">(' + loc.x + ', ' + loc.y + ') km • ' + NH.fmtKm(d) + ' km ' + NH.bearing16(loc.x, loc.y) + ' • ' + NH.esc(loc.type) + '</div>' +
          (connText ? '<div class="item-conn">' + NH.esc(connText) + '</div>' : '') +
          (loc.notes ? '<div class="item-note">' + NH.esc(loc.notes) + '</div>' : '') +
        '</div>' +
        '<div style="display:flex; gap:3px;">' +
          '<button class="btn btn-xs" data-a="edit">Edit</button>' +
          '<button class="btn btn-xs btn-danger" data-a="del">×</button>' +
        '</div>';

      div.addEventListener('click', function (e) {
        const a = e.target.dataset && e.target.dataset.a;
        if (a === 'edit') { e.stopPropagation(); editCity(loc); return; }
        if (a === 'del') {
          e.stopPropagation();
          NH.confirmDialog('Delete Location', 'Remove "' + loc.name + '"?', function () {
            NH.pushUndo();
            NH.state.locations = NH.state.locations.filter(function (x) { return x.id !== loc.id; });
            if (NH.runtime.selectedCityId === loc.id) NH.runtime.selectedCityId = null;
            NH.saveState(); NH.refreshAll(); NH.showToast('Location deleted');
          });
          return;
        }
        NH.runtime.selectedCityId = loc.id;
        NH.focusCoord(loc.x, loc.y, true);
        renderCities();
        NH.closeMobile();
      });
      box.appendChild(div);
    }
    populateCityDropdowns();
  }

  function editCity(loc) {
    $('cityEditId').value = loc.id;
    $('cityName').value = loc.name;
    $('cityX').value = loc.x;
    $('cityY').value = loc.y;
    $('cityType').value = loc.type;
    $('cityStatus').value = loc.status || 'BUILT';
    $('cityTagAirbase').checked = (loc.tags || []).includes('Airbase');
    $('cityTagNaval').checked = (loc.tags || []).includes('Naval Port');
    $('citySecret').checked = !!loc.secret;
    $('cityNotes').value = loc.notes || '';
    $('cityFormTitle').textContent = 'Edit Location';
    $('btnCitySave').textContent = 'Update Location';
    $('btnCityCancel').style.display = 'inline-flex';
  }

  function resetCityForm() {
    $('cityEditId').value = '';
    $('cityForm').reset();
    $('cityType').value = 'Landmark';
    $('cityStatus').value = 'BUILT';
    $('citySecret').checked = false;
    $('cityFormTitle').textContent = 'Add City / Location';
    $('btnCitySave').textContent = 'Save Location';
    $('btnCityCancel').style.display = 'none';
  }
  on('btnCityCancel', 'click', resetCityForm);
  on('citySearch', 'input', renderCities);
  document.querySelectorAll('#cityFilters .pill').forEach(function (p) {
    p.addEventListener('click', function () {
      NH.runtime.activeCityFilter = p.dataset.f;
      document.querySelectorAll('#cityFilters .pill').forEach(function (x) { x.classList.toggle('active', x === p); });
      renderCities();
    });
  });

  on('cityForm', 'submit', function (e) {
    e.preventDefault();
    const id = $('cityEditId').value;
    const tags = [];
    if ($('cityTagAirbase').checked) tags.push('Airbase');
    if ($('cityTagNaval').checked) tags.push('Naval Port');
    const item = {
      id: id || NH.uid('loc'),
      name: $('cityName').value.trim(),
      x: Number($('cityX').value),
      y: Number($('cityY').value),
      type: $('cityType').value,
      status: $('cityStatus').value,
      tags: tags,
      secret: $('citySecret').checked,
      notes: $('cityNotes').value.trim()
    };
    if (!item.name || isNaN(item.x) || isNaN(item.y)) return;
    NH.pushUndo();
    if (id) {
      const idx = NH.state.locations.findIndex(function (x) { return x.id === id; });
      if (idx >= 0) NH.state.locations[idx] = item;
      NH.showToast('Location updated');
    } else {
      NH.state.locations.push(item);
      NH.showToast('Saved "' + item.name + '"');
    }
    NH.runtime.selectedCityId = item.id;
    NH.saveState(); resetCityForm(); NH.focusCoord(item.x, item.y, true); NH.refreshAll();
  });

  /* --- TOWERS & SEISMIC RINGS --- */
  function renderTowers() {
    const conn = NH.computeTowerConnectivity();
    const box = $('towerList');
    const batchBar = $('towerBatchToggleBar');
    const batchSum = $('towerBatchSummary');
    const batchBtn = $('btnToggleBatchTowers');

    const batchCount = NH.state.towers.filter(function (t) { return !!t.batchId; }).length;
    if (batchBar) {
      batchBar.style.display = batchCount > 0 ? 'flex' : 'none';
      if (batchSum) batchSum.textContent = batchCount + ' batch ' + (batchCount === 1 ? 'tower' : 'towers') + (NH.runtime.hideBatchTowers ? ' hidden' : ' shown');
      if (batchBtn) batchBtn.textContent = NH.runtime.hideBatchTowers ? 'Expand Batch Items' : 'Hide Batch Items';
    }

    if (box) {
      box.innerHTML = '';
      for (let i = 0; i < NH.state.towers.length; i++) {
        const tw = NH.state.towers[i];
        if (tw.batchId && NH.runtime.hideBatchTowers) continue;
        const st = conn.statusById[tw.id];
        const badge = st === 'LINKED' ? '<span class="badge badge-linked">LINKED</span>'
          : st === 'ISOLATED' ? '<span class="badge badge-iso">ISOLATED</span>'
          : st === 'PLANNED' ? '<span class="badge badge-planned">PLANNED</span>'
          : '<span class="badge">OFFLINE</span>';

        const div = document.createElement('div');
        div.className = 'list-item';
        div.innerHTML =
          '<div class="item-main">' +
            '<div class="item-title">' +
              '<input type="checkbox" ' + (tw.active ? 'checked' : '') + ' data-a="tog" style="accent-color:#38bdf8;">' +
              '<span>' + NH.esc(tw.name) + '</span>' +
              badge +
              (tw.batchId ? '<span class="badge badge-tag">BATCH</span>' : '') +
            '</div>' +
            '<div class="item-meta">(' + tw.x + ', ' + tw.y + ') km • ' + NH.fmtKm(tw.customRange || 100) + ' km • ' + NH.esc(tw.powerFeed) + '</div>' +
            (tw.notes ? '<div class="item-note">' + NH.esc(tw.notes) + '</div>' : '') +
          '</div>' +
          '<div style="display:flex; gap:3px;">' +
            '<button class="btn btn-xs" data-a="edit">Edit</button>' +
            '<button class="btn btn-xs btn-danger" data-a="del">×</button>' +
          '</div>';

        div.addEventListener('click', function (e) {
          const a = e.target.dataset && e.target.dataset.a;
          if (a === 'tog') { e.stopPropagation(); NH.pushUndo(); tw.active = e.target.checked; NH.saveState(); NH.refreshAll(); return; }
          if (a === 'edit') {
            e.stopPropagation();
            $('towerEditId').value = tw.id;
            $('towerName').value = tw.name;
            $('towerX').value = tw.x;
            $('towerY').value = tw.y;
            $('towerRange').value = tw.customRange || 100;
            $('towerStatus').value = tw.status || 'BUILT';
            $('towerPowerFeed').value = tw.powerFeed || 'Buried Cable + Wind/Diesel Vault';
            $('towerNotes').value = tw.notes || '';
            $('towerFormTitle').textContent = 'Edit #B13 All-Stream Tower';
            $('btnTowerSave').textContent = 'Update Tower';
            $('btnTowerCancel').style.display = 'inline-flex';
            return;
          }
          if (a === 'del') {
            e.stopPropagation();
            NH.confirmDialog('Delete Tower', 'Remove "' + tw.name + '"?', function () {
              NH.pushUndo();
              NH.state.towers = NH.state.towers.filter(function (x) { return x.id !== tw.id; });
              NH.purgeEmptyBatches();
              NH.saveState(); NH.refreshAll(); NH.showToast('Tower deleted');
            });
            return;
          }
          NH.focusCoord(tw.x, tw.y, true);
          NH.closeMobile();
        });
        box.appendChild(div);
      }
    }

    const sbox = $('seismicList');
    if (sbox) {
      sbox.innerHTML = '';
      for (let i = 0; i < NH.state.seismicRings.length; i++) {
        const sr = NH.state.seismicRings[i];
        const div = document.createElement('div');
        div.className = 'list-item';
        div.innerHTML =
          '<div class="item-main">' +
            '<div class="item-title">' +
              '<input type="checkbox" ' + (sr.active ? 'checked' : '') + ' data-a="tog" style="accent-color:#d4a24c;">' +
              '<span>' + NH.esc(sr.name) + '</span>' +
              (sr.status === 'PLANNED' ? '<span class="badge badge-planned">PLANNED</span>' : '') +
            '</div>' +
            '<div class="item-meta">Center (' + sr.x + ', ' + sr.y + ') • ' + NH.fmtKm(sr.radius) + ' km</div>' +
          '</div>' +
          '<button class="btn btn-xs btn-danger" data-a="del">×</button>';
        div.addEventListener('click', function (e) {
          const a = e.target.dataset && e.target.dataset.a;
          if (a === 'tog') { e.stopPropagation(); NH.pushUndo(); sr.active = e.target.checked; NH.saveState(); NH.refreshAll(); return; }
          if (a === 'del') {
            e.stopPropagation();
            NH.confirmDialog('Delete Deep-Ear Spike', 'Remove "' + sr.name + '"?', function () {
              NH.pushUndo();
              NH.state.seismicRings = NH.state.seismicRings.filter(function (x) { return x.id !== sr.id; });
              NH.saveState(); NH.refreshAll(); NH.showToast('Deep-Ear spike removed');
            });
            return;
          }
          NH.focusCoord(sr.x, sr.y, false);
          NH.closeMobile();
        });
        sbox.appendChild(div);
      }
    }
  }

  on('btnToggleBatchTowers', 'click', function () {
    NH.runtime.hideBatchTowers = !NH.runtime.hideBatchTowers;
    renderTowers();
  });

  function resetTowerForm() {
    $('towerEditId').value = '';
    $('towerForm').reset();
    $('towerRange').value = '100';
    $('towerStatus').value = 'BUILT';
    $('towerFormTitle').textContent = 'Add #B13 All-Stream Tower';
    $('btnTowerSave').textContent = 'Save Tower';
    $('btnTowerCancel').style.display = 'none';
  }
  on('btnTowerCancel', 'click', resetTowerForm);

  on('towerForm', 'submit', function (e) {
    e.preventDefault();
    const id = $('towerEditId').value;
    const item = {
      id: id || NH.uid('tw'),
      name: $('towerName').value.trim(),
      x: Number($('towerX').value),
      y: Number($('towerY').value),
      customRange: Number($('towerRange').value) || 100,
      status: $('towerStatus').value,
      powerFeed: $('towerPowerFeed').value,
      notes: $('towerNotes').value.trim(),
      active: true
    };
    if (!item.name || isNaN(item.x) || isNaN(item.y)) return;
    NH.pushUndo();
    if (id) {
      const idx = NH.state.towers.findIndex(function (x) { return x.id === id; });
      if (idx >= 0) {
        item.active = NH.state.towers[idx].active;
        // Editing any batch item detaches its batchId!
        NH.state.towers[idx] = item;
      }
      NH.purgeEmptyBatches();
      NH.showToast('Tower updated');
    } else {
      NH.state.towers.push(item);
      NH.showToast('Saved "' + item.name + '"');
    }
    NH.saveState(); resetTowerForm(); NH.focusCoord(item.x, item.y, true); NH.refreshAll();
  });

  on('seismicForm', 'submit', function (e) {
    e.preventDefault();
    const item = {
      id: NH.uid('sr'),
      name: $('seisName').value.trim(),
      x: Number($('seisX').value),
      y: Number($('seisY').value),
      radius: Number($('seisR').value) || 50,
      status: $('seisStatus').value,
      active: true
    };
    if (!item.name || isNaN(item.x) || isNaN(item.y)) return;
    NH.pushUndo();
    NH.state.seismicRings.push(item);
    $('seismicForm').reset(); $('seisR').value = '50';
    NH.saveState(); NH.refreshAll(); NH.showToast('Added "' + item.name + '"');
  });

  /* --- ROADS, 4-WAY CIRCULAR ROAD BUILDER & IN-PLACE WAYPOINT EDITING --- */
  function renderRoadDraftList() {
    const box = $('rdWpList');
    if (!box) return;
    const pts = NH.runtime.roadDraftPts;
    if (!pts.length) {
      box.innerHTML = '<span style="color:var(--dim);">No waypoints yet (add 2+).</span>';
      return;
    }
    box.innerHTML = '';
    pts.forEach(function (pt, idx) {
      const row = document.createElement('div');
      row.className = 'wp-row';

      const idxSpan = document.createElement('span');
      idxSpan.className = 'wp-idx';
      idxSpan.textContent = '#' + (idx + 1);

      const grp = document.createElement('div');
      grp.className = 'wp-edit-group';

      const inX = document.createElement('input');
      inX.type = 'number'; inX.step = '1'; inX.className = 'wp-edit-input';
      inX.value = pt[0]; inX.title = 'Edit Waypoint X';
      ['input', 'change'].forEach(function (ev) {
        inX.addEventListener(ev, function () {
          const v = Number(inX.value);
          if (inX.value !== '' && !isNaN(v)) { pts[idx][0] = v; NH.render(); }
        });
      });

      const inY = document.createElement('input');
      inY.type = 'number'; inY.step = '1'; inY.className = 'wp-edit-input';
      inY.value = pt[1]; inY.title = 'Edit Waypoint Y';
      ['input', 'change'].forEach(function (ev) {
        inY.addEventListener(ev, function () {
          const v = Number(inY.value);
          if (inY.value !== '' && !isNaN(v)) { pts[idx][1] = v; NH.render(); }
        });
      });

      grp.appendChild(inX);
      grp.appendChild(inY);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-xs btn-danger';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', function () {
        pts.splice(idx, 1);
        renderRoadDraftList();
        NH.render();
      });

      row.appendChild(idxSpan);
      row.appendChild(grp);
      row.appendChild(delBtn);
      box.appendChild(row);
    });
  }

  function updateRingModeUI() {
    const mode = $('rdRingMode') ? $('rdRingMode').value : 'center_radius';
    if ($('rdRingPaneCenter')) $('rdRingPaneCenter').style.display = mode === 'center_radius' ? 'block' : 'none';
    if ($('rdRingPaneDraw')) $('rdRingPaneDraw').style.display = mode === 'draw_map' ? 'block' : 'none';
    if ($('rdRingPaneDiam')) $('rdRingPaneDiam').style.display = mode === 'diameter' ? 'block' : 'none';
    if ($('rdRingPane3Pt')) $('rdRingPane3Pt').style.display = mode === 'three_point' ? 'block' : 'none';
    if (mode !== 'draw_map' && NH.runtime.toolMode === 'draw_ring') NH.setToolMode('pan');
    updateRingMethodPreviews();
  }

  function updateRingMethodPreviews() {
    // 2-Point Diameter live preview
    const dBox = $('rdDiamPreview');
    if (dBox) {
      const res = NH.circleFromDiameter(
        Number($('rdDiamX1').value), Number($('rdDiamY1').value),
        Number($('rdDiamX2').value), Number($('rdDiamY2').value)
      );
      if (res.ok) {
        dBox.style.color = 'var(--cyan-hi)';
        dBox.textContent = 'Center (' + res.cx + ', ' + res.cy + ') • R = ' + NH.fmtKm(res.r) + ' km';
      } else {
        dBox.style.color = '#fca5a5';
        dBox.textContent = res.error;
      }
    }
    // 3-Point Rim Circle live preview
    const p3Box = $('rd3Preview');
    if (p3Box) {
      const res = NH.circleFrom3Points(
        Number($('rd3X1').value), Number($('rd3Y1').value),
        Number($('rd3X2').value), Number($('rd3Y2').value),
        Number($('rd3X3').value), Number($('rd3Y3').value)
      );
      if (res.ok) {
        p3Box.style.color = 'var(--cyan-hi)';
        p3Box.textContent = 'Circumcenter (' + res.cx + ', ' + res.cy + ') • R = ' + NH.fmtKm(res.r) + ' km';
      } else {
        p3Box.style.color = '#fca5a5';
        p3Box.textContent = res.error;
      }
    }
  }

  ['rdDiamX1','rdDiamY1','rdDiamX2','rdDiamY2','rd3X1','rd3Y1','rd3X2','rd3Y2','rd3X3','rd3Y3'].forEach(function (id) {
    on(id, 'input', updateRingMethodPreviews);
  });
  on('rdRingMode', 'change', updateRingModeUI);
  on('btnRdRingDrawMap', 'click', function () {
    NH.setToolMode(NH.runtime.toolMode === 'draw_ring' ? 'pan' : 'draw_ring');
    NH.closeMobile();
  });

  function resetRoadForm() {
    $('rdEditId').value = '';
    $('rdName').value = '';
    $('rdType').value = 'Highway';
    $('rdShape').value = 'straight';
    $('rdStatus').value = 'BUILT';
    $('rdWaypointControls').style.display = 'block';
    $('rdRingControls').style.display = 'none';
    if ($('rdRingMode')) $('rdRingMode').value = 'center_radius';
    updateRingModeUI();
    $('rdFormTitle').textContent = 'Advanced Road & Cable Builder';
    $('btnRdSave').textContent = 'Save Route';
    $('btnRdCancelEdit').style.display = 'none';
    NH.runtime.roadDraftPts = [];
    NH.runtime.ringDrawCenter = null;
    NH.runtime.ringDrawCursor = null;
    renderRoadDraftList();
    if (NH.runtime.toolMode === 'draw_road' || NH.runtime.toolMode === 'draw_ring') NH.setToolMode('pan');
  }

  function editRoad(rd) {
    $('rdEditId').value = rd.id;
    $('rdName').value = rd.name;
    $('rdType').value = rd.type;
    $('rdShape').value = rd.shape;
    $('rdStatus').value = rd.status || 'BUILT';
    const isRing = rd.shape === 'ring';
    $('rdWaypointControls').style.display = isRing ? 'none' : 'block';
    $('rdRingControls').style.display = isRing ? 'block' : 'none';
    if (isRing && rd.ring) {
      $('rdRingMode').value = 'center_radius';
      updateRingModeUI();
      $('rdRingX').value = rd.ring.cx;
      $('rdRingY').value = rd.ring.cy;
      $('rdRingR').value = rd.ring.r;
    } else {
      NH.runtime.roadDraftPts = (rd.points || []).map(function (p) { return [p[0], p[1]]; });
      renderRoadDraftList();
    }
    $('rdFormTitle').textContent = 'Edit Route';
    $('btnRdSave').textContent = 'Update Route';
    $('btnRdCancelEdit').style.display = 'inline-flex';
  }

  function renderRoads() {
    const box = $('roadList');
    const batchBar = $('roadBatchToggleBar');
    const batchSum = $('roadBatchSummary');
    const batchBtn = $('btnToggleBatchRoads');

    const batchCount = NH.state.roads.filter(function (r) { return !!r.batchId; }).length;
    if (batchBar) {
      batchBar.style.display = batchCount > 0 ? 'flex' : 'none';
      if (batchSum) batchSum.textContent = batchCount + ' batch ' + (batchCount === 1 ? 'line' : 'lines') + (NH.runtime.hideBatchRoads ? ' hidden' : ' shown');
      if (batchBtn) batchBtn.textContent = NH.runtime.hideBatchRoads ? 'Expand Batch Items' : 'Hide Batch Items';
    }

    if (!box) return;
    box.innerHTML = '';
    for (let i = 0; i < NH.state.roads.length; i++) {
      const rd = NH.state.roads[i];
      if (rd.batchId && NH.runtime.hideBatchRoads) continue;
      const st = NH.ROAD_STYLES[rd.type] || NH.ROAD_STYLES.Highway;
      const ana = NH.analyzeRoadGeometry(rd, !rd.batchId);
      const epStr = rd.shape === 'ring' && rd.ring
        ? ('Center: (' + rd.ring.cx + ', ' + rd.ring.cy + '), R = ' + NH.fmtKm(rd.ring.r) + ' km')
        : (rd.points && rd.points.length >= 2)
          ? ('Start: (' + rd.points[0][0] + ', ' + rd.points[0][1] + ') -> End: (' + rd.points[rd.points.length - 1][0] + ', ' + rd.points[rd.points.length - 1][1] + ')')
          : '—';
      const stopsStr = ana.stops.length ? ('Stops: ' + ana.stops.map(function (s) { return s.name.replace(/\s*\(#[^)]+\)/g, ''); }).join(' → ')) : '';
      const intStr = ana.intersections.length ? ('Intersects: ' + ana.intersections.map(function (it) { return it.name; }).join(', ')) : '';

      const div = document.createElement('div');
      div.className = 'list-item';
      div.innerHTML =
        '<div class="item-main">' +
          '<div class="item-title">' +
            '<span class="dot" style="background:' + st.color + '"></span>' +
            '<span>' + NH.esc(rd.name) + '</span>' +
            (rd.status === 'PLANNED' ? '<span class="badge badge-planned">PLANNED</span>' : '') +
            (rd.batchId ? '<span class="badge badge-tag">BATCH</span>' : '') +
          '</div>' +
          '<div class="item-meta">' + NH.esc(rd.type) + ' • ' + NH.esc(rd.shape) + ' • ' + NH.fmtKm(ana.lengthKm) + ' km</div>' +
          '<div class="item-meta" style="color:var(--gold-hi);">' + NH.esc(epStr) + '</div>' +
          (stopsStr ? '<div class="item-note">' + NH.esc(stopsStr) + '</div>' : '') +
          (intStr ? '<div class="item-conn">' + NH.esc(intStr) + '</div>' : '') +
        '</div>' +
        '<div style="display:flex; gap:3px;">' +
          '<button class="btn btn-xs" data-a="edit">Edit</button>' +
          '<button class="btn btn-xs btn-danger" data-a="del">×</button>' +
        '</div>';

      div.addEventListener('click', function (e) {
        const a = e.target.dataset && e.target.dataset.a;
        if (a === 'edit') { e.stopPropagation(); editRoad(rd); return; }
        if (a === 'del') {
          e.stopPropagation();
          NH.confirmDialog('Delete Route', 'Remove "' + rd.name + '"?', function () {
            NH.pushUndo();
            NH.state.roads = NH.state.roads.filter(function (x) { return x.id !== rd.id; });
            NH.purgeEmptyBatches();
            NH.saveState(); NH.refreshAll(); NH.showToast('Route deleted');
          });
          return;
        }
        const pts = NH.getRoadSampledPoints(rd);
        const m = pts[Math.floor(pts.length / 2)];
        if (m) { NH.focusCoord(m[0], m[1], false); NH.closeMobile(); }
      });
      box.appendChild(div);
    }
  }

  on('btnToggleBatchRoads', 'click', function () {
    NH.runtime.hideBatchRoads = !NH.runtime.hideBatchRoads;
    renderRoads();
  });

  on('rdShape', 'change', function (e) {
    const isRing = e.target.value === 'ring';
    $('rdWaypointControls').style.display = isRing ? 'none' : 'block';
    $('rdRingControls').style.display = isRing ? 'block' : 'none';
    if (isRing && NH.runtime.toolMode === 'draw_road') NH.setToolMode('pan');
    if (!isRing && NH.runtime.toolMode === 'draw_ring') NH.setToolMode('pan');
    if (isRing) updateRingModeUI();
    NH.render();
  });
  on('rdRingCitySel', 'change', function (e) {
    const loc = NH.state.locations.find(function (l) { return l.id === e.target.value; });
    if (loc) { $('rdRingX').value = loc.x; $('rdRingY').value = loc.y; }
  });
  on('btnRdAddXY', 'click', function () {
    const x = Number($('rdWpX').value), y = Number($('rdWpY').value);
    if (isNaN(x) || isNaN(y)) return;
    NH.runtime.roadDraftPts.push([x, y]); renderRoadDraftList(); NH.render();
  });
  on('btnRdInsertCity', 'click', function () {
    const loc = NH.state.locations.find(function (l) { return l.id === $('rdInsertCitySel').value; });
    if (!loc) return;
    NH.runtime.roadDraftPts.push([loc.x, loc.y]); renderRoadDraftList(); NH.render();
  });
  on('btnRdDrawMap', 'click', function () {
    NH.setToolMode(NH.runtime.toolMode === 'draw_road' ? 'pan' : 'draw_road');
    NH.closeMobile();
  });
  on('btnRoadResetBuilder', 'click', function () { resetRoadForm(); NH.render(); });
  on('btnRdCancelEdit', 'click', function () { resetRoadForm(); NH.render(); });

  on('btnRdSave', 'click', function () {
    const editId = $('rdEditId').value;
    const shape = $('rdShape').value;
    const type = $('rdType').value;
    const status = $('rdStatus').value;
    let name = $('rdName').value.trim();
    let item = null;

    if (shape === 'ring') {
      const ringMode = $('rdRingMode') ? $('rdRingMode').value : 'center_radius';
      let cx, cy, r;
      if (ringMode === 'diameter') {
        const res = NH.circleFromDiameter(
          Number($('rdDiamX1').value), Number($('rdDiamY1').value),
          Number($('rdDiamX2').value), Number($('rdDiamY2').value)
        );
        if (!res.ok) { NH.showToast(res.error); return; }
        cx = res.cx; cy = res.cy; r = res.r;
      } else if (ringMode === 'three_point') {
        const res = NH.circleFrom3Points(
          Number($('rd3X1').value), Number($('rd3Y1').value),
          Number($('rd3X2').value), Number($('rd3Y2').value),
          Number($('rd3X3').value), Number($('rd3Y3').value)
        );
        if (!res.ok) { NH.showToast(res.error); return; }
        cx = res.cx; cy = res.cy; r = res.r;
      } else {
        cx = Number($('rdRingX').value);
        cy = Number($('rdRingY').value);
        r = Number($('rdRingR').value);
        if (isNaN(cx) || isNaN(cy) || !r || r < 5) { NH.showToast('Enter valid center & radius (>= 5 km)'); return; }
      }
      if (!name) name = NH.fmtKm(r) + ' km Ring ' + type;
      item = { id: editId || NH.uid('rd'), name: name, type: type, shape: 'ring', status: status, ring: { cx: cx, cy: cy, r: r }, points: [] };
    } else {
      if (NH.runtime.roadDraftPts.length < 2) { NH.showToast('Add at least 2 waypoints'); return; }
      if (!name) name = type + ' (' + NH.fmtKm(NH.polylineLength(NH.runtime.roadDraftPts)) + ' km)';
      item = {
        id: editId || NH.uid('rd'),
        name: name,
        type: type,
        shape: shape,
        status: status,
        points: NH.runtime.roadDraftPts.map(function (p) { return [p[0], p[1]]; })
      };
    }

    NH.pushUndo();
    if (editId) {
      const idx = NH.state.roads.findIndex(function (x) { return x.id === editId; });
      // Editing any batch item detaches its batchId!
      if (idx >= 0) NH.state.roads[idx] = item;
      NH.purgeEmptyBatches();
      NH.showToast('Updated "' + name + '"');
    } else {
      NH.state.roads.push(item);
      NH.showToast('Saved "' + name + '"');
    }
    resetRoadForm(); NH.saveState(); NH.refreshAll();
  });

  /* --- TERRAIN BUILDER & LIST --- */
  function renderTerDraftList() {
    const box = $('terPtList');
    if (!box) return;
    const pts = NH.runtime.terDraftPts;
    if (!pts.length) { box.innerHTML = '<span style="color:var(--dim);">No points yet (add 2+).</span>'; return; }
    box.innerHTML = '';
    pts.forEach(function (pt, idx) {
      const row = document.createElement('div');
      row.className = 'wp-row';

      const idxSpan = document.createElement('span');
      idxSpan.className = 'wp-idx';
      idxSpan.textContent = '#' + (idx + 1);

      const grp = document.createElement('div');
      grp.className = 'wp-edit-group';

      const inX = document.createElement('input');
      inX.type = 'number'; inX.step = '1'; inX.className = 'wp-edit-input'; inX.value = pt[0];
      ['input', 'change'].forEach(function (ev) { inX.addEventListener(ev, function () { const v = Number(inX.value); if (inX.value !== '' && !isNaN(v)) { pts[idx][0] = v; NH.render(); } }); });

      const inY = document.createElement('input');
      inY.type = 'number'; inY.step = '1'; inY.className = 'wp-edit-input'; inY.value = pt[1];
      ['input', 'change'].forEach(function (ev) { inY.addEventListener(ev, function () { const v = Number(inY.value); if (inY.value !== '' && !isNaN(v)) { pts[idx][1] = v; NH.render(); } }); });

      grp.appendChild(inX); grp.appendChild(inY);

      const delBtn = document.createElement('button');
      delBtn.type = 'button'; delBtn.className = 'btn btn-xs btn-danger'; delBtn.textContent = '×';
      delBtn.addEventListener('click', function () { pts.splice(idx, 1); renderTerDraftList(); NH.render(); });

      row.appendChild(idxSpan); row.appendChild(grp); row.appendChild(delBtn);
      box.appendChild(row);
    });
  }

  function resetTerForm() {
    $('terEditId').value = '';
    $('terName').value = '';
    $('terNotes').value = '';
    $('terType').value = 'River';
    $('terShape').value = 'polyline';
    $('terPass').value = 'Passable / Cover';
    $('terPolyControls').style.display = 'block';
    $('terZoneControls').style.display = 'none';
    $('terFormTitle').textContent = 'Add Terrain / River / Border';
    $('btnTerSave').textContent = 'Save Terrain';
    $('btnTerCancel').style.display = 'none';
    NH.runtime.terDraftPts = [];
    renderTerDraftList();
    if (NH.runtime.toolMode === 'draw_terrain') NH.setToolMode('pan');
  }

  function editTerrain(tf) {
    $('terEditId').value = tf.id;
    $('terName').value = tf.name;
    $('terType').value = tf.type;
    $('terShape').value = tf.shape || 'polyline';
    $('terPass').value = tf.passability;
    $('terNotes').value = tf.notes || '';
    const isCircle = tf.shape === 'circle';
    $('terPolyControls').style.display = isCircle ? 'none' : 'block';
    $('terZoneControls').style.display = isCircle ? 'block' : 'none';
    if (isCircle) {
      $('terZoneX').value = tf.cx || 0;
      $('terZoneY').value = tf.cy || 0;
      $('terZoneR').value = tf.radius || 100;
    } else {
      NH.runtime.terDraftPts = (tf.points || []).map(function (p) { return [p[0], p[1]]; });
      renderTerDraftList();
    }
    $('terFormTitle').textContent = 'Edit Terrain';
    $('btnTerSave').textContent = 'Update Terrain';
    $('btnTerCancel').style.display = 'inline-flex';
  }

  function renderTerrain() {
    const box = $('terrainList');
    if (!box) return;
    box.innerHTML = '';
    for (let i = 0; i < NH.state.terrain.length; i++) {
      const tf = NH.state.terrain[i];
      const col = NH.TERRAIN_COLORS[tf.type] || '#94a3b8';
      const geoMeta = tf.shape === 'circle'
        ? ('Circle (' + (tf.cx || 0) + ', ' + (tf.cy || 0) + ') • R = ' + NH.fmtKm(tf.radius || 0) + ' km')
        : (NH.fmtKm(NH.polylineLength(tf.points || [])) + ' km');
      const div = document.createElement('div');
      div.className = 'list-item';
      div.innerHTML =
        '<div class="item-main">' +
          '<div class="item-title">' +
            '<input type="checkbox" ' + (tf.visible ? 'checked' : '') + ' data-a="tog" style="accent-color:#d4a24c;">' +
            '<span class="dot" style="background:' + col + '"></span>' +
            '<span>' + NH.esc(tf.name) + '</span>' +
          '</div>' +
          '<div class="item-meta">' + NH.esc(tf.type) + ' • ' + NH.esc(tf.passability) + ' • ' + NH.esc(geoMeta) + '</div>' +
          (tf.notes ? '<div class="item-note">' + NH.esc(tf.notes) + '</div>' : '') +
        '</div>' +
        '<div style="display:flex; gap:3px;">' +
          '<button class="btn btn-xs" data-a="edit">Edit</button>' +
          '<button class="btn btn-xs btn-danger" data-a="del">×</button>' +
        '</div>';

      div.addEventListener('click', function (e) {
        const a = e.target.dataset && e.target.dataset.a;
        if (a === 'tog') { e.stopPropagation(); NH.pushUndo(); tf.visible = e.target.checked; NH.saveState(); NH.render(); return; }
        if (a === 'edit') { e.stopPropagation(); editTerrain(tf); return; }
        if (a === 'del') {
          e.stopPropagation();
          NH.confirmDialog('Delete Terrain', 'Remove "' + tf.name + '"?', function () {
            NH.pushUndo();
            NH.state.terrain = NH.state.terrain.filter(function (x) { return x.id !== tf.id; });
            NH.saveState(); NH.refreshAll(); NH.showToast('Terrain deleted');
          });
          return;
        }
        if (tf.shape === 'circle') NH.focusCoord(tf.cx || 0, tf.cy || 0, false);
        else if (tf.points && tf.points.length) {
          const m = tf.points[Math.floor(tf.points.length / 2)];
          NH.focusCoord(m[0], m[1], false);
        }
        NH.closeMobile();
      });
      box.appendChild(div);
    }
  }

  on('terShape', 'change', function (e) {
    const isCircle = e.target.value === 'circle';
    $('terPolyControls').style.display = isCircle ? 'none' : 'block';
    $('terZoneControls').style.display = isCircle ? 'block' : 'none';
    if (isCircle && NH.runtime.toolMode === 'draw_terrain') NH.setToolMode('pan');
  });
  on('btnTerAddPt', 'click', function () {
    const x = Number($('terPtX').value), y = Number($('terPtY').value);
    if (isNaN(x) || isNaN(y)) return;
    NH.runtime.terDraftPts.push([x, y]); renderTerDraftList(); NH.render();
  });
  on('btnTerDrawMap', 'click', function () {
    NH.setToolMode(NH.runtime.toolMode === 'draw_terrain' ? 'pan' : 'draw_terrain');
    NH.closeMobile();
  });
  on('btnTerClearPts', 'click', function () { NH.runtime.terDraftPts = []; renderTerDraftList(); NH.render(); });
  on('btnTerCancel', 'click', function () { resetTerForm(); NH.render(); });

  on('btnTerSave', 'click', function () {
    const editId = $('terEditId').value;
    const type = $('terType').value;
    const shape = $('terShape').value;
    const name = $('terName').value.trim() || (type + ' Feature');
    const passability = $('terPass').value;
    const notes = $('terNotes').value.trim();
    let item = null;

    if (shape === 'circle') {
      const cx = Number($('terZoneX').value), cy = Number($('terZoneY').value), radius = Number($('terZoneR').value);
      if (isNaN(cx) || isNaN(cy) || !radius || radius < 5) { NH.showToast('Enter valid center & radius'); return; }
      item = { id: editId || NH.uid('ter'), name: name, type: type, shape: 'circle', cx: cx, cy: cy, radius: radius, passability: passability, notes: notes, visible: true };
    } else {
      if (NH.runtime.terDraftPts.length < 2) { NH.showToast('Add at least 2 points'); return; }
      item = { id: editId || NH.uid('ter'), name: name, type: type, shape: 'polyline', passability: passability, notes: notes, visible: true, points: NH.runtime.terDraftPts.map(function (p) { return [p[0], p[1]]; }) };
    }

    NH.pushUndo();
    if (editId) {
      const idx = NH.state.terrain.findIndex(function (x) { return x.id === editId; });
      if (idx >= 0) { item.visible = NH.state.terrain[idx].visible; NH.state.terrain[idx] = item; }
      NH.showToast('Updated "' + name + '"');
    } else {
      NH.state.terrain.push(item);
      NH.showToast('Saved "' + name + '"');
    }
    resetTerForm(); NH.saveState(); NH.refreshAll();
  });

  function populateCityDropdowns() {
    const rdSel = $('rdInsertCitySel'), ringSel = $('rdRingCitySel'), rafSel = $('rafAirbaseSelect');
    if (rdSel) rdSel.innerHTML = '';
    if (ringSel) ringSel.innerHTML = '<option value="">— Custom Center (X, Y) —</option>';
    if (rafSel) rafSel.innerHTML = '<option value="ALL">All [Airbase] Sites</option>';
    for (let i = 0; i < NH.state.locations.length; i++) {
      const l = NH.state.locations[i];
      const o = document.createElement('option');
      o.value = l.id; o.textContent = l.name + ' (' + l.x + ', ' + l.y + ')';
      if (rdSel) rdSel.appendChild(o);
      if (ringSel) ringSel.appendChild(o.cloneNode(true));
      if (rafSel && Array.isArray(l.tags) && l.tags.includes('Airbase')) rafSel.appendChild(o.cloneNode(true));
    }
    if (rafSel) rafSel.value = NH.state.settings.rafAirbaseId || 'ALL';
  }

  NH.refreshAll = function () {
    NH.purgeEmptyBatches();
    renderCities();
    renderTowers();
    renderRoads();
    if (NH.renderGridBatches) NH.renderGridBatches();
    renderTerrain();
    updateRangeCircleUI();
    if (NH.updateGridPreview) NH.updateGridPreview();
    NH.updateReadout(NH.runtime.selectedCoord.x, NH.runtime.selectedCoord.y);
    updateDebugUI();
    NH.render();
  };

  /* =========================================================================
     5. TOOL MODES & MODE BANNER
     ========================================================================= */
  NH.updateModeBanner = function () {
    const m = NH.runtime.toolMode;
    const banner = $('modeBanner'), txt = $('modeBannerText');
    if (!banner || !txt) return;
    const msg = {
      ruler: 'Ruler Mode: Tap 2+ points (snaps to cities/towers)',
      range_circle: 'Range Circle: Tap map to center preview circle (non-saved)',
      eraser: NH.runtime.eraser.subMode === 'brush'
        ? ('Brush Eraser (' + NH.runtime.eraser.radiusKm + ' km): Drag to erase • 2-finger pan/zoom')
        : 'Exact Knife: Tap route/ring/terrain to split cleanly (snaps to cities/intersections)',
      fog_brush: 'Fog Reveal Brush: Drag on map to clear fog',
      draw_road: 'Draw Road: Tap waypoints on map (snaps to cities/towers)',
      draw_ring: NH.runtime.ringDrawCenter
        ? ('Draw Ring: Center (' + NH.runtime.ringDrawCenter.x + ', ' + NH.runtime.ringDrawCenter.y + ') set — now tap Rim Edge')
        : 'Draw Ring: Tap Center on map (snaps to cities/towers)',
      draw_terrain: 'Draw Terrain: Tap points on map, then Save Terrain',
      draw_grid_box: 'Grid Box: Drag a rectangle on map to set Grid bounds'
    };
    if (msg[m]) { txt.textContent = msg[m]; banner.classList.add('visible'); }
    else banner.classList.remove('visible');
  };

  NH.setToolMode = function (m) {
    const rt = NH.runtime;
    rt.toolMode = m;
    if (m !== 'ruler') rt.rulerPts = [];
    if (m !== 'draw_grid_box') rt.gridBoxDraft = null;
    if (m !== 'draw_ring') { rt.ringDrawCenter = null; rt.ringDrawCursor = null; }
    if (m === 'range_circle') rt.rangeCircle.active = true;
    if (m !== 'eraser') rt.eraser.cursorWorld = null;
    rt.snapPreview = null;

    if ($('btnModePan')) $('btnModePan').classList.toggle('btn-active', m === 'pan');
    if ($('btnModeRuler')) $('btnModeRuler').classList.toggle('btn-active', m === 'ruler');
    if ($('btnModeCircle')) $('btnModeCircle').classList.toggle('btn-active', m === 'range_circle');
    if ($('btnModeEraser')) $('btnModeEraser').classList.toggle('btn-active', m === 'eraser');
    if ($('btnModeFog')) $('btnModeFog').classList.toggle('btn-active', m === 'fog_brush');

    if (NH.canvas) {
      NH.canvas.classList.toggle('crosshair', m !== 'pan' && !(m === 'eraser' && rt.eraser.subMode === 'brush'));
    }
    if (m === 'fog_brush' && !NH.state.settings.fogEnabled) {
      NH.state.settings.fogEnabled = true;
      NH.syncSettingsUI();
    }
    if (NH.syncEraserUI) NH.syncEraserUI();
    NH.updateModeBanner();
    updateRangeCircleUI();
    NH.updateReadout(rt.selectedCoord.x, rt.selectedCoord.y);
    NH.render();
  };

  on('btnModePan', 'click', function () { NH.setToolMode('pan'); });
  on('btnModeRuler', 'click', function () { NH.setToolMode(NH.runtime.toolMode === 'ruler' ? 'pan' : 'ruler'); });
  on('btnModeCircle', 'click', function () {
    if (NH.runtime.toolMode === 'range_circle') { NH.runtime.rangeCircle.active = false; NH.setToolMode('pan'); }
    else NH.setToolMode('range_circle');
  });
  on('btnModeEraser', 'click', function () {
    NH.setToolMode(NH.runtime.toolMode === 'eraser' ? 'pan' : 'eraser');
    NH.closeMobile();
  });
  on('btnModeFog', 'click', function () { NH.setToolMode(NH.runtime.toolMode === 'fog_brush' ? 'pan' : 'fog_brush'); });
  on('btnFogBrushSide', 'click', function () { NH.setToolMode('fog_brush'); NH.closeMobile(); });
  on('btnExitMode', 'click', function () { NH.setToolMode('pan'); });
  on('btnUndo', 'click', NH.performUndo);

  on('btnRcClear', 'click', function () {
    NH.runtime.rangeCircle.active = false;
    if (NH.runtime.toolMode === 'range_circle') NH.setToolMode('pan');
    updateRangeCircleUI();
    NH.updateReadout(NH.runtime.selectedCoord.x, NH.runtime.selectedCoord.y);
    NH.render();
  });
  on('rcPreset', 'change', function (e) {
    if (e.target.value !== 'custom') {
      NH.runtime.rangeCircle.r = Number(e.target.value);
      NH.runtime.rangeCircle.active = true;
      updateRangeCircleUI();
      NH.updateReadout(NH.runtime.selectedCoord.x, NH.runtime.selectedCoord.y);
      NH.render();
    }
  });
  on('rcRadius', 'input', function (e) {
    NH.runtime.rangeCircle.r = Math.max(10, Number(e.target.value) || 100);
    NH.runtime.rangeCircle.active = true;
    const p = $('rcPreset');
    if (p) p.value = ['50','100','500','525','650','1000','1100','1800','2250','3750','4000'].includes(String(NH.runtime.rangeCircle.r)) ? String(NH.runtime.rangeCircle.r) : 'custom';
    updateRangeCircleUI();
    NH.updateReadout(NH.runtime.selectedCoord.x, NH.runtime.selectedCoord.y);
    NH.render();
  });

  window.addEventListener('keydown', function (e) {
    const tag = document.activeElement && document.activeElement.tagName;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !['INPUT', 'TEXTAREA'].includes(tag)) {
      e.preventDefault(); NH.performUndo();
    }
    if (e.key === 'Escape' && NH.runtime.toolMode !== 'pan') NH.setToolMode('pan');
  });

  /* =========================================================================
     6. POINTER & FULL TOUCHSCREEN INTERACTION (INCLUDING TOUCH DRAG PINS)
     ========================================================================= */
  on('btnZoomIn', 'click', function () { NH.runtime.cam.scale = Math.min(6, NH.runtime.cam.scale * 1.3); NH.render(); });
  on('btnZoomOut', 'click', function () { NH.runtime.cam.scale = Math.max(0.12, NH.runtime.cam.scale / 1.3); NH.render(); });
  on('btnFitAll', 'click', function () { NH.fitBox(-2820, 420, -2720, 400); });
  on('btnCenter0', 'click', function () { NH.runtime.cam.x = 0; NH.runtime.cam.y = 0; NH.runtime.cam.scale = 1.3; NH.updateReadout(0, 0); NH.render(); });

  function findSnapTarget(sx, sy) {
    let best = null, bestD = 15;
    for (let i = 0; i < NH.state.locations.length; i++) {
      const l = NH.state.locations[i];
      const p = NH.worldToScreen(l.x, l.y);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bestD) { bestD = d; best = { x: l.x, y: l.y, name: l.name }; }
    }
    for (let i = 0; i < NH.state.towers.length; i++) {
      const t = NH.state.towers[i];
      if (!t.active) continue;
      const p = NH.worldToScreen(t.x, t.y);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bestD) { bestD = d; best = { x: t.x, y: t.y, name: t.name }; }
    }
    return best;
  }

  function hitTestPin(sx, sy, isTouch) {
    const cityTol = isTouch ? 22 : 14;
    const towerTol = isTouch ? 20 : 12;
    if (NH.state.settings.showCities) {
      for (let i = 0; i < NH.state.locations.length; i++) {
        const l = NH.state.locations[i];
        const p = NH.worldToScreen(l.x, l.y);
        if (Math.hypot(p.x - sx, p.y - sy) < cityTol) return { kind: 'city', obj: l };
      }
    }
    if (NH.state.settings.showTowers) {
      for (let i = 0; i < NH.state.towers.length; i++) {
        const t = NH.state.towers[i];
        if (!t.active) continue;
        const p = NH.worldToScreen(t.x, t.y);
        if (Math.hypot(p.x - sx, p.y - sy) < towerTol) return { kind: 'tower', obj: t };
      }
    }
    return null;
  }

  function paintFogAt(wx, wy) {
    const r = Number($('fogBrushRadius').value) || 120;
    NH.state.fogReveals.push({ x: Math.round(wx), y: Math.round(wy), r: r });
    NH.render();
  }

  function handleTap(sx, sy, isTouch) {
    const rt = NH.runtime;
    const wpt = NH.screenToWorld(sx, sy);

    if (rt.toolMode === 'eraser' && rt.eraser.subMode === 'knife') {
      NH.applyKnifeAt(sx, sy);
      return;
    }

    const snapModes = ['draw_road', 'draw_ring', 'ruler', 'range_circle'];
    const snapped = snapModes.includes(rt.toolMode) ? findSnapTarget(sx, sy) : null;
    const rx = snapped ? snapped.x : Math.round(wpt.x);
    const ry = snapped ? snapped.y : Math.round(wpt.y);

    if (rt.toolMode === 'ruler') {
      rt.rulerPts.push([rx, ry]); NH.updateReadout(rx, ry); NH.render(); return;
    }
    if (rt.toolMode === 'range_circle') {
      rt.rangeCircle.active = true; rt.rangeCircle.x = rx; rt.rangeCircle.y = ry;
      updateRangeCircleUI(); NH.updateReadout(rx, ry); NH.render(); return;
    }
    if (rt.toolMode === 'draw_road') {
      rt.roadDraftPts.push([rx, ry]); renderRoadDraftList(); NH.render(); return;
    }
    if (rt.toolMode === 'draw_ring') {
      if (!rt.ringDrawCenter) {
        rt.ringDrawCenter = { x: rx, y: ry };
        rt.ringDrawCursor = { x: rx, y: ry };
        NH.updateModeBanner();
        NH.render();
      } else {
        const rKm = Math.round(NH.distKm(rt.ringDrawCenter.x, rt.ringDrawCenter.y, rx, ry));
        if (rKm < 5) { NH.showToast('Tap an edge at least 5 km from center'); return; }
        $('rdRingX').value = rt.ringDrawCenter.x;
        $('rdRingY').value = rt.ringDrawCenter.y;
        $('rdRingR').value = rKm;
        const info = $('rdRingDrawInfo');
        if (info) info.textContent = 'Captured: Center (' + rt.ringDrawCenter.x + ', ' + rt.ringDrawCenter.y + '), R = ' + NH.fmtKm(rKm) + ' km — click Save Route!';
        NH.setToolMode('pan');
        openTab('roads');
        NH.showToast('Captured Ring: Center (' + $('rdRingX').value + ', ' + $('rdRingY').value + '), R = ' + NH.fmtKm(rKm) + ' km');
      }
      return;
    }
    if (rt.toolMode === 'draw_terrain') {
      rt.terDraftPts.push([rx, ry]); renderTerDraftList(); NH.render(); return;
    }

    const hit = hitTestPin(sx, sy, isTouch);
    if (hit && hit.kind === 'city') {
      rt.selectedCityId = hit.obj.id;
      NH.updateReadout(hit.obj.x, hit.obj.y);
      renderCities();
    } else {
      rt.selectedCityId = null;
      NH.updateReadout(rx, ry);
      renderCities();
    }
    NH.render();
  }

  let dragMode = null, draggedPin = null, eraserStrokeState = null, lastBrushWorld = null;
  let dragStart = { x: 0, y: 0 }, camStart = { x: 0, y: 0 }, downTime = 0;
  let pinchDist = 0, pinchScale = 1, pinchMid = { x: 0, y: 0 }, pinchCamStart = { x: 0, y: 0 };
  let touchMoved = false;

  function finalizePinDrag() {
    if (!draggedPin) return;
    if (draggedPin.kind === 'tower' && draggedPin.obj.batchId) {
      delete draggedPin.obj.batchId;
      NH.purgeEmptyBatches();
    }
    NH.saveState();
    NH.refreshAll();
    NH.showToast('Moved to (' + draggedPin.obj.x + ', ' + draggedPin.obj.y + ')');
    draggedPin = null;
  }

  function finalizeGridBox() {
    const gb = NH.runtime.gridBoxDraft;
    if (!gb) return;
    $('gbXMin').value = Math.min(gb.x1, gb.x2);
    $('gbYMin').value = Math.max(gb.y1, gb.y2);
    $('gbXMax').value = Math.max(gb.x1, gb.x2);
    $('gbYMax').value = Math.min(gb.y1, gb.y2);
    NH.runtime.gridBoxDraft = null;
    NH.setToolMode('pan');
    openTab('grid');
    NH.updateGridPreview();
    NH.showToast('Grid bounds captured from box');
  }

  function finalizeEraserStroke() {
    if (eraserStrokeState && eraserStrokeState.modified) {
      NH.purgeEmptyBatches();
      NH.saveState();
      NH.refreshAll();
    }
    eraserStrokeState = null;
    lastBrushWorld = null;
  }

  function bindCanvasEvents() {
    const canvas = NH.canvas;
    if (!canvas) return;

    canvas.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
      const rt = NH.runtime;
      dragStart = { x: e.clientX, y: e.clientY };
      camStart = { x: rt.cam.x, y: rt.cam.y };
      downTime = performance.now();

      if (rt.toolMode === 'draw_grid_box') {
        const wpt = NH.screenToWorld(sx, sy);
        rt.gridBoxDraft = { x1: Math.round(wpt.x), y1: Math.round(wpt.y), x2: Math.round(wpt.x), y2: Math.round(wpt.y) };
        dragMode = 'grid_box'; NH.render(); return;
      }
      if (rt.toolMode === 'fog_brush') {
        NH.pushUndo(); dragMode = 'fog';
        const wpt = NH.screenToWorld(sx, sy); paintFogAt(wpt.x, wpt.y);
        return;
      }
      if (rt.toolMode === 'eraser' && rt.eraser.subMode === 'brush') {
        dragMode = 'eraser_brush';
        eraserStrokeState = { pushedUndo: false, modified: false };
        const wpt = NH.screenToWorld(sx, sy);
        rt.eraser.cursorWorld = wpt;
        lastBrushWorld = wpt;
        NH.applyBrushAt(wpt.x, wpt.y, eraserStrokeState);
        return;
      }
      if (rt.toolMode === 'eraser' && rt.eraser.subMode === 'knife') {
        dragMode = 'knife_tap';
        return;
      }
      if (NH.state.settings.dragPins && rt.toolMode === 'pan') {
        const hit = hitTestPin(sx, sy, false);
        if (hit) {
          NH.pushUndo(); dragMode = 'pin'; draggedPin = hit;
          canvas.classList.add('dragging'); return;
        }
      }
      dragMode = 'pan';
      canvas.classList.add('dragging');
    });

    window.addEventListener('mousemove', function (e) {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
      const inside = sx >= 0 && sy >= 0 && sx <= rect.width && sy <= rect.height;
      const rt = NH.runtime;

      if (dragMode === 'grid_box' && rt.gridBoxDraft) {
        const wpt = NH.screenToWorld(sx, sy);
        rt.gridBoxDraft.x2 = Math.round(wpt.x); rt.gridBoxDraft.y2 = Math.round(wpt.y);
        NH.render(); return;
      }
      if (dragMode === 'fog') {
        const wpt = NH.screenToWorld(sx, sy); paintFogAt(wpt.x, wpt.y); return;
      }
      if (dragMode === 'eraser_brush') {
        const wpt = NH.screenToWorld(sx, sy);
        rt.eraser.cursorWorld = wpt;
        if (lastBrushWorld) NH.applyBrushSegment(lastBrushWorld.x, lastBrushWorld.y, wpt.x, wpt.y, eraserStrokeState);
        else NH.applyBrushAt(wpt.x, wpt.y, eraserStrokeState);
        lastBrushWorld = wpt;
        NH.render(); return;
      }
      if (dragMode === 'pin' && draggedPin) {
        const wpt = NH.screenToWorld(sx, sy);
        draggedPin.obj.x = Math.round(wpt.x);
        draggedPin.obj.y = Math.round(wpt.y);
        NH.updateReadout(draggedPin.obj.x, draggedPin.obj.y);
        NH.render(); return;
      }
      if (dragMode === 'pan') {
        rt.cam.x = camStart.x - (e.clientX - dragStart.x) / rt.cam.scale;
        rt.cam.y = camStart.y + (e.clientY - dragStart.y) / rt.cam.scale;
        NH.render(); return;
      }

      if (rt.toolMode === 'eraser') {
        rt.eraser.cursorWorld = inside ? NH.screenToWorld(sx, sy) : null;
        rt.snapPreview = (inside && rt.eraser.subMode === 'knife') ? NH.findKnifeSnapTarget(sx, sy) : null;
        NH.render();
      } else if (rt.toolMode === 'draw_ring' && rt.ringDrawCenter && inside) {
        const sn = findSnapTarget(sx, sy);
        const wpt = NH.screenToWorld(sx, sy);
        rt.snapPreview = sn;
        rt.ringDrawCursor = sn ? { x: sn.x, y: sn.y } : { x: Math.round(wpt.x), y: Math.round(wpt.y) };
        NH.render();
      } else if (['draw_road', 'draw_ring', 'ruler', 'range_circle'].includes(rt.toolMode)) {
        const prev = rt.snapPreview;
        rt.snapPreview = inside ? findSnapTarget(sx, sy) : null;
        if (prev !== rt.snapPreview) NH.render();
      }

      // Hover tooltip
      const tip = $('hoverTip');
      if (!tip) return;
      if (inside && rt.toolMode !== 'eraser') {
        const hit = hitTestPin(sx, sy, false);
        if (hit) {
          tip.style.display = 'block';
          tip.style.left = Math.min(rect.width - 285, sx + 14) + 'px';
          tip.style.top = Math.max(8, sy - 10) + 'px';
          if (hit.kind === 'city') {
            const compressedKeys = NH.getCompressedRoadBatchKeys();
            const cr = NH.getCityConnectedRoutes(hit.obj);
            const names = [];
            const seen = new Set();
            cr.forEach(function (r) {
              const lbl = NH.formatConnectedRouteTag(r, compressedKeys);
              if (!seen.has(lbl)) { seen.add(lbl); names.push(lbl); }
            });
            $('htTitle').textContent = hit.obj.name;
            $('htSub').textContent = '(' + hit.obj.x + ', ' + hit.obj.y + ') • ' + hit.obj.type + ' • [' + hit.obj.status + ']' + (hit.obj.secret ? ' • [SECRET]' : '');
            $('htConn').textContent = names.length ? ('Connected Routes: ' + names.join(', ')) : '';
            $('htNote').textContent = hit.obj.notes || '';
          } else {
            const st = NH.computeTowerConnectivity().statusById[hit.obj.id];
            $('htTitle').textContent = hit.obj.name;
            $('htSub').textContent = '(' + hit.obj.x + ', ' + hit.obj.y + ') • [' + st + '] • ' + hit.obj.powerFeed;
            $('htConn').textContent = '';
            $('htNote').textContent = hit.obj.notes || '';
          }
        } else tip.style.display = 'none';
      } else tip.style.display = 'none';
    });

    window.addEventListener('mouseup', function (e) {
      if (!dragMode) return;
      const prev = dragMode;
      dragMode = null;
      canvas.classList.remove('dragging');
      if (prev === 'grid_box') { finalizeGridBox(); return; }
      if (prev === 'pin') { finalizePinDrag(); return; }
      if (prev === 'fog') { NH.saveState(); return; }
      if (prev === 'eraser_brush') { finalizeEraserStroke(); return; }
      if (prev === 'knife_tap') {
        const rect = canvas.getBoundingClientRect();
        handleTap(e.clientX - rect.left, e.clientY - rect.top, false);
        return;
      }
      if (prev === 'pan' && Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y) < 6 && performance.now() - downTime < 450) {
        const rect = canvas.getBoundingClientRect();
        handleTap(e.clientX - rect.left, e.clientY - rect.top, false);
      }
    });

    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
      const before = NH.screenToWorld(sx, sy);
      NH.runtime.cam.scale = Math.max(0.12, Math.min(6, NH.runtime.cam.scale * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
      const after = NH.screenToWorld(sx, sy);
      NH.runtime.cam.x += before.x - after.x;
      NH.runtime.cam.y += before.y - after.y;
      NH.render();
    }, { passive: false });

    /* --- FULL TOUCHSCREEN GESTURES (iPhone Safari / iPad / Koder) --- */
    canvas.addEventListener('touchstart', function (e) {
      const rect = canvas.getBoundingClientRect();
      const rt = NH.runtime;

      if (e.touches.length === 1) {
        const t0 = e.touches[0];
        const sx = t0.clientX - rect.left, sy = t0.clientY - rect.top;
        dragStart = { x: t0.clientX, y: t0.clientY };
        camStart = { x: rt.cam.x, y: rt.cam.y };
        downTime = performance.now();
        touchMoved = false;

        if (rt.toolMode === 'draw_grid_box') {
          const wpt = NH.screenToWorld(sx, sy);
          rt.gridBoxDraft = { x1: Math.round(wpt.x), y1: Math.round(wpt.y), x2: Math.round(wpt.x), y2: Math.round(wpt.y) };
          dragMode = 'grid_box'; NH.render();
        } else if (rt.toolMode === 'fog_brush') {
          NH.pushUndo(); dragMode = 'fog';
          const wpt = NH.screenToWorld(sx, sy); paintFogAt(wpt.x, wpt.y);
        } else if (rt.toolMode === 'eraser' && rt.eraser.subMode === 'brush') {
          dragMode = 'eraser_brush';
          eraserStrokeState = { pushedUndo: false, modified: false };
          const wpt = NH.screenToWorld(sx, sy);
          rt.eraser.cursorWorld = wpt;
          lastBrushWorld = wpt;
          NH.applyBrushAt(wpt.x, wpt.y, eraserStrokeState);
        } else if (rt.toolMode === 'eraser' && rt.eraser.subMode === 'knife') {
          dragMode = 'knife_tap';
          rt.eraser.cursorWorld = NH.screenToWorld(sx, sy);
          rt.snapPreview = NH.findKnifeSnapTarget(sx, sy);
          NH.render();
        } else if (NH.state.settings.dragPins && rt.toolMode === 'pan') {
          // Wired touch Drag Pins: ON for iPhone/iPad!
          const hit = hitTestPin(sx, sy, true);
          if (hit) {
            NH.pushUndo();
            dragMode = 'pin';
            draggedPin = hit;
            touchMoved = true;
          } else {
            dragMode = 'pan';
          }
        } else {
          dragMode = 'pan';
        }
      } else if (e.touches.length === 2) {
        // Switching to 2-finger pinch/pan cleanly finishes any active 1-finger stroke
        if (dragMode === 'eraser_brush') finalizeEraserStroke();
        if (dragMode === 'pin') finalizePinDrag();
        if (dragMode === 'fog') NH.saveState();
        dragMode = 'pinch';
        touchMoved = true;
        const t0 = e.touches[0], t1 = e.touches[1];
        pinchDist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
        pinchScale = rt.cam.scale;
        pinchMid = { x: (t0.clientX + t1.clientX) / 2, y: (t0.clientY + t1.clientY) / 2 };
        pinchCamStart = { x: rt.cam.x, y: rt.cam.y };
      }
    }, { passive: true });

    canvas.addEventListener('touchmove', function (e) {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const rt = NH.runtime;

      if (e.touches.length === 1) {
        const t0 = e.touches[0];
        const sx = t0.clientX - rect.left, sy = t0.clientY - rect.top;

        if (dragMode === 'grid_box' && rt.gridBoxDraft) {
          const wpt = NH.screenToWorld(sx, sy);
          rt.gridBoxDraft.x2 = Math.round(wpt.x); rt.gridBoxDraft.y2 = Math.round(wpt.y);
          NH.render(); return;
        }
        if (dragMode === 'fog') {
          const wpt = NH.screenToWorld(sx, sy); paintFogAt(wpt.x, wpt.y); return;
        }
        if (dragMode === 'eraser_brush') {
          const wpt = NH.screenToWorld(sx, sy);
          rt.eraser.cursorWorld = wpt;
          if (lastBrushWorld) NH.applyBrushSegment(lastBrushWorld.x, lastBrushWorld.y, wpt.x, wpt.y, eraserStrokeState);
          else NH.applyBrushAt(wpt.x, wpt.y, eraserStrokeState);
          lastBrushWorld = wpt;
          NH.render(); return;
        }
        if (dragMode === 'pin' && draggedPin) {
          const wpt = NH.screenToWorld(sx, sy);
          draggedPin.obj.x = Math.round(wpt.x);
          draggedPin.obj.y = Math.round(wpt.y);
          NH.updateReadout(draggedPin.obj.x, draggedPin.obj.y);
          NH.render(); return;
        }
        if (dragMode === 'pan') {
          const dx = t0.clientX - dragStart.x, dy = t0.clientY - dragStart.y;
          if (Math.hypot(dx, dy) > 10) touchMoved = true;
          rt.cam.x = camStart.x - dx / rt.cam.scale;
          rt.cam.y = camStart.y + dy / rt.cam.scale;
          NH.render();
        }
      } else if (e.touches.length === 2 && pinchDist > 0) {
        const t0 = e.touches[0], t1 = e.touches[1];
        const d = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
        const midX = (t0.clientX + t1.clientX) / 2, midY = (t0.clientY + t1.clientY) / 2;
        const newScale = Math.max(0.12, Math.min(6, pinchScale * (d / pinchDist)));
        rt.cam.scale = newScale;
        rt.cam.x = pinchCamStart.x - (midX - pinchMid.x) / newScale;
        rt.cam.y = pinchCamStart.y + (midY - pinchMid.y) / newScale;
        NH.render();
      }
    }, { passive: false });

    canvas.addEventListener('touchend', function (e) {
      if (e.touches.length === 0) {
        const prev = dragMode;
        dragMode = null;
        pinchDist = 0;

        if (prev === 'grid_box') { finalizeGridBox(); }
        else if (prev === 'pin') { finalizePinDrag(); }
        else if (prev === 'fog') { NH.saveState(); }
        else if (prev === 'eraser_brush') {
          NH.runtime.eraser.cursorWorld = null;
          finalizeEraserStroke();
          NH.render();
        } else if (prev === 'knife_tap') {
          const rect = canvas.getBoundingClientRect();
          handleTap(dragStart.x - rect.left, dragStart.y - rect.top, true);
          NH.runtime.eraser.cursorWorld = null;
          NH.runtime.snapPreview = null;
          NH.render();
        } else if (prev === 'pan' && !touchMoved && performance.now() - downTime < 450) {
          const rect = canvas.getBoundingClientRect();
          handleTap(dragStart.x - rect.left, dragStart.y - rect.top, true);
        }
      }
    });
  }

  /* =========================================================================
     7. SETTINGS, EXPORTS, BACKUP & QUICK BUTTONS
     ========================================================================= */
  on('pinpointForm', 'submit', function (e) {
    e.preventDefault();
    const x = Number($('pinX').value), y = Number($('pinY').value);
    if (isNaN(x) || isNaN(y)) return;
    NH.runtime.selectedCityId = null;
    NH.focusCoord(x, y, true);
    renderCities();
    NH.showToast('Pinpointed (' + x + ', ' + y + ') km');
  });

  on('btnRoSaveCity', 'click', function () {
    resetCityForm();
    $('cityX').value = NH.runtime.selectedCoord.x;
    $('cityY').value = NH.runtime.selectedCoord.y;
    openTab('cities');
    $('cityName').focus();
  });
  on('btnRoAddTower', 'click', function () {
    resetTowerForm();
    $('towerX').value = NH.runtime.selectedCoord.x;
    $('towerY').value = NH.runtime.selectedCoord.y;
    openTab('towers');
    $('towerName').focus();
  });

  const boolBindings = [
    ['chkForceLabels', 'forceLabels'], ['chkCities', 'showCities'], ['chkTowers', 'showTowers'],
    ['chkSeismic', 'showSeismic'], ['chkRoads', 'showRoads'], ['chkPowerCables', 'showPowerCables'],
    ['chkTerrain', 'showTerrain'], ['chkGrid', 'showGrid'], ['chkFog', 'fogEnabled']
  ].concat(NH.RAF_SPECS.map(function (r) { return [r.key, r.key]; }));

  NH.syncSettingsUI = function () {
    for (let i = 0; i < boolBindings.length; i++) {
      const el = $(boolBindings[i][0]);
      if (el) el.checked = !!NH.state.settings[boolBindings[i][1]];
    }
    const trm = $('towerRangeMode');
    if (trm) trm.value = NH.state.settings.towerRangeMode;
    const btnDrag = $('btnDragPins');
    if (btnDrag) {
      btnDrag.textContent = 'Drag Pins: ' + (NH.state.settings.dragPins ? 'ON' : 'OFF');
      btnDrag.classList.toggle('btn-active', !!NH.state.settings.dragPins);
    }
    const btnFog = $('btnTopFogToggle');
    if (btnFog) {
      btnFog.textContent = 'Fog: ' + (NH.state.settings.fogEnabled ? 'ON' : 'OFF');
      btnFog.classList.toggle('btn-active', !!NH.state.settings.fogEnabled);
    }
  };

  boolBindings.forEach(function (pair) {
    on(pair[0], 'change', function (e) {
      NH.state.settings[pair[1]] = e.target.checked;
      NH.syncSettingsUI(); NH.saveState(); NH.render();
    });
  });

  on('btnDragPins', 'click', function () {
    NH.state.settings.dragPins = !NH.state.settings.dragPins;
    NH.syncSettingsUI(); NH.saveState();
    NH.showToast(NH.state.settings.dragPins ? 'Drag Pins UNLOCKED (Mouse & Touch)' : 'Drag Pins LOCKED');
  });
  on('btnTopFogToggle', 'click', function () {
    NH.state.settings.fogEnabled = !NH.state.settings.fogEnabled;
    NH.syncSettingsUI(); NH.saveState(); NH.render();
  });
  on('towerRangeMode', 'change', function (e) { NH.state.settings.towerRangeMode = e.target.value; NH.saveState(); NH.render(); });
  on('rafAirbaseSelect', 'change', function (e) { NH.state.settings.rafAirbaseId = e.target.value; NH.saveState(); NH.render(); });
  on('fogBrushRadius', 'input', function (e) { const v = $('fogBrushVal'); if (v) v.textContent = e.target.value + ' km'; });
  on('btnFogClearManual', 'click', function () {
    NH.confirmDialog('Clear Manual Fog Strokes', 'Erase all manually painted Fog of War reveal corridors?', function () {
      NH.pushUndo(); NH.state.fogReveals = []; NH.saveState(); NH.render(); NH.showToast('Manual fog strokes cleared');
    });
  });

  // WORLD_MAP_INDEX.txt Modal & Download
  let latestIndex = '';
  on('btnExportIndexTop', 'click', function () {
    latestIndex = NH.buildWorldMapIndex();
    $('indexPreview').textContent = latestIndex;
    $('indexModal').classList.add('open');
    NH.downloadFile('WORLD_MAP_INDEX.txt', latestIndex);
    NH.showToast('Downloaded WORLD_MAP_INDEX.txt');
  });
  on('btnIndexCopy', 'click', function () { NH.copyText(latestIndex, 'Copied WORLD_MAP_INDEX.txt!'); });
  on('btnIndexDownload', 'click', function () { NH.downloadFile('WORLD_MAP_INDEX.txt', latestIndex); NH.showToast('Downloaded WORLD_MAP_INDEX.txt'); });
  on('btnIndexClose', 'click', function () { $('indexModal').classList.remove('open'); });

  // 2x PNG Snapshot
  on('btnSnapshot', 'click', function () { NH.exportPngSnapshot(); });

  // JSON Backup, Clear Non-Base Infrastructure & Reset
  on('btnExportJson', 'click', function () {
    NH.downloadFile('old_lands_nerve_hall_v2_4_' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(NH.state, null, 2));
    NH.showToast('Exported JSON Backup');
  });
  on('btnImportJson', 'click', function () { const imp = $('importFile'); if (imp) imp.click(); });
  on('importFile', 'change', function (e) {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = function () {
      try {
        const p = JSON.parse(r.result);
        if (!Array.isArray(p.locations) || !Array.isArray(p.towers)) throw new Error('Invalid backup structure');
        NH.pushUndo();
        NH.state = NH.migrateLoadedState(p, !p._v24Migrated);
        NH.purgeEmptyBatches();
        NH.saveState(); NH.syncSettingsUI(); NH.refreshAll();
        NH.showToast('JSON Backup Imported & Migrated to v2.4');
      } catch (err) { NH.showToast('Invalid JSON file'); }
      e.target.value = '';
    };
    r.readAsText(f);
  });

  on('btnClearInfra', 'click', function () {
    NH.confirmDialog('Clear Non-Base Infrastructure', 'Delete all roads, power cables, #B13 towers, seismic rings, and grid batches while keeping all Cities/Bases/Ruins and Terrain intact?', NH.clearNonBaseInfra);
  });

  on('btnResetDefaults', 'click', function () {
    NH.confirmDialog('Reset to Canon Defaults', 'Replace all custom map edits with the clean v2.4 Sun Kingdom canon baseline?', NH.resetToCanonDefaults);
  });

  /* =========================================================================
     8. BOOTSTRAP
     ========================================================================= */
  NH.initCanvas();
  bindCanvasEvents();
  if (NH.initGridBuilderUI) NH.initGridBuilderUI();
  if (NH.initEraserUI) NH.initEraserUI();
  window.addEventListener('resize', NH.resizeCanvas);
  NH.syncSettingsUI();
  if (NH.syncEraserUI) NH.syncEraserUI();
  NH.resizeCanvas();
  requestAnimationFrame(function () {
    NH.resizeCanvas();
    NH.fitBox(-320, 380, -200, 340);
    NH.refreshAll();
  });
})();
