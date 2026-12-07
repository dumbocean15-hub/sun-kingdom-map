/* js/exporter.js — Unified 7-Section WORLD_MAP_INDEX.txt Generator (v2.3) */
(function () {
  'use strict';
  const NH = (window.NerveHall = window.NerveHall || {});

  function plural(n, singular, pluralForm) {
    return n + ' ' + (n === 1 ? singular : (pluralForm || singular + 's'));
  }

  NH.buildWorldMapIndex = function () {
    NH.purgeEmptyBatches();
    const state = NH.state;
    const conn = NH.computeTowerConnectivity();
    const compressedRoadKeys = NH.getCompressedRoadBatchKeys();
    const L = [];

    L.push('**SOURCE 6: WORLD MAP INDEX (SOVEREIGN NERVE HALL — MASTER SPATIAL TRUTH)**');
    L.push('*(Auto-exported from Old Lands Tactical Map — Sovereign Nerve Hall (v2.3) • Map -> AI Spatial Master Override)*');
    L.push('');

    // SECTION 1: SPATIAL ENFORCEMENT RULES
    L.push('### **1. SPATIAL ENFORCEMENT RULES (STRICT AI COMPLIANCE)**');
    L.push('* **Coordinate Origin:** Eternal Citadel (`#C01 / #B01 / #B02`) = `(0, 0)` in km (`+X` = East, `-X` = West, `+Y` = North, `-Y` = South).');
    L.push('* **Old Lands Bounds (`3,000 × 3,000 km`):** West `X = -2755` • East Coast (Treacherous Ocean / Great Salt Water) `X ≈ +215 to +248` • Frozen Northern Edge `Y = +330` • South `Y = -2670`.');
    L.push('* **4 Equal Quadrants (`1,500 × 1,500 km` each, split at `X = -1255`, `Y = -1170`):** NE Quadrant (`X: -1255..+245, Y: -1170..+330`) • NW Quadrant (`X: -2755..-1255, Y: -1170..+330`) • SW Quadrant (`X: -2755..-1255, Y: -2670..-1170`) • SE Quadrant (`X: -1255..+245, Y: -2670..-1170`, open discoverable SE coast).');
    L.push('* **Ocean Boundary & Gateways:** East of `X > +245` is the Treacherous Ocean (Great Salt Water); transoceanic crossing remains locked per `ACTIVE_LEDGERS.txt` Table 3A Row 6. Known Ocean Gateways: High Snow-Pass `(+245, 0)` and Reborn Val-Kora Harbor `(+215, -100)`.');
    L.push('* **`[BUILT]` vs. `[PLANNED]` Lock:** `[BUILT]` entries are operational reality. `[PLANNED]` entries are unbuilt Nerve Hall blueprints ONLY—NEVER treat them as finished until explicitly decreed and built.');
    L.push('* **`#B13` Relay-Chain Law:** `[LINKED]` towers stream live to the Sovereign Nerve Hall; `[ISOLATED]` towers have **zero live Nerve Hall feed** (data records locally on Memory Cores until linked via a 250 km relay hop, connected buried power cables, or an orbiting 650 km Silent Recon Sky-Relay).');
    L.push('* **Route & Terrain Logic:** `Highway` = fast mechanized transit • `Switchback` = slow mountain vehicle choke • `Tunnel` = hidden subterranean passage, immune to surface scouts/weather • `Buried Power Cable` = primary `#B13` feed (severing triggers wind/diesel backup + instant Nerve Hall cut-line alarm) • `Forest [Passable / Cover]` = foot concealment, blocks off-road heavy vehicles, masks optical sight (needs Heat-Sight/Radar) • `Mountain [Difficult / Pass Only]` / `[Impassable Barrier]` = ground armies limited to passes/switchbacks/tunnels; shadows ground radar behind crests; RAF crosses within altitude ceilings.');
    L.push('');

    // SECTION 2: LOCATIONS, CITIES, BASES & RUINS
    L.push('### **2. LOCATIONS, CITIES, BASES & RUINS (' + state.locations.length + ' ' + (state.locations.length === 1 ? 'SITE' : 'SITES') + ')**');
    if (state.locations.length) {
      L.push('| 1. ID & Name | 2. Coords (X, Y) | 3. Quadrant | 4. Status & Category | 5. Distance / Bearing | 6. Tags & Connected Routes | 7. Notes |');
      L.push('| --- | --- | --- | --- | --- | --- | --- |');
      for (let i = 0; i < state.locations.length; i++) {
        const loc = state.locations[i];
        const d = Math.round(NH.distKm(0, 0, loc.x, loc.y));
        const db = d === 0 ? '0 km (Origin)' : (NH.fmtKm(d) + ' km ' + NH.bearing16(loc.x, loc.y));
        const tagParts = [];
        if (loc.tags && loc.tags.length) {
          loc.tags.forEach(function (t) { tagParts.push('[' + t + ']'); });
        }
        if (loc.secret) tagParts.push('[Secret]');
        const cr = NH.getCityConnectedRoutes(loc);
        if (cr.length) {
          const seenLabels = new Set();
          const labels = [];
          for (let j = 0; j < cr.length; j++) {
            const lbl = NH.formatConnectedRouteTag(cr[j], compressedRoadKeys);
            if (!seenLabels.has(lbl)) {
              seenLabels.add(lbl);
              labels.push(lbl);
            }
          }
          tagParts.push('Routes: ' + labels.join(', '));
        }
        const tagsCol = tagParts.length ? tagParts.join(' • ') : '—';
        const safeNotes = (loc.notes || '—').replace(/\|/g, '/').replace(/\n/g, ' ');
        L.push('| ' + loc.name + ' | (' + loc.x + ', ' + loc.y + ') | ' + NH.getQuadrant(loc.x, loc.y) + ' | [' + loc.status + '] • ' + loc.type + ' | ' + db + ' | ' + tagsCol + ' | ' + safeNotes + ' |');
      }
    } else {
      L.push('* None mapped.');
    }
    L.push('');

    // SECTION 3: #B13 HYBRID TOWER WEB & GROUND-EARS SEISMIC RINGS
    L.push("### **3. `#B13` HYBRID TOWER WEB (\"SUN KING'S NAILS\") & `GROUND-EARS` SEISMIC RINGS**");
    L.push('*Standard 5-Element Tower Specs: 250 km Relay Hop • 300 km Ground/Sea Radar • 450 km Air Radar • 2 km Local Perimeter Ground-Ears • Distant Eye / Heat-Sight / Automatic RAF IFF.*');
    L.push('');

    const groupedTowers = new Map();
    const standaloneTowers = [];
    for (let i = 0; i < state.towers.length; i++) {
      const tw = state.towers[i];
      const st = conn.statusById[tw.id];
      // Compress [BUILT]/[LINKED], [BUILT]/[ISOLATED], [PLANNED], and [OFFLINE] tower batches (>= 4 towers)
      if (tw.batchId) {
        const key = tw.batchId + '__' + tw.status + '__' + st + '__' + tw.powerFeed;
        if (!groupedTowers.has(key)) groupedTowers.set(key, []);
        groupedTowers.get(key).push(tw);
      } else {
        standaloneTowers.push(tw);
      }
    }

    const compressedTowerRows = [];
    groupedTowers.forEach(function (arr) {
      if (arr.length >= 4) {
        const b = state.gridBatches.find(function (x) { return x.id === arr[0].batchId; });
        const liveB = NH.computeLiveBoundsFromItems(null, arr);
        const bName = b ? b.name : 'Grid Array';
        const stepStr = b && b.towerStep ? (' @ ' + NH.fmtKm(b.towerStep) + ' km grid') : '';
        const st = conn.statusById[arr[0].id];
        const cLbl = st === 'ISOLATED' ? '[ISOLATED — Zero Live Feed]' : ('[' + st + ']');
        compressedTowerRows.push(
          '| **' + bName + ' Tower Array (' + arr.length + ' towers)** | X: ' + liveB.minX + '..' + liveB.maxX + ', Y: ' + liveB.minY + '..' + liveB.maxY + stepStr + ' | [' + arr[0].status + '] | ' + cLbl + ' | ' + arr[0].powerFeed + ' |'
        );
      } else {
        arr.forEach(function (t) { standaloneTowers.push(t); });
      }
    });

    if (compressedTowerRows.length || standaloneTowers.length) {
      L.push('| 1. Tower / Array | 2. Coordinates / Span | 3. Status | 4. Connectivity | 5. Power Feed |');
      L.push('| --- | --- | --- | --- | --- |');
      compressedTowerRows.forEach(function (row) { L.push(row); });
      for (let i = 0; i < standaloneTowers.length; i++) {
        const tw = standaloneTowers[i];
        const st = conn.statusById[tw.id];
        const cLbl = st === 'ISOLATED' ? '[ISOLATED — Zero Live Feed]' : ('[' + st + ']');
        L.push('| ' + tw.name + ' | (' + tw.x + ', ' + tw.y + ') | [' + tw.status + '] | ' + cLbl + ' | ' + tw.powerFeed + ' |');
      }
    } else {
      L.push('* No `#B13` towers currently deployed.');
    }
    L.push('');

    if (state.seismicRings.length) {
      L.push('**Ground-Ears Perimeter Seismic Rings:**');
      for (let i = 0; i < state.seismicRings.length; i++) {
        const sr = state.seismicRings[i];
        L.push('* **' + sr.name + '** [' + sr.status + '] • Center (' + sr.x + ', ' + sr.y + ') • Radius ' + NH.fmtKm(sr.radius) + ' km • ' + (sr.active ? 'Online' : 'Offline'));
      }
    } else {
      L.push('* **Ground-Ears Perimeter Seismic Rings:** None currently deployed.');
    }
    L.push('');

    // SECTION 4: ROADS, SWITCHBACKS, TUNNELS, PIPELINES & BURIED POWER CABLES
    L.push('### **4. ROADS, SWITCHBACKS, TUNNELS, PIPELINES & BURIED POWER CABLES**');
    const gridRoadGroups = new Map();
    const indivRoads = [];
    for (let i = 0; i < state.roads.length; i++) {
      const rd = state.roads[i];
      if (rd.batchId) {
        const key = rd.batchId + '__' + rd.type + '__' + rd.status;
        if (!gridRoadGroups.has(key)) gridRoadGroups.set(key, []);
        gridRoadGroups.get(key).push(rd);
      } else {
        indivRoads.push(rd);
      }
    }

    const compressedBlocks = [];
    gridRoadGroups.forEach(function (arr) {
      if (arr.length >= 4) {
        const b = state.gridBatches.find(function (x) { return x.id === arr[0].batchId; });
        const totalKm = arr.reduce(function (s, r) {
          return s + Math.round(NH.polylineLength(NH.getRoadSampledPoints(r)));
        }, 0);
        const connSet = new Set();
        arr.forEach(function (r) {
          NH.getRoadConnectedStops(r).forEach(function (loc) {
            connSet.add(loc.name.replace(/\s*\(#[^)]+\)/g, '') + ' (' + loc.x + ',' + loc.y + ')');
          });
        });
        const step = arr[0].type === 'PowerCable' ? (b && b.cableStep ? b.cableStep : '?') : (b && b.roadStep ? b.roadStep : '?');
        const liveB = NH.computeLiveBoundsFromItems(arr, null);
        const bSpan = liveB ? ('X: ' + liveB.minX + '..' + liveB.maxX + ', Y: ' + liveB.minY + '..' + liveB.maxY) : 'Custom Bounds';
        compressedBlocks.push(
          '* **[' + arr[0].status + '] ' + (b ? b.name : 'Grid') + ' (' + arr[0].type + ' Grid)** • Bounds: ' + bSpan +
          ' • Spacing: ' + (step === '?' ? '?' : NH.fmtKm(step)) + ' km • ' + arr.length + ' lines (' + NH.fmtKm(totalKm) + ' km total) • Connected Cities: ' +
          (connSet.size ? Array.from(connSet).join(', ') : 'None')
        );
      } else {
        arr.forEach(function (r) { indivRoads.push(r); });
      }
    });

    if (compressedBlocks.length) {
      L.push('**Grid Road & Power-Spine Networks (Compressed):**');
      compressedBlocks.forEach(function (line) { L.push(line); });
      L.push('');
    }

    if (indivRoads.length) {
      L.push('| 1. Route Name | 2. Type / Shape | 3. Status | 4. Length | 5. Endpoints & Ordered Stops | 6. Intersections |');
      L.push('| --- | --- | --- | --- | --- | --- |');
      for (let i = 0; i < indivRoads.length; i++) {
        const rd = indivRoads[i];
        const ana = NH.analyzeRoadGeometry(rd, true);
        const ep = NH.getRoadEndpointLabel(rd);
        const stopsStr = ana.stops.length
          ? (' • Stops: ' + ana.stops.map(function (s) { return s.name.replace(/\s*\(#[^)]+\)/g, '') + ' (' + s.x + ',' + s.y + ')'; }).join(' -> '))
          : '';
        const ints = ana.intersections.length
          ? ana.intersections.map(function (it) { return it.name + ' @ (' + it.coord[0] + ',' + it.coord[1] + ')'; }).join('; ')
          : 'None';
        L.push('| ' + rd.name + ' | ' + rd.type + ' (' + rd.shape + ') | [' + rd.status + '] | ' + NH.fmtKm(ana.lengthKm) + ' km | ' + ep + stopsStr + ' | ' + ints + ' |');
      }
    } else if (!compressedBlocks.length) {
      L.push('* No routes or cables currently mapped.');
    }
    L.push('');

    // SECTION 5: MAPPED TERRAIN FEATURES & PASSABILITY (ALWAYS EXPORT EVEN WHEN HIDDEN)
    L.push('### **5. MAPPED TERRAIN FEATURES & PASSABILITY**');
    if (state.terrain.length) {
      for (let i = 0; i < state.terrain.length; i++) {
        const tf = state.terrain[i];
        const geo = tf.shape === 'circle'
          ? ('Center (' + (tf.cx || 0) + ', ' + (tf.cy || 0) + '), Radius ' + NH.fmtKm(tf.radius || 0) + ' km')
          : ('Anchors: ' + (tf.points || []).map(function (p) { return '(' + p[0] + ',' + p[1] + ')'; }).join(' -> '));
        L.push('* **' + tf.name + '** [' + tf.type + '] • Passability: `' + tf.passability + '` • ' + geo + (tf.notes ? (' — ' + tf.notes) : ''));
      }
    } else {
      L.push('* None mapped.');
    }
    L.push('');

    // SECTION 6: ACTIVE RAF AIRBASES & COMBAT-RADIUS REFERENCE
    L.push('### **6. ACTIVE RAF AIRBASES & COMBAT-RADIUS REFERENCE**');
    const airbases = state.locations.filter(function (l) {
      return l.status === 'BUILT' && Array.isArray(l.tags) && l.tags.includes('Airbase');
    });
    if (airbases.length) {
      for (let i = 0; i < airbases.length; i++) {
        const ab = airbases[i];
        L.push('* **' + ab.name + ' (' + ab.x + ', ' + ab.y + '):** Combat Hoverer `525 km` • Supersonic Fighter Jet `1,100 km` internal / `1,800 km` drop-tanks • Heavy Transport `1,600 km` / `3,250 km` ext • Silent Recon `2,250 km` / `3,750 km` ext (+ `650 km` airborne ground-relay).');
      }
    } else {
      L.push('* No `[BUILT]` `[Airbase]` sites currently active.');
    }
    L.push('');

    // SECTION 7: COMPUTED FOG OF WAR ENVELOPE
    L.push('### **7. COMPUTED FOG OF WAR ENVELOPE**');
    const linkedTowers = state.towers.filter(function (t) { return t.active && t.status === 'BUILT' && conn.statusById[t.id] === 'LINKED'; });
    const isolatedTowers = state.towers.filter(function (t) { return t.active && t.status === 'BUILT' && conn.statusById[t.id] === 'ISOLATED'; });
    const linkTxt = linkedTowers.length + ' `[LINKED]` ' + (linkedTowers.length === 1 ? 'tower' : 'towers');
    const isoTxt = isolatedTowers.length + ' `[ISOLATED]` ' + (isolatedTowers.length === 1 ? 'tower' : 'towers');

    if (linkedTowers.length) {
      const minX = Math.min.apply(null, linkedTowers.map(function (t) { return t.x; }));
      const maxX = Math.max.apply(null, linkedTowers.map(function (t) { return t.x; }));
      const minY = Math.min.apply(null, linkedTowers.map(function (t) { return t.y; }));
      const maxY = Math.max.apply(null, linkedTowers.map(function (t) { return t.y; }));
      L.push('* **Active `#B13` Network:** ' + linkTxt + ' streaming live to Sovereign Nerve Hall (' + isoTxt + ' with zero live feed) + 60 km local sight around built Friendly/Vassal/Province cities.');
      L.push('* **Ground/Sea Radar Envelope (300 km):** Westmost `X = ' + (minX - 300) + '` • Eastmost `X = ' + (maxX + 300) + '` • Northmost `Y = ' + Math.min(NH.BOUNDS.north, maxY + 300) + '` • Southmost `Y = ' + (minY - 300) + '`.');
      L.push('* **Air Radar Envelope (450 km):** Westmost `X = ' + (minX - 450) + '` • Eastmost `X = ' + (maxX + 450) + '` • Northmost `Y = ' + Math.min(NH.BOUNDS.north, maxY + 450) + '` • Southmost `Y = ' + (minY - 450) + '`.');
    } else {
      L.push('* **Active `#B13` Network:** 0 `[LINKED]` towers online (' + isoTxt + ').');
    }
    L.push('* **Manual Reveal Brush Zones:** ' + plural(state.fogReveals.length, 'painted scout/recon corridor') + '.');
    L.push('* **Fog of War Honesty:** All territory outside the active `[LINKED]` radar circles and revealed scout corridors remains under **Fog of War** until pierced by spies, ground expeditions, or Silent Recon sorties.');

    return L.join('\n');
  };
})();
