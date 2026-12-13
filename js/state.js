/* js/state.js — Canon Defaults, Persistence, Auto-Migration & 30-Step Undo */
(function () {
  'use strict';
  const NH = (window.NerveHall = window.NerveHall || {});

  NH.VERSION = '2.4';
  NH.STORAGE_KEY = 'old_lands_nerve_hall_v2_4';
  NH.LEGACY_STORAGE_KEYS = ['old_lands_nerve_hall_v2_3', 'old_lands_nerve_hall_v2_2', 'old_lands_nerve_hall_v2_1'];

  NH.BOUNDS = { west: -2755, east: 245, north: 330, south: -2670, midX: -1255, midY: -1170 };

  NH.COASTLINE = [
    [245, 330], [248, 220], [252, 100], [245, 0], [230, -50], [215, -100],
    [220, -250], [232, -550], [218, -950], [228, -1450], [215, -2050], [225, -2670]
  ];

  NH.CITY_STYLES = {
    Capital:  { color: '#f0c26b', shape: 'star' },
    Province: { color: '#22c55e', shape: 'diamond' },
    Vassal:   { color: '#34d399', shape: 'hex' },
    Base:     { color: '#38bdf8', shape: 'triangle' },
    Resource: { color: '#fb923c', shape: 'diamond' },
    Hostile:  { color: '#ef4444', shape: 'square' },
    Ruins:    { color: '#94a3b8', shape: 'x' },
    Landmark: { color: '#a3e635', shape: 'dot' }
  };

  NH.ROAD_STYLES = {
    Highway:    { color: '#d4a24c', width: 2.8, dash: [] },
    Switchback: { color: '#38bdf8', width: 2.6, dash: [] },
    Pipeline:   { color: '#fb923c', width: 2.0, dash: [7, 5] },
    Tunnel:     { color: '#c084fc', width: 2.2, dash: [3, 3] },
    PowerCable: { color: '#22d3ee', width: 1.6, dash: [4, 4] },
    DirtTrack:  { color: '#a8a29e', width: 1.8, dash: [2, 4] }
  };

  NH.PUBLIC_ROUTE_TYPES = new Set(['Highway', 'Switchback', 'DirtTrack']);
  NH.SUBTERRANEAN_ROUTE_TYPES = new Set(['Tunnel', 'Pipeline', 'PowerCable']);

  NH.TERRAIN_COLORS = {
    River: '#38bdf8', Mountain: '#9ca3af', Forest: '#22c55e',
    Swamp: '#84cc16', Desert: '#eab308', Border: '#f43f5e'
  };

  NH.RAF_SPECS = [
    { key: 'rafHoverer',     name: 'Combat Hoverer',      km: 525,  maxKm: '1,050+', color: '#22c55e' },
    { key: 'rafFighterInt',  name: 'Fighter (Internal)',  km: 1100, maxKm: '2,200',  color: '#f59e0b' },
    { key: 'rafFighterDrop', name: 'Fighter (Drop-Tank)', km: 1800, maxKm: '3,600',  color: '#fb923c' },
    { key: 'rafTransStd',    name: 'Transport (Std)',     km: 1600, maxKm: '3,200',  color: '#60a5fa' },
    { key: 'rafTransAux',    name: 'Transport (Aux)',     km: 3250, maxKm: '6,500+', color: '#818cf8' },
    { key: 'rafReconStd',    name: 'Silent Recon (Std)',  km: 2250, maxKm: '4,500',  color: '#38bdf8' },
    { key: 'rafReconExt',    name: 'Silent Recon (Ext)',  km: 3750, maxKm: '7,500+', color: '#2dd4bf' },
    { key: 'rafStarBearer',  name: 'Star-Bearer Jet',     km: 3750, maxKm: '7,500',  color: '#e879f9' },
    { key: 'mslShort',       name: 'Missile (Short)',     km: 500,  maxKm: '500',    color: '#f43f5e' },
    { key: 'mslMed',         name: 'Missile (Medium)',    km: 1000, maxKm: '1,000',  color: '#fb7185' },
    { key: 'mslLong',        name: 'Missile (Ballistic)', km: 4000, maxKm: '4,000',  color: '#ef4444' }
  ];

  NH.getDefaultState = function () {
    return {
      locations: [
        { id: 'loc_1',  name: 'Eternal Citadel (#B01/#B02)',            x: 0,    y: 0,    type: 'Capital',  status: 'BUILT', tags: ['Airbase'],    secret: false, notes: 'Imperial Core, Sovereign Fort, Nerve Hall, Zone 2A Airbase (500 RAF), Black Box Underworld.' },
        { id: 'loc_2',  name: 'Ghost Door Portal (#B07)',               x: 0,    y: -2,   type: 'Base',     status: 'BUILT', tags: [],             secret: true,  notes: '2 km pressurized under-river tunnel to cliff island dock.' },
        { id: 'loc_3',  name: 'Ghost Door Barge Depots (#B07)',         x: 0,    y: -10,  type: 'Base',     status: 'BUILT', tags: [],             secret: true,  notes: 'Shifting stealth cargo barge depots 10 km downstream in dead-zone.' },
        { id: 'loc_4',  name: 'Far-Bank SF Camps / Camp Four (#B11)',   x: 15,   y: 0,    type: 'Base',     status: 'BUILT', tags: [],             secret: false, notes: 'Barefoot Special Forces jungle camps & RAF river-bank survival stretch.' },
        { id: 'loc_5',  name: 'Northern Fortress-Dam (#B08)',           x: 0,    y: 45,   type: 'Base',     status: 'BUILT', tags: [],             secret: false, notes: '"The River Leash" granite canyon bastion; 4 Artillery Grid turbines.' },
        { id: 'loc_6',  name: 'Sun Valley Capital (#C-G06)',            x: -100, y: 0,    type: 'Ruins',    status: 'BUILT', tags: [],             secret: false, notes: 'Vacated & sanitized 10k-cap old baked-brick Capital; 100 km W via highway.' },
        { id: 'loc_7',  name: 'Vokkar Ravine (#C-G01)',                 x: -100, y: 30,   type: 'Ruins',    status: 'BUILT', tags: [],             secret: false, notes: 'Razed & buried Vokkar Clan ravine 30 km N of Sun Valley.' },
        { id: 'loc_8',  name: 'Northern Cliffs / Fire-Furnace (#C-G04)',x: -100, y: 100,  type: 'Ruins',    status: 'BUILT', tags: [],             secret: false, notes: 'Aethelgard Horde valley & northern radar anchor.' },
        { id: 'loc_9',  name: 'Cinder Clan Ruins (#C-G03)',             x: -100, y: 300,  type: 'Ruins',    status: 'BUILT', tags: [],             secret: false, notes: "Burned Cinder Clan village (~20 days N of Sun Valley); Queen Gia's origin." },
        { id: 'loc_10', name: 'Red Snake Ruins (#C-G07)',               x: -135, y: -30,  type: 'Ruins',    status: 'BUILT', tags: [],             secret: false, notes: 'Erased Red Snake slaver palisade & holding camp.' },
        { id: 'loc_11', name: 'Eastern Oil Reserve (#B10)',             x: -65,  y: -35,  type: 'Resource', status: 'BUILT', tags: [],             secret: true,  notes: 'Unmanned camouflaged wellhead feeding 150 km buried crude pipeline.' },
        { id: 'loc_12', name: 'High Plains (Western Edge)',             x: -260, y: 0,    type: 'Landmark', status: 'BUILT', tags: [],             secret: false, notes: 'Wild cattle & elephant plains ~160 km (6 days) W of Sun Valley.' },
        { id: 'loc_13', name: "Elder Haron's Village (Twin Bends)",     x: 100,  y: 0,    type: 'Vassal',   status: 'BUILT', tags: [],             secret: false, notes: 'Edge of 100 km eastern buffer; Timber-Reach savanna village.' },
        { id: 'loc_14', name: 'Timber-Reach (#C03/#B12)',               x: 115,  y: 0,    type: 'Vassal',   status: 'BUILT', tags: [],             secret: false, notes: 'Strictly inland eastern crossroads capital under King Boren + 39 clans.' },
        { id: 'loc_15', name: 'Split-Horn Steppes (#C-G08)',            x: 195,  y: 90,   type: 'Ruins',    status: 'BUILT', tags: [],             secret: false, notes: 'Former Split-Horn Horde grazing grounds ~120 km NE of Timber-Reach.' },
        { id: 'loc_16', name: 'High White Peaks (#C06/#B15)',           x: 220,  y: 0,    type: 'Vassal',   status: 'BUILT', tags: [],             secret: false, notes: 'Peak-Wardens alpine basin, 5-element wet-dust mines & heated switchbacks.' },
        { id: 'loc_17', name: 'High Snow-Pass (Gateway #1)',            x: 245,  y: 0,    type: 'Landmark', status: 'BUILT', tags: [],             secret: false, notes: 'Cleared ~25 km alpine pass reaching Great Salt Water (Known Ocean Gateway #1).' },
        { id: 'loc_18', name: 'Reborn Val-Kora (#C07/#B16)',            x: 215,  y: -100, type: 'Province', status: 'BUILT', tags: ['Naval Port'], secret: false, notes: 'Tier-2 Sun Province stone harbor above salt-tide (Known Ocean Gateway #2); southern creeks frontier.' },
        { id: 'loc_19', name: 'Oren-Hold (#C08/#B17)',                  x: -600, y: -600, type: 'Vassal',   status: 'BUILT', tags: [],             secret: false, notes: '22-city Oren Realm vassal capital under King Darik (4,00,000 souls); mortared stone walls & Sunkael literacy.' },
        { id: 'loc_20', name: 'Secret Black Box Naval Site (#B18)',     x: 250,  y: 100,  type: 'Base',     status: 'BUILT', tags: ['Naval Port'], secret: true,  notes: 'Northern Sea-Cliffs 5 automated dry-docks & 5 Horizon-Seekers under Talen; linked via 55 km Split-Horn tunnel.' },
        { id: 'loc_21', name: 'Coastal Military Naval Base (#B19)',     x: 215,  y: -85,  type: 'Base',     status: 'BUILT', tags: ['Naval Port', 'Airbase'], secret: false, notes: '15 km N of Val-Kora; 300 warships, 9,405 Navy, 7,500 SF, 3 dry-docks, Heavy Transport airstrip & 250 km fuel spine.' }
      ],
      towers: [
        { id: 'tw_1', name: '#B13-01 Citadel Nerve Ring',     x: 0,    y: 0,    status: 'BUILT', active: true, customRange: 100, powerFeed: 'Buried Cable + Wind/Diesel Vault', notes: 'Primary Sovereign Nerve Hall core relay.' },
        { id: 'tw_2', name: '#B13-02 Northern Cliffs Mast',   x: -100, y: 100,  status: 'BUILT', active: true, customRange: 100, powerFeed: 'Buried Cable + Wind/Diesel Vault', notes: 'Northern approach radar & relay.' },
        { id: 'tw_3', name: '#B13-03 Sun Valley Relay',       x: -100, y: 0,    status: 'BUILT', active: true, customRange: 100, powerFeed: 'Buried Cable + Wind/Diesel Vault', notes: 'Western highway coverage.' },
        { id: 'tw_4', name: '#B13-04 Oil Reserve Watch',      x: -65,  y: -35,  status: 'BUILT', active: true, customRange: 100, powerFeed: 'Buried Cable + Wind/Diesel Vault', notes: 'Monitors #B10 wellhead & pipeline.' },
        { id: 'tw_5', name: '#B13-05 Timber-Reach Ring',      x: 115,  y: 0,    status: 'BUILT', active: true, customRange: 100, powerFeed: 'Buried Cable + Wind/Diesel Vault', notes: 'Eastern crossroads relay & ring.' },
        { id: 'tw_6', name: '#B13-06 High White Peaks Crest', x: 220,  y: 0,    status: 'BUILT', active: true, customRange: 100, powerFeed: 'Alpine Hydro/Wind Vault',          notes: 'Sweeps High Snow-Pass & Great Salt Water.' },
        { id: 'tw_7', name: '#B13-07 Val-Kora Harbor Mast',   x: 215,  y: -100, status: 'BUILT', active: true, customRange: 100, powerFeed: 'Coastal Grid',                     notes: 'Monitors harbor, sea approaches & southern creeks.' }
      ],
      seismicRings: [],
      roads: [
        { id: 'rd_1', name: 'Citadel–Sun Valley Highway',             type: 'Highway',    shape: 'straight', status: 'BUILT', points: [[0,0], [-100,0]] },
        { id: 'rd_2', name: 'Citadel–Timber-Reach Highway',           type: 'Highway',    shape: 'straight', status: 'BUILT', points: [[0,0], [100,0], [115,0]] },
        { id: 'rd_3', name: 'Timber-Reach–Peaks Switchbacks',         type: 'Switchback', shape: 'straight', status: 'BUILT', points: [[115,0], [220,0], [245,0]] },
        { id: 'rd_4', name: 'Timber-Reach–Val-Kora Highway',          type: 'Highway',    shape: 'curved',   status: 'BUILT', points: [[115,0], [165,-45], [215,-100]] },
        { id: 'rd_5', name: '150 km Underground Oil Pipeline (#B10)', type: 'Pipeline',   shape: 'curved',   status: 'BUILT', points: [[-65,-35], [-48,-18], [-22,-12], [0,0]] },
        { id: 'rd_6', name: 'Ghost Door Under-River Tunnel (#B07)',   type: 'Tunnel',     shape: 'straight', status: 'BUILT', points: [[0,0], [0,-2]] },
        { id: 'rd_7', name: '#B13 Western/Northern Power Spine',      type: 'PowerCable', shape: 'straight', status: 'BUILT', points: [[-100,100], [-100,0], [-65,-35], [0,0], [0,45]] },
        { id: 'rd_8', name: '#B13 Eastern Power Spine',               type: 'PowerCable', shape: 'straight', status: 'BUILT', points: [[0,0], [115,0], [220,0]] },
        { id: 'rd_9', name: '55 km Split-Horn Mountain Tunnel (#B18)',type: 'Tunnel',     shape: 'straight', status: 'BUILT', points: [[195,90], [250,100]] },
        { id: 'rd_10',name: '250 km Triple-Line Fuel Spine (#B19)',   type: 'Pipeline',   shape: 'curved',   status: 'BUILT', points: [[0,0], [100,-20], [180,-65], [215,-85], [215,-100]] }
      ],
      terrain: [
        { id: 'ter_1', name: 'Citadel Violent River',                 type: 'River',    shape: 'polyline', passability: 'Difficult / Pass Only', visible: true, points: [[0,120], [2,45], [0,0], [0,-10], [8,-90]], notes: 'Violent N-to-S river encircling Eternal Citadel.' },
        { id: 'ter_2', name: 'Citadel 100 km Deep Wilderness Buffer', type: 'Forest',   shape: 'circle',   cx: 0, cy: 0, radius: 100, passability: 'Passable / Cover', visible: true, notes: 'Dense canopy surrounding (0,0) out to 100 km; blocks off-road heavy armor outside Dead-Pitch corridors; masks optical sight without Heat-Sight/Radar.' },
        { id: 'ter_3', name: 'Northern Sea-Cliffs',                   type: 'Mountain', shape: 'polyline', passability: 'Impassable Barrier',    visible: true, points: [[175,330], [245,330], [245,65]],           notes: 'Sheer frozen sea-cliffs sealing far NE coast.' },
        { id: 'ter_4', name: 'High White Peaks Range',                type: 'Mountain', shape: 'polyline', passability: 'Difficult / Pass Only', visible: true, points: [[205,75], [220,0], [215,-55]],             notes: 'Alpine gorges; crossed via High Snow-Pass switchbacks.' }
      ],
      gridBatches: [],
      fogReveals: [],
      settings: {
        forceLabels: false, showCities: true, showTowers: true, showSeismic: true,
        showRoads: true, showPowerCables: true, showTerrain: true,
        showGrid: true, fogEnabled: false, dragPins: false,
        towerRangeMode: 'custom',
        rafAirbaseId: 'ALL',
        rafHoverer: false, rafFighterInt: false, rafFighterDrop: false,
        rafTransStd: false, rafTransAux: false, rafReconStd: false, rafReconExt: false, rafStarBearer: false, mslShort: false, mslMed: false, mslLong: false
      }
    };
  };

  NH.migrateLoadedState = function (p, fromLegacy) {
    const d = NH.getDefaultState();
    const secretIds = new Set(['loc_2', 'loc_3', 'loc_11', 'loc_20']);
    const locs = (Array.isArray(p.locations) ? p.locations : d.locations).map(function (l) {
      return {
        id: l.id,
        name: l.name,
        x: Number(l.x) || 0,
        y: Number(l.y) || 0,
        type: l.type || 'Landmark',
        status: l.status || 'BUILT',
        tags: Array.isArray(l.tags) ? l.tags.slice() : [],
        secret: typeof l.secret === 'boolean' ? l.secret : secretIds.has(l.id),
        notes: l.notes || ''
      };
    });

    const ters = (Array.isArray(p.terrain) ? p.terrain : d.terrain).map(function (t) {
      const migrated = Object.assign({}, t, {
        shape: t.shape === 'zone' ? 'circle' : (t.shape || 'polyline'),
        visible: typeof t.visible === 'boolean' ? t.visible : true
      });
      if (migrated.id === 'ter_1' && migrated.name === 'Citadel Violent River' && !migrated.passability) {
        migrated.passability = 'Difficult / Pass Only';
      }
      return migrated;
    });

    const sets = Object.assign({}, d.settings, p.settings || {});
    if (['250', '300', '450'].includes(String(sets.towerRangeMode))) sets.towerRangeMode = '100';
    delete sets.showDeps;
    delete sets.exportDeps;

    let towers = Array.isArray(p.towers) ? p.towers.map(function (t) { return Object.assign({}, t); }) : d.towers;
    let roads = Array.isArray(p.roads) ? p.roads.map(function (r) { return Object.assign({}, r); }) : d.roads;
    let seismicRings = Array.isArray(p.seismicRings) ? p.seismicRings.map(function (s) { return Object.assign({}, s); }) : d.seismicRings;

    // Non-destructive v2.3/v2.2/v2.1 -> v2.4 All-Stream migration:
    // Keeps all custom grids/roads/towers intact, updates legacy 250km tower ranges -> 100km,
    // retires legacy Ground-Ears rings (sr_1/sr_2), and merges #B17/#B18/#B19 + Tunnel/Fuel Spine if missing.
    if (fromLegacy || !p._v24Migrated) {
      towers.forEach(function (t) {
        if (Number(t.customRange) === 250 || !t.customRange) t.customRange = 100;
      });
      seismicRings = seismicRings.filter(function (sr) {
        return !(sr.id === 'sr_1' || sr.id === 'sr_2' || /Ground-Ears/i.test(sr.name || ''));
      });
      // Merge new canon sites (#B17, #B18, #B19) if not already present by id or coordinate
      const newCanonLocs = d.locations.filter(function (l) { return ['loc_19', 'loc_20', 'loc_21'].includes(l.id); });
      newCanonLocs.forEach(function (nl) {
        const exists = locs.some(function (el) {
          return el.id === nl.id || (Math.abs(el.x - nl.x) <= 5 && Math.abs(el.y - nl.y) <= 5);
        });
        if (!exists) locs.push(nl);
      });
      // Merge new canon routes (55 km Split-Horn Tunnel & 250 km Fuel Spine) if not already present
      const newCanonRoads = d.roads.filter(function (r) { return ['rd_9', 'rd_10'].includes(r.id); });
      newCanonRoads.forEach(function (nr) {
        const exists = roads.some(function (er) {
          return er.id === nr.id || er.name === nr.name;
        });
        if (!exists) roads.push(nr);
      });
    }

    const cleanState = {
      _v24Migrated: true,
      locations: locs,
      towers: towers,
      seismicRings: seismicRings,
      roads: roads,
      terrain: ters,
      gridBatches: Array.isArray(p.gridBatches) ? p.gridBatches : [],
      fogReveals: Array.isArray(p.fogReveals) ? p.fogReveals : [],
      settings: sets
    };
    return cleanState;
  };

  NH.loadState = function () {
    try {
      const raw = localStorage.getItem(NH.STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && Array.isArray(p.locations) && Array.isArray(p.towers)) {
          return NH.migrateLoadedState(p, false);
        }
      }
      for (let i = 0; i < NH.LEGACY_STORAGE_KEYS.length; i++) {
        const legacyRaw = localStorage.getItem(NH.LEGACY_STORAGE_KEYS[i]);
        if (legacyRaw) {
          const lp = JSON.parse(legacyRaw);
          if (lp && Array.isArray(lp.locations) && Array.isArray(lp.towers)) {
            const migrated = NH.migrateLoadedState(lp, true);
            try { localStorage.setItem(NH.STORAGE_KEY, JSON.stringify(migrated)); } catch (e) {}
            return migrated;
          }
        }
      }
    } catch (e) {}
    return NH.getDefaultState();
  };

  NH.state = NH.loadState();
  NH.undoStack = [];

  NH.runtime = {
    cam: { x: 20, y: 15, scale: 1.25 },
    selectedCoord: { x: 0, y: 0 },
    selectedCityId: 'loc_1',
    activeCityFilter: 'All',
    pulseUntil: 0,
    toolMode: 'pan', // 'pan' | 'ruler' | 'range_circle' | 'eraser' | 'fog_brush' | 'draw_road' | 'draw_ring' | 'draw_terrain' | 'draw_grid_box'
    rulerPts: [],
    roadDraftPts: [],
    terDraftPts: [],
    snapPreview: null,
    rangeCircle: { active: false, x: 0, y: 0, r: 100 },
    gridBoxDraft: null,
    ringDrawCenter: null,
    ringDrawCursor: null,
    hideBatchRoads: true,
    hideBatchTowers: true,
    eraser: {
      subMode: 'brush', // 'brush' | 'knife'
      radiusKm: 25,
      cursorWorld: null,
      cursorScreen: null,
      layers: {
        surfaceRoads: true,
        powerSpines: false,
        tunnelsPipes: false,
        terrain: false,
        towersSeismic: false,
        cities: false
      }
    },
    errorLog: []
  };

  NH.saveState = function () {
    try { localStorage.setItem(NH.STORAGE_KEY, JSON.stringify(NH.state)); } catch (e) {}
  };

  NH.pushUndo = function () {
    NH.undoStack.push(JSON.stringify(NH.state));
    if (NH.undoStack.length > 30) NH.undoStack.shift();
    const btn = document.getElementById('btnUndo');
    if (btn) btn.disabled = false;
  };

  NH.performUndo = function () {
    if (!NH.undoStack.length) return;
    NH.state = JSON.parse(NH.undoStack.pop());
    const btn = document.getElementById('btnUndo');
    if (btn) btn.disabled = NH.undoStack.length === 0;
    NH.saveState();
    if (NH.syncSettingsUI) NH.syncSettingsUI();
    if (NH.refreshAll) NH.refreshAll();
    if (NH.showToast) NH.showToast('Undid last action');
  };

  NH.purgeEmptyBatches = function () {
    if (!Array.isArray(NH.state.gridBatches) || !NH.state.gridBatches.length) return 0;
    const before = NH.state.gridBatches.length;
    const activeIds = new Set();
    for (let i = 0; i < NH.state.roads.length; i++) {
      if (NH.state.roads[i].batchId) activeIds.add(NH.state.roads[i].batchId);
    }
    for (let i = 0; i < NH.state.towers.length; i++) {
      if (NH.state.towers[i].batchId) activeIds.add(NH.state.towers[i].batchId);
    }
    NH.state.gridBatches = NH.state.gridBatches.filter(function (b) { return activeIds.has(b.id); });
    return before - NH.state.gridBatches.length;
  };

  NH.clearNonBaseInfra = function () {
    NH.pushUndo();
    NH.state.roads = [];
    NH.state.towers = [];
    NH.state.seismicRings = [];
    NH.state.gridBatches = [];
    NH.saveState();
    if (NH.refreshAll) NH.refreshAll();
    if (NH.showToast) NH.showToast('Cleared non-base infrastructure');
  };

  NH.resetToCanonDefaults = function () {
    NH.pushUndo();
    NH.state = NH.getDefaultState();
    NH.runtime.selectedCoord = { x: 0, y: 0 };
    NH.runtime.selectedCityId = 'loc_1';
    NH.saveState();
    if (NH.syncSettingsUI) NH.syncSettingsUI();
    if (NH.refreshAll) NH.refreshAll();
    if (NH.fitBox) NH.fitBox(-320, 380, -200, 340);
    if (NH.showToast) NH.showToast('Reset to canon defaults (v2.4)');
  };
})();
