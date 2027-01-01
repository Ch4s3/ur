import { makeRenderer } from './render.mjs?v=28';
import { poseCount as rendererPoses } from './desktop-render.mjs?v=23';
import { chainSummary, crossingLabel, segmentLabel, startLabel } from './road-tools.mjs';
import { demoCameras, parcelRay, pausedDemos, regionCamera, supportedDemos, trafficCamera } from './camera.mjs?v=6';
import { loadToolArt, makeToolbar, readCatalog, readString } from './toolbar.mjs?v=6';
import { makeDetails } from './details.mjs?v=1';
import { isZoneTool, zoneLabel } from './zone-tools.mjs';
import { makeGameMenu } from './game-menu.mjs?v=7';
import { failMapLoading, finishMapLoading, isMapLoading, showMapLoading } from './loading-screen.mjs';
import { autosaveSlot, captureSaveThumbnail, describeSavedCity, listSavedCities, localSaveTime,
  maxCityFileBytes, maxSaveBytes, readSavedCity, savePayload, withSavePreview, writeSavedCity } from './city-save.mjs';
import { bindCommands, bindSaves, bindSnapshot, dayProgress, instantiateUr, readCalendar, readOverview, withDeadline } from './core.mjs?v=9';
import { facilityAction, readFacilityControls, readInspector } from './inspector.mjs?v=2';
import { archVertices, archRecordWords, joinWords, spriteVertices, windSector } from './water.mjs';
import { weatherFloats } from './weather.mjs';
import { cameraAction, createHeldKeys, dragZoom, wheelFactor } from './camera-controls.mjs';
import { createDayGate } from './day-gate.mjs';
import { createChain } from './road-chain.mjs';
import { earthworkOf, earthworks, heightKey, heightLabel, planLabel, terrainLayer } from './terrain.mjs';
import { drawnTide, floodSummary, isFloodMap, isPumping, levelName, outlookLabel, waterCell, waterFamily, waterHelp, waterKey, waterLabel, waterLayer,
  waterMode, waterPlanLabel, waterSystem } from './flood-tools.mjs';
import { goalMark, goalTools, heading as lavaHeading, lavaKey, lavaLayer, lavaPhase, planNote, plantSite, readLava, trenchLots,
  trenchSites } from './lava-goals.mjs';
import { createCityNews, dayChange, demandChange, moneyLine, monthLine, newlyUrgent, peopleLine } from './city-news.mjs';
import { goalSites, goalsHeading, readAttention, readGoals, readNews } from './report.mjs';
import { createSound, volumeNames } from './sound.mjs';
import { hudPixels, scaleChoice, scaleNames, screenSize, setScale, startScale } from './ui-scale.mjs';
import { createCitizenPanel } from './citizen.mjs';
import { createTruckPopup } from './truck.mjs';
import { createUtilityInspector } from './utility-inspector.mjs';

// Reading localStorage throws where the browser blocks it.
function safeStorage() {
  try { return window.localStorage; } catch { return null; }
}

const canvas = document.querySelector('#world');
const status = document.querySelector('#status');
const city = document.querySelector('#city');
const overview = document.querySelector('#city-overview');
const cityResidents = document.querySelector('#city-residents');
const cityJobs = document.querySelector('#city-jobs');
const cityJobseekers = document.querySelector('#city-jobseekers');
const cityTreasury = document.querySelector('#city-treasury');
const cityNet = document.querySelector('#city-net');
const cityRevenue = document.querySelector('#city-revenue');
const housingDemand = document.querySelector('#city-housing-demand');
const shopDemand = document.querySelector('#city-shop-demand');
const jobDemand = document.querySelector('#city-job-demand');
const starterGuide = document.querySelector('#starter-guide');
const starterTitle = document.querySelector('#starter-title');
const starterInstruction = document.querySelector('#starter-instruction');
const starterDetail = document.querySelector('#starter-detail');
const starterProgress = document.querySelector('#starter-progress');
const starterTools = document.querySelector('#starter-tools');
const starterPaused = document.querySelector('#starter-paused');
const goalsPanel = document.querySelector('#scenario-goals');
const cameraHint = document.querySelector('#camera-controls');
const starterDismiss = document.querySelector('#starter-dismiss');
const parcel = document.querySelector('#parcel');
const speedButtons = [...document.querySelectorAll('#game-speed [data-speed]')];
const emergencyStatus = document.querySelector('#emergency-status');
const undoButton = document.querySelector('#undo');
const desktopActions = undoButton.parentElement;
const toolDock = document.querySelector('.tool-dock');
const narrow = matchMedia('(max-width: 719px), (max-width: 1000px) and (pointer: coarse)');
const saveButton = document.querySelector('#save-city');
const loadButton = document.querySelector('#menu-load-file');
const exportButton = document.querySelector('#export-city');
const cityFile = document.querySelector('#city-file');
const inspectButton = document.querySelector('#inspect');
const inspector = document.querySelector('#inspector');
const toolbarPanel = document.querySelector('#toolbar');
const inspectorTitle = document.querySelector('#inspector-title');
const inspectorSubtitle = document.querySelector('#inspector-subtitle');
const inspectorRows = document.querySelector('#inspector-rows');
const inspectorActions = document.querySelector('#inspector-actions');
const facilityOperation = document.querySelector('#facility-operation');
const staffingControls = document.querySelector('#staffing-controls');
const staffingDecrease = document.querySelector('#staffing-decrease');
const staffingIncrease = document.querySelector('#staffing-increase');
const webMenu = document.querySelector('#menu-web');
const webActions = document.querySelector('#menu-web-actions');
const gameMenuButton = document.querySelector('#menu-open');
const detailsButton = document.querySelector('#details-open');
const detailsHost = document.querySelector('#details');
const demand = document.querySelector('#city-demand');
const layerLegend = document.querySelector('#layer-legend');
const planControls = document.querySelector('#plan-controls');
const planTool = document.querySelector('#plan-tool');
const planHelp = document.querySelector('#plan-help');
const planImpacts = document.querySelector('#plan-impacts');
const planClearance = document.querySelector('#plan-clearance');
const planProfile = document.querySelector('#plan-profile');
const planOptions = document.querySelector('#plan-options');
const planMessage = document.querySelector('#plan-message');
const redoButton = document.querySelector('#redo');
const newsButton = document.querySelector('#news-open');
startScale();
const cursorLabel = document.querySelector('#cursor-label');
const planBuild = document.querySelector('#plan-build');
const planRemove = document.querySelector('#plan-remove');
const planConfirm = document.querySelector('#plan-confirm');
const planCancel = document.querySelector('#plan-cancel');
const planSnap = document.querySelector('#plan-snap');
const planAdjustments = document.querySelector('#plan-adjustments');
const streetModes = ['Quick bend', 'Waypoints', 'Block', 'Grid', 'Replace corridor', 'Straight', 'Diagonal', 'Curve', 'Freeform'];
const crossings = [[124, 'Bridge'], [125, 'Suspension'], [126, 'Drawbridge'],
  [50, 'Overpass'], [51, 'Underpass'], [52, 'Tunnel']];
const maxPins = 24;
const tunnelLayer = 35;
const foundedNotice = 'Harbour founded.';
const defaultCamera = narrow.matches ? { ...regionCamera, zoom: 270 } : regionCamera;
let initialCamera = defaultCamera;
const camera = { ...initialCamera };

try {
  const url = new URL(location.href);
  const params = url.searchParams;
  const fresh = params.has('new');
  const comparison = params.has('compare');
  if (comparison) {
    document.body.classList.add('comparison');
    canvas.dataset.fixed = 'true';
  }
  const response = fetch(new URL('../assets/core.wasm', import.meta.url), { cache: 'no-cache' });
  const core = await withDeadline(response.then(instantiateUr), 30000, 'Downloading Ur took too long.');
  if (typeof core.ur_suggest_city_name !== 'function') {
    throw new Error('The Ur game and browser files use different versions. Rebuild the browser preview.');
  }
  const commands = bindCommands(core);
  const saves = bindSaves(core);
  const { width, depth, read: snapshot, landings: readLandings } = bindSnapshot(core);
  const rasterSun = params.get('sun') === 'raster';
  // ?demo=N starts the desktop's demo city N (supportedDemos).
  const demoNumber = Number(params.get('demo'));
  const scenario = supportedDemos.includes(demoNumber) ? demoNumber : 0;
  const demo = comparison || params.has('traffic') ? 'traffic' :
    params.has('showcase') ? 'starter' : scenario ? 'scenario' : null;
  for (const button of [loadButton, exportButton]) button.hidden = Boolean(demo);
  const preset = { traffic: 2, starter: 1 }[demo] ?? 0;
  // ?weather=0..4 shows one weather everywhere (clear, cloudy, rain, storm...), as UR_WEATHER does on the desktop.
  if (params.has('weather')) core.ur_force_weather?.(Number(params.get('weather')));
  if (demo === 'scenario') {
    if (!core.ur_start_demo(scenario)) throw new Error('Ur could not start the demo city.');
  } else if (!commands.start(preset)) throw new Error('Ur could not start.');
  if ((demo === 'traffic' && !comparison) || (demo === 'scenario' && !pausedDemos.includes(scenario))) core.ur_set_game_speed(1);
  let calendar = readCalendar(core);
  let foundingLots = readLandings();
  const landing = lot => foundingLots[lot] !== 0;
  const materialCount = core.ur_scene_material_count();
  const [render, art] = await Promise.all([
    makeRenderer(canvas, width, depth, rasterSun, materialCount),
    comparison ? Promise.resolve(() => null) : withDeadline(loadToolArt(), 10000, 'Downloading the toolbar took too long.'),
  ]);
  document.documentElement.dataset.renderer = render.backend;
  let selected = null;
  let founded = false;
  let starterTipsHidden = false;
  let failed = false;
  let saving = false;
  let loading = false;
  let settling = false;
  // City commands wait here while a day settles; the camera never does.
  const dayGate = createDayGate();
  const heldKeys = createHeldKeys();
  const bounds = { x: width * 8, z: depth * 8 };
  let cityName = '';
  let mode = 0, spacing = 4, rise = 0, spot = 0, flip = false, follow = false, waypoints = false;
  let pins = [], pointer = null, pendingCut = null;
  // Roads and canals build by chaining clicks (road-chain.mjs); Upgrade, Block and Grid keep the planner.
  let chain = createChain(), chainMode = 'straight', chainReport = null, tappedLot = -1, cursorX = 0, cursorY = 0;
  // The terrain tools (terrain.mjs): which one, its settings in metres, and the heights it draws over.
  let earthwork = null, earthAmount = 2, earthHeight = 4, showHeights = true, earthColors = null;
  // The flood or canal tool in use, its water map (ur_read_water) and the map's colours.
  let waterTool = 0, waterCells = null, stopPumps = false, showWater = true, waterColors = null, startReport = null, refusedLot = -1, waterRows = [];
  let waterDay = -1, drawnSea = 0;
  let previewTimer = 0, previewRequest = null;
  let preview = null, layerColors = null, hovered = -1;
  // The eruption scenario, the same with the previewed plan built, and the map it is drawn on.
  let lava = null, lavaPlan = null, lavaSecond = -1, lavaMap = null;
  // The flood or pollution scenario's goals (report.mjs). A city has these, the eruption's, or neither.
  let town = null;
  const sound = createSound(safeStorage());
  let eruption, eruptionRevision = -1;
  let inspectedLot = -1, inspectedHour = -1, timedInspection = false;
  let bypassSnap = false, snap = true;
  let pickingDetails = false;
  const toolbar = makeToolbar(toolbarPanel, art, chooseTool, narrow, row => {
    if (row.tool !== 103 || row.lock !== 'Choose a patron in Details / Religion') return false;
    showDetails(14);
    return true;
  });
  const activeLayer = () => selected?.kind === 6 ? selected.tool : 0;
  const details = makeDetails(detailsHost, core, {
    draw: (w, h, mx, my) => core.ur_details_render(w, h, mx, my, activeLayer()),
    click: clickDetails,
    selectTab: tab => {
      if (!core.ur_details_select(tab)) return;
      if ([1, 6, 7].includes(tab) && buildingTool()) toolbar.clear();
      draw(hovered);
    },
    close: () => {
      closeDetails();
      detailsButton.focus({ preventScroll: true });
      draw(hovered);
    },
    pick: beginDetailsPick,
    canPick: tab => founded && (tab !== 8 || activeLayer() === 28),
  });
  render.desktop.textures(new Uint8Array(core.memory.buffer, core.ur_scene_textures(), materialCount * 1024),
    new Float32Array(core.memory.buffer, core.ur_scene_emission_ptr(), materialCount * 4));
  // Desktop advances one street hour per real second at 1× speed.
  const day = calendar.daySeconds;
  const clockRate = day / 24;
  let clock = comparison && params.get('compare') === 'night' ? 20 * clockRate :
    demo === 'starter' ? 9 * clockRate : core.ur_initial_clock() / 1000;
  // ?hour=N starts the street clock at hour N (0-24).
  if (params.has('hour') && Number.isFinite(Number(params.get('hour')))) clock = (Number(params.get('hour')) % 24 + 24) % 24 * clockRate;
  let motionTime = 0;
  let meshPhase = -1, meshTick = 0, meshCutSide = 0, requestedCutSide = 0;
  let meshBatches, lampBatches, waterBatches, archBatches;
  // The sea is meshed a block of parcels at a time, again only where the coast changes.
  const oceanCells = core.ur_ocean_cells(), oceanBlock = core.ur_ocean_block();
  const oceanBlocks = Math.ceil(oceanCells / oceanBlock);
  const oceanFloor = new Array(oceanBlocks).fill(new Uint32Array());
  const oceanSurface = oceanFloor.slice();
  const oceanDirty = new Set();
  let oceanPending = false, oceanDrawn = false, exposureSector = -1, waterSeconds = 0, swellVersion = 0;
  function syncOcean() {
    const count = core.ur_ocean_sync();
    if (!count) return;
    for (const cell of new Uint32Array(core.memory.buffer, core.ur_ocean_changed_ptr(), count)) {
      oceanDirty.add(Math.floor(cell / oceanBlock));
    }
    oceanPending = true;
    exposureSector = -1;
  }
  function meshOcean(block) {
    const floor = [], surface = [];
    const end = Math.min((block + 1) * oceanBlock, oceanCells);
    // A block of dense reef takes more than one pass.
    for (let cell = block * oceanBlock; cell < end; cell = core.ur_ocean_next()) {
      const count = core.ur_scene_ocean(cell);
      const memory = core.memory.buffer;
      floor.push(new Uint32Array(memory, core.ur_scene_ptr(), count * 8).slice());
      surface.push(new Uint32Array(memory, core.ur_scene_water_ptr(), core.ur_scene_water_count() * 8).slice());
    }
    oceanFloor[block] = joinWords(floor);
    oceanSurface[block] = joinWords(surface);
    oceanDirty.delete(block);
  }
  let tunnelCutaway = false;
  const cutSide = () => tunnelCutaway ? 1 + Number(Math.sin(camera.yaw) >= 0) + 2 * Number(Math.cos(camera.yaw) >= 0) : 0;
  const hour = time => Math.floor((time % day) * 24 / day);
  const signalTick = () => Math.floor(motionTime * 2);
  const night = h => h >= 18 || h < 6;
  const poseCount = core.ur_scene_pose_count();
  if (poseCount !== rendererPoses) throw new Error(`The core poses ${poseCount} bodies; the renderer holds ${rendererPoses}.`);
  const dynamicFirst = core.ur_scene_dynamic_first();
  function uploadPoses(first, end) {
    const offset = core.ur_scene_poses() + first * 8 * 4;
    render.desktop.poses(new Float32Array(core.memory.buffer, offset, (end - first) * 8), first);
  }
  const volumeWords = core.ur_scene_volume_words();
  const deckWords = core.ur_scene_deck_words();
  render.desktop.configureSun(volumeWords, deckWords);
  let sceneDrawn = false;
  function markSceneReady() {
    sceneDrawn = true;
    document.documentElement.dataset.sceneReady = 'true';
  }
  let sceneVersion = 0, sceneUpdating = false, sceneReady = Promise.resolve(true);
  function rebuildScene(relight = false, windowLamps = false, keepReady = false) {
    const version = ++sceneVersion;
    // The land may have changed under the height map.
    if (!relight && earthwork) refreshTerrain();
    const phase = clock, tick = signalTick();
    const side = requestedCutSide = cutSide();
    const batchSize = core.ur_scene_batch_size();
    const batchCount = Math.ceil(width * depth / batchSize);
    const pending = relight ? meshBatches.slice() : new Array(batchCount);
    const lights = relight ? lampBatches.slice() : new Array(batchCount);
    const waters = relight ? waterBatches.slice() : new Array(batchCount);
    const arches = relight ? archBatches.slice() : new Array(batchCount);
    let coastChecked = relight;
    const volumes = [];
    const decks = [];
    const cutMask = !relight && side ? new Uint8Array(width * depth) : null;
    let jobs = Array.from({ length: batchCount }, (_, batch) => batch);
    if (relight) {
      const changes = core.ur_scene_changes(meshPhase, phase, meshTick, tick, Number(windowLamps));
      const affected = new Uint8Array(core.memory.buffer, changes, batchCount);
      jobs = jobs.filter(batch => affected[batch]);
      if (!jobs.length) {
        meshPhase = phase;
        meshTick = tick;
        return;
      }
    }
    let next = 0;
    let finishScene;
    sceneReady = new Promise(resolve => { finishScene = resolve; });
    const { stats } = snapshot();
    const landingLots = stats[0] < 0 ? foundingLots : trenchSites(lavaPlan ?? lava);
    function loadFrame() {
      if (version !== sceneVersion) {
        finishScene(false);
        return;
      }
      if (settling) {
        requestAnimationFrame(loadFrame);
        return;
      }
      try {
        const start = performance.now();
        while (next < jobs.length && performance.now() - start < 6) {
          const batch = jobs[next++];
          const first = batch * batchSize;
          const count = core.ur_scene_batch(first, phase, tick, side);
          const memory = core.memory.buffer;
          pending[batch] = new Uint32Array(memory, core.ur_scene_ptr(), count * 8).slice();
          if (cutMask) cutMask.set(new Uint8Array(memory, core.ur_scene_cut_mask(), batchSize), first);
          waters[batch] = new Uint32Array(memory, core.ur_scene_water_ptr(), core.ur_scene_water_count() * 8).slice();
          arches[batch] = archVertices(new Float32Array(memory, core.ur_scene_arch_ptr(),
            core.ur_scene_arch_count() * archRecordWords));
          const lamps = core.ur_scene_static_count();
          if (render.desktop.usesSunVolumes) {
            volumes.push([first, new Uint32Array(memory, core.ur_scene_volume_ptr(), batchSize * 4 * volumeWords).slice()]);
            if (!relight) {
              const shapes = new Uint32Array(memory, core.ur_scene_decks_ptr(), batchSize * deckWords);
              for (let offset = 0; offset < shapes.length; offset += deckWords) {
                if (shapes[offset]) decks.push(shapes.slice(offset, offset + deckWords));
              }
            }
          }
          lights[batch] = new Float32Array(memory, core.ur_scene_static_ptr(), lamps * 4).slice();
        }
        if (next >= jobs.length && !coastChecked) {
          syncOcean();
          coastChecked = true;
        }
        while (next >= jobs.length && oceanDirty.size && performance.now() - start < 6) {
          meshOcean(oceanDirty.values().next().value);
        }
        if (next < jobs.length || !coastChecked || oceanDirty.size) requestAnimationFrame(loadFrame);
        else {
          uploadPoses(0, dynamicFirst);
          if (render.desktop.usesSunVolumes) render.desktop.sunVolumes(volumes, relight ? null : decks);
          render.desktop.staticLights(lights);
          render.desktop.replace(pending, landingLots);
          render.desktop.water(waters);
          render.desktop.arches(arches);
          if (oceanPending) {
            render.desktop.ocean(oceanFloor.slice(), oceanSurface.slice());
            oceanPending = false;
            oceanDrawn = true;
          }
          if (!relight) render.desktop.cutaway(cutMask);
          meshBatches = pending;
          lampBatches = lights;
          waterBatches = waters;
          archBatches = arches;
          meshPhase = phase;
          meshTick = tick;
          meshCutSide = side;
          sceneUpdating = false;
          if (isMapLoading()) updateFrameScene(0);
          draw(hovered);
          applyPresets();
          finishScene(true);
          if (comparison && render.desktop.usesSunVolumes) {
            let remaining = 63;
            function settleSun() {
              draw();
              if (--remaining > 0) requestAnimationFrame(settleSun);
              else markSceneReady();
            }
            requestAnimationFrame(settleSun);
          } else markSceneReady();
        }
      } catch (error) {
        sceneUpdating = false;
        finishScene(false);
        status.textContent = error.message;
        console.error(error);
      }
    }
    sceneUpdating = true;
    if (!relight && !keepReady) delete document.documentElement.dataset.sceneReady;
    requestAnimationFrame(loadFrame);
  }
  function loadMap() {
    showMapLoading('Assembling the island…');
    rebuildScene();
    const building = sceneReady;
    return building.then(ready => {
      if (building === sceneReady) {
        if (ready) finishMapLoading();
        else failMapLoading(status.textContent || 'Ur could not build the island.', () => {
          try { void loadMap(); } catch (error) { stopSimulation(error); }
        });
      }
      return ready;
    });
  }
  if (demo) {
    const [cx, cz, zoom] = demoCameras[scenario] ?? [76, 156, 42];
    initialCamera = demo === 'traffic' ? trafficCamera : demo === 'scenario' ? { ...regionCamera, cx, cz, zoom }
      : { ...regionCamera, cx: 76, cz: 156, zoom: 42 };
    Object.assign(camera, initialCamera);
  }
  // ?x=&z=&zoom= frame the camera, as a preset's own framing would.
  const number = name => params.has(name) && params.get(name) !== '' && Number.isFinite(Number(params.get(name))) ? Number(params.get(name)) : null;
  for (const [key, name] of [['cx', 'x'], ['cz', 'z'], ['zoom', 'zoom']]) {
    const value = number(name);
    if (value !== null) camera[key] = key === 'zoom' ? Math.max(18, Math.min(380, value)) : value;
  }

  let lastCaption = '';
  function updateCaption(month) {
    const streetHour = String(hour(clock)).padStart(2, '0');
    const caption = `M${month} · Day ${calendar.day + 1} · ${calendar.weekday}  ${streetHour}:00`;
    if (caption === lastCaption) return;
    city.textContent = lastCaption = caption;
    city.setAttribute('aria-description', caption);
    details.refresh();
  }

  const activeSpeed = () => core.ur_game_paused() ? 0 : core.ur_game_speed();

  function updateSpeedControls() {
    const selected = activeSpeed();
    for (const button of speedButtons) {
      button.disabled = failed || saving || loading;
      button.setAttribute('aria-pressed', String(Number(button.dataset.speed) === selected));
    }
    updateStarterPause();
  }

  // The desktop's bracket and semicolon keys: income tax and the energy price, a step each.
  const policyKeys = { '[': [-1, 0], ']': [1, 0], ';': [0, -1], "'": [0, 1] };
  function changePolicy(taxDelta, energyDelta) {
    if (failed || settling || saving || loading) return;
    try {
      if (!commands.policy(taxDelta, energyDelta)) return;
      const notice = readString(core, core.ur_details_message());
      refreshToolbar();
      rebuildScene(false, false, true);
      if (notice) status.textContent = notice;
      draw(hovered);
    } catch (error) {
      stopSimulation(error);
    }
  }

  let screenshotPending = false;
  // Called right after a frame is drawn: a WebGPU or WebGL canvas can only be read in the task that drew it.
  function saveScreenshot() {
    screenshotPending = false;
    const stamp = new Date().toISOString();
    canvas.toBlob(blob => {
      if (!blob) {
        status.textContent = 'The screenshot could not be saved.';
        return;
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `ur-${stamp.slice(0, 10)}-${stamp.slice(11, 16).replace(':', '')}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }, 'image/png');
  }

  function setSpeed(value) {
    if (failed || settling || saving || loading || !core.ur_set_game_speed(value)) return;
    lastFrame = undefined;
    updateSpeedControls();
    details.refresh();
  }

  function updateActions(harbour) {
    // A settling day holds these actions (dayGate) and does not disable them.
    const locked = failed;
    updateSpeedControls();
    updateEmergencyActions();
    if (!comparison) {
      undoButton.disabled = locked || saving || loading || core.ur_undo_count() === 0;
      redoButton.disabled = locked || saving || loading || core.ur_redo_count() === 0;
      loadButton.disabled = Boolean(demo) || locked || saving || loading;
      webMenu.disabled = loadButton.disabled;
      saveButton.disabled = locked || Boolean(demo) || saving || loading;
      exportButton.disabled = saveButton.disabled;
      gameMenuButton.disabled = locked || saving || loading;
      detailsButton.disabled = city.disabled = gameMenuButton.disabled;
      inspectButton.disabled = locked || harbour < 0;
      inspectButton.setAttribute('aria-pressed', String(!inspectButton.disabled && !buildingTool()));
    }
  }

  function updateEmergencyActions() {
    const active = core.ur_active_emergencies();
    const events = [];
    if (active & 1) events.push('Evacuation in progress');
    // The goals panel has its own countdown.
    if (active & 2 && !lava) events.push(active & 4 ? 'Eruption in progress' : 'Volcano quiet');
    const description = events.join(' · ');
    if (emergencyStatus.textContent !== description) emergencyStatus.textContent = description;
    emergencyStatus.hidden = comparison || !events.length;
  }

  const detailsSelection = () => details.isOpen() ? core.ur_details_parcel() : inspectedLot;

  // The utility layer's outlines and badges (Ur.Scene.utility_details), redrawn
  // when the pin, the layer or the zoomed-out cluster view changes.
  const farUtilities = () => camera.zoom >= 150;
  let marksFar = false;
  function updateUtilityMarks() {
    marksFar = farUtilities();
    const layerId = utilityLayer();
    if (!layerId || !core.ur_utility_details) return render.desktop.details?.(new Uint32Array(0));
    const count = core.ur_utility_details(layerId, utilityInspector.lot, marksFar ? 1 : 0);
    render.desktop.details?.(new Uint32Array(core.memory.buffer, core.ur_detail_ptr(), count * 8).slice());
  }

  function draw(hover = -1) {
    if (!settling && farUtilities() !== marksFar && utilityLayer()) updateUtilityMarks();
    const { stats, parcels } = snapshot();
    const [harbour, month] = stats;
    updateCaption(month);
    updateActions(harbour);
    updateEruptionMap();
    if (inspectedLot >= 0) placeInspection(parcels);
    render(parcels, harbour, hover, landing, camera, { preview: planMarks(), layerColors: mapColors(), eruption, inspectedLot: detailsSelection() });
  }

  // The course of the lava shows with no tool, with the terrain tools, and under other plans, but not over a map layer.
  function mapColors() {
    const base = earthColors ?? waterColors ?? layerColors;
    const shown = lavaPlan ?? lava;
    if (!shown || (base && base !== earthColors)) return base;
    if (lavaMap?.base !== base || lavaMap.shown !== shown) lavaMap = { base, shown, colors: lavaLayer(shown, base) };
    return lavaMap.colors;
  }
  function refreshLava() {
    const open = goalsOpen();
    lava = comparison ? null : readLava(core);
    town = comparison || lava ? null : readGoals(core);
    lavaPlan = null;
    lavaSecond = lava?.seconds ?? -1;
    if (founded) render.desktop.sites?.(lava ? trenchSites(lava) : goalSites(town, width * depth));
    showGoals();
    // The scenario ended while it was being played.
    if (open && goalsOpen() === false) sound.play(goalsView().goals.some(goal => goal.met === 2) ? 'warn' : 'done');
  }
  // True while a scenario is being played, false after its end, and null in any other city.
  const goalsOpen = () => lava ? lava.phase !== lavaPhase.over : town ? !town.over : null;
  // What the goals panel shows, for whichever scenario this is.
  function goalsView() {
    if (lava) {
      const over = lava.phase === lavaPhase.over;
      return { heading: lavaHeading(lava), phase: lava.phase, over,
        goals: lava.goals.map((goal, index) => ({ ...goal, lot: plantSite(lava), tools: goalTools[over ? 0 : index] })) };
    }
    return town && { heading: goalsHeading(town), phase: town.over ? lavaPhase.over : lavaPhase.erupting, over: town.over, goals: town.goals };
  }
  // What the previewed plan would do to the lava.
  function planLava(report) {
    if (!lava) return;
    lavaPlan = report?.valid && report.changed ? readLava(core, true) : null;
    render.desktop.sites?.(trenchSites(lavaPlan ?? lava));
  }
  function showGoals() {
    const view = goalsView();
    goalsPanel.hidden = !view;
    if (!view) return;
    const text = (element, value) => { if (element.textContent !== value) element.textContent = value; };
    text(goalsPanel.querySelector('summary'), view.heading);
    goalsPanel.dataset.phase = view.phase;
    const list = goalsPanel.querySelector('ol');
    const tools = JSON.stringify([view.over, view.goals.map(goal => goal.tools)]);
    if (list.dataset.tools !== tools) {
      list.dataset.tools = tools;
      list.replaceChildren(...view.goals.map((goal, index) => makeGoal(goal.tools, index)));
    }
    const current = view.goals.findIndex(goal => goal.met === 0);
    const trench = lava && trenchLots(lava).length > 0;
    view.goals.forEach((goal, index) => {
      const item = list.children[index];
      item.dataset.met = goal.met;
      item.dataset.current = String(index === current);
      text(item.querySelector('.goal-mark'), goalMark[goal.met]);
      text(item.querySelector('strong'), goal.title);
      text(item.querySelector('.goal-status'), goal.status);
      text(item.querySelector('.goal-remedy'), goal.remedy);
      for (const button of item.querySelectorAll('button')) {
        button.hidden = button.dataset.goalTool === 'trench' ? !trench : goal.met !== 0 && !view.over;
      }
    });
    const key = goalsPanel.querySelector('.lava-key');
    key.hidden = !lava;
    if (!key.childElementCount) key.append(...lavaKey.map(({ colors: [color], label }) => {
      const item = document.createElement('span'), swatch = document.createElement('i');
      swatch.style.background = `rgb(${color})`;
      item.append(swatch, label);
      return item;
    }));
    const paused = goalsPanel.querySelector('.goal-paused');
    paused.hidden = activeSpeed() > 0;
    text(paused, `Paused. You can build now. ${narrow.matches ? 'Tap 1x' : 'Press Space'} to start time.`);
  }
  function makeGoal(tools, index) {
    const item = document.createElement('li');
    item.innerHTML = '<span class="goal-mark" aria-hidden="true"></span><div><strong></strong><p class="goal-status"></p><p class="goal-remedy"></p><div class="goal-tools"></div></div>';
    const names = new Map(readCatalog(core).filter(row => row.kind < 6).map(row => [row.tool, row.name]));
    for (const tool of tools) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.goalTool = tool;
      button.textContent = tool === 'trench' ? 'Dig the trench' : names.get(tool) ?? '';
      if (!button.textContent) continue;
      button.addEventListener('click', () => {
        if (tool === 'trench') return digTrench();
        pickToolAt(tool, goalsView()?.goals[index]?.lot ?? -1);
      });
      item.querySelector('.goal-tools').append(button);
    }
    return item;
  }
  // Look at a parcel with a tool ready and the drawer out of the way.
  function pickToolAt(tool, lot) {
    if (lot >= 0) focusDetailsLot(lot);
    toolbar.close();
    toolbar.pickTool(tool);
  }
  // Show the ridge with the terrain tool ready: Set height at 1 m.
  function digTrench() {
    const lots = trenchLots(lava);
    if (!lots.length) return;
    focusDetailsLot(lots[Math.floor(lots.length / 2)]);
    // The drawer would cover the ridge.
    toolbar.close();
    toolbar.pickTool(earthworks.height.tool);
    if (selected?.tool !== earthworks.height.tool) return;
    earthHeight = 1;
    showHeights = false;
    setEarthwork('height');
    if (!narrow.matches) canvas.focus({ preventScroll: true });
    status.textContent = `${narrow.matches ? 'Drag' : 'Drag the mouse'} across the gold parcels to dig the trench.`;
  }

  function updateEruptionMap() {
    const revision = core.ur_eruption_revision();
    if (revision === eruptionRevision) return;
    eruptionRevision = revision;
    eruption = core.ur_active_emergencies() & 4
      ? new Uint8Array(core.memory.buffer, core.ur_eruption_lots(), width * depth).slice()
      : undefined;
  }

  const truckPopup = createTruckPopup({ core, canvas, host: inspector.parentElement, camera: () => camera });
  const citizenPanel = createCitizenPanel({ core, canvas, host: inspector.parentElement, camera: () => camera });
  const utilityLayer = () => selected?.kind === 6 && [1, 2, 31].includes(selected.tool) ? selected.tool : 0;
  const utilityInspector = createUtilityInspector({
    core, host: inspector.parentElement, layer: utilityLayer,
    onChange: () => updateUtilityMarks(),
    onJump(lot) {
      focusDetailsLot(lot);
      utilityInspector.open(lot);
      draw(hovered);
    },
    onRepair({ tool, start, target }) {
      // The inspector only drafts: the route is previewed, and Build commits it.
      if (!toolbar.activate(tool)) return;
      pins = start === target ? [{ lot: start, flip: false }] : [{ lot: start, flip: false }, { lot: target, flip: false }];
      updatePlanActions();
      queuePreview(target);
    },
    onAlert(alert) {
      if (utilityLayer() !== alert.layer) toolbar.activate(alert.layer, 7);
      focusDetailsLot(alert.lot);
      utilityInspector.open(alert.lot);
      draw(hovered);
    },
  });

  function closeInspection() {
    inspectedLot = -1;
    inspector.hidden = true;
    timedInspection = false;
  }

  function buildingTool() {
    return Boolean(selected && selected.kind < 6);
  }

  function placeInspection(parcels) {
    const { width: w, height: h } = screenSize();
    const box = canvas.getBoundingClientRect();
    const rect = { left: hudPixels(box.left), top: hudPixels(box.top), width: hudPixels(box.width), height: hudPixels(box.height) };
    const col = inspectedLot % width, row = Math.floor(inspectedLot / width);
    const dx = col * 8 + 4 - camera.cx, dz = row * 8 + 4 - camera.cz;
    const height = parcels[inspectedLot * 3] * 0.25 - 3;
    const sin = Math.sin(camera.yaw), cos = Math.cos(camera.yaw);
    const scale = rect.width / (2 * camera.zoom);
    const halfTile = 4 * (Math.abs(cos) + Math.abs(sin));
    const x = rect.left + rect.width / 2 + (dx * cos - dz * sin + halfTile) * scale;
    const y = rect.top + rect.height / 2 - (height * 0.795 - (dx * sin + dz * cos - halfTile) * 0.607) * scale;
    const panelWidth = w < 350 ? w - 16 : 326;
    const extra = staffingControls.hidden ? 0 : 50;
    inspector.style.left = `${Math.max(8, x + panelWidth + 20 <= w ? x + 10 : w - panelWidth - 8)}px`;
    inspector.style.top = `${Math.max(125, Math.min(h - 303 - extra, y))}px`;
    inspector.style.visibility = x >= 0 && x <= w + 40 && y >= -40 && y <= h && w > 240 && h > 337 ? '' : 'hidden';
  }

  function refreshInspection(lot = inspectedLot) {
    if (!founded || buildingTool() || lot < 0) {
      closeInspection();
      return;
    }
    const currentHour = hour(clock);
    const { Title: title, 'Inspector header': header, ...details } = readInspector(core, lot, currentHour);
    if (!title) {
      closeInspection();
      return;
    }
    inspectedLot = lot;
    inspectedHour = currentHour;
    timedInspection = Object.hasOwn(details, 'Business hours') || Object.hasOwn(details, 'Power output');
    if (details.Status === title) delete details.Status;
    inspectorTitle.textContent = title;
    const [kind, subtitle] = header?.split('\n') ?? ['tile', ''];
    inspector.dataset.kind = kind;
    inspectorSubtitle.textContent = subtitle;
    if (subtitle) {
      delete details.Parcel;
      delete details.Temperature;
      delete details['Power received'];
    }
    inspectorRows.replaceChildren(...Object.entries(details).flatMap(([label, value]) => {
      const term = document.createElement('dt');
      const definition = document.createElement('dd');
      term.textContent = label;
      definition.textContent = value;
      return [term, definition];
    }));
    const { operation, target, capacity } = readFacilityControls(core);
    inspectorActions.hidden = !operation && capacity === 0;
    facilityOperation.hidden = !operation;
    facilityOperation.textContent = operation;
    staffingControls.hidden = capacity === 0;
    staffingDecrease.disabled = target === 0;
    staffingIncrease.disabled = target >= capacity;
    inspector.hidden = false;
    inspector.dataset.staffing = String(capacity > 0);
    placeInspection(snapshot().parcels);
  }

  function editFacility(action) {
    if (failed || inspectedLot < 0 || buildingTool()) return;
    try {
      if (!commands.facility(inspectedLot, action)) return;
      status.textContent = readString(core, core.ur_facility_message());
      refreshToolbar();
      refreshInspection();
      rebuildScene();
      draw(hovered);
    } catch (error) {
      stopSimulation(error);
    }
  }

  let lastFrame, animationFailed = false;
  // The 32 cloud bodies are meshed once; each frame only poses them.
  render.desktop.cloudMeshes(Array.from({ length: core.ur_cloud_count() }, (_, body) => {
    const count = core.ur_cloud_body(body);
    return new Uint32Array(core.memory.buffer, core.ur_cloud_quads(), count * 8).slice();
  }));
  // [step] is street time; [seconds] is real time, for falling rain and lightning.
  function updateFrameScene(step, seconds = 0) {
    const box = canvas.getBoundingClientRect();
    core.ur_set_view?.(camera.cx, camera.cz, camera.zoom, box.height ? box.width / box.height : 1.6, camera.yaw);
    core.ur_set_water_time?.(waterSeconds);
    const count = core.ur_scene_frame(motionTime, step, clock, meshCutSide, seconds);
    const memory = core.memory.buffer;
    const light = new Float32Array(memory, core.ur_scene_light(), 12);
    uploadPoses(dynamicFirst, poseCount);
    const sea = new Float32Array(memory, core.ur_sea_state(), 4).slice();
    // Ease toward the tide, so a new day or a loaded city does not make the sea jump.
    const tide = waterDay < 0 ? 0 : drawnTide(waterDay, (clock % day) * 24 / day);
    drawnSea += Math.max(-0.01, Math.min(0.01, tide - drawnSea));
    render.desktop.sea([...sea, drawnSea], waterSeconds);
    // Wave exposure follows the wind round the compass.
    const sector = windSector(sea[0], sea[1]);
    if (oceanDrawn && !sceneUpdating && sector !== exposureSector) {
      const pointer = core.ur_ocean_exposure(sector);
      if (pointer) {
        render.desktop.exposure(new Float32Array(core.memory.buffer, pointer, oceanCells));
        exposureSector = sector;
      }
    }
    // A new coast-refracted swell (the core solves one a share per day step).
    const swell = core.ur_sea_field_version?.() ?? 0;
    if (swell !== swellVersion) {
      swellVersion = swell;
      document.documentElement.dataset.seaSwell = String(swell);
      const grid = new Float32Array(core.memory.buffer, core.ur_sea_field_grid(), 8).slice();
      render.desktop.swell?.(grid[0] < 1 ? new Float32Array(0) : new Float32Array(core.memory.buffer, core.ur_sea_field_ptr(), grid[0] * grid[1] * 2).slice(), grid);
    }
    render.desktop.weather(new Float32Array(core.memory.buffer, core.ur_weather(), weatherFloats));
    render.desktop.clouds(new Float32Array(core.memory.buffer, core.ur_cloud_poses(), core.ur_cloud_count() * 8));
    render.desktop.sprites?.(spriteVertices(new Float32Array(core.memory.buffer, core.ur_scene_sprites_ptr(),
      core.ur_scene_sprite_count() * archRecordWords)));
    render.desktop.movingModels?.(archVertices(new Float32Array(core.memory.buffer, core.ur_scene_models_ptr(),
      core.ur_scene_model_count() * archRecordWords)));
    render.desktop.frame(new Uint32Array(memory, core.ur_scene_ptr(), count * 8), light,
      new Float32Array(memory, core.ur_scene_lamps(), light[10] * 8));
  }

  function animate(now) {
    if (animationFailed || failed) return;
    if (!comparison) requestAnimationFrame(animate);
    if (heldKeys.active) {
      if (gameMenu.isOpen() || loading || isMapLoading()) heldKeys.clear();
      else if (heldKeys.step(camera, now, bounds)) redrawCamera();
    }
    if (settling && !document.hidden && !isMapLoading() && meshBatches) {
      // The day settles a share per frame; keep drawing the still city so the
      // camera and the page stay smooth while it does.
      lastFrame = undefined;
      try {
        const { stats, parcels } = snapshot();
        render(parcels, stats[0], hovered, landing, camera,
          { preview: planMarks(), layerColors: mapColors(), eruption, inspectedLot: detailsSelection(), paused: true });
      } catch (error) {
        console.error(error);
      }
      return;
    }
    if (settling || document.hidden || isMapLoading() || !meshBatches) { lastFrame = undefined; return; }
    const dt = lastFrame === undefined || gameMenu.isOpen() || pointer || pendingCut || saving || loading
      ? 0 : Math.min((now - lastFrame) / 1000, 0.1);
    lastFrame = now;
    try {
      const speed = activeSpeed();
      const step = founded ? dt * speed : 0;
      // Waves run in real time at any game speed and stand still while paused.
      if (speed > 0 || !founded) waterSeconds += dt;
      motionTime += step;
      const elapsed = clock + step * clockRate;
      const midnight = elapsed >= day && demo !== 'traffic';
      clock = midnight ? day - 0.001 : elapsed % day;
      const emergency = core.ur_active_emergencies();
      if (dt > 0 && speed > 0 && emergency) {
        core.ur_set_street_clock(clock);
        // Round the endpoints to avoid accumulating sub-millisecond drift.
        const milliseconds = Math.round(now) - Math.round(now - dt * 1000);
        if (core.ur_step_emergencies(milliseconds, 0)) {
          refreshToolbar();
          refreshInspection();
          rebuildScene();
          draw(hovered);
        }
      }
      if (emergency) updateEmergencyActions();
      if (lava) updateLavaClock();
      if (midnight) {
        void settleDay(elapsed - day);
        return;
      }
      updateFrameScene(step, dt);
      const currentHour = hour(clock), meshHour = hour(meshPhase);
      if (timedInspection && currentHour !== inspectedHour) refreshInspection();
      const lightingChanged = currentHour !== meshHour && (night(currentHour) || night(meshHour));
      if ((lightingChanged || signalTick() !== meshTick) && !sceneUpdating && document.documentElement.dataset.sceneReady) {
        rebuildScene(true);
      }
      const { stats, parcels } = snapshot();
      updateCaption(stats[1]);
      updateEruptionMap();
      render(parcels, stats[0], hovered, landing, camera,
        { preview: planMarks(), layerColors: mapColors(), eruption, inspectedLot: detailsSelection(), paused: step === 0 });
      truckPopup.update();
      citizenPanel.update(now);
      if (screenshotPending) saveScreenshot();
    } catch (error) {
      animationFailed = true;
      status.textContent = error.message;
      console.error(error);
    }
  }

  function refreshToolbar() {
    const [harbour, , cash] = snapshot().stats;
    calendar = readCalendar(core);
    founded = harbour >= 0;
    if (comparison) return;
    city.title = `${calendar.weather} · ${calendar.temperature} °C · Soil moisture ${calendar.soilMoisture}%`;
    refreshOverview(cash);
    refreshLava();
    const rows = founded ? readCatalog(core) : [];
    const next = toolbar.update(rows, founded, cash);
    if ((selected?.group !== next?.group) || (selected?.page !== next?.page) || (selected?.tool !== next?.tool)) {
      chooseTool(next);
    } else if (next) {
      selected = next;
      if (cardLayer(selected)) showLayer(selected);
    }
    if (waterTool) readWater();
    refreshTide();
    refreshNews();
    details.refresh();
    utilityInspector.refresh();
  }

  function refreshOverview(cash) {
    const { step, residents, employed, jobs, housing, shops, work, unemployed, projectedNet, revenue,
      title, instruction, detail } = readOverview(core);
    const money = value => `${value < 0 ? '−' : ''}$${Math.abs(value).toLocaleString()}`;
    cityResidents.textContent = residents.toLocaleString();
    cityJobs.textContent = `${employed.toLocaleString()} / ${jobs.toLocaleString()}`;
    cityJobseekers.textContent = `${unemployed.toLocaleString()} seeking work`;
    cityTreasury.textContent = money(cash);
    cityNet.textContent = `${projectedNet > 0 ? '+' : ''}${money(projectedNet)}`;
    cityNet.dataset.loss = String(projectedNet < 0);
    cityRevenue.textContent = `Revenue ${money(revenue)}`;
    overview.hidden = !founded;
    housingDemand.value = housing;
    shopDemand.value = shops;
    jobDemand.value = work;
    starterGuide.hidden = starterTipsHidden || (founded && step === 0);
    if (starterGuide.hidden) return;
    const heading = founded ? title : 'Found a harbour';
    if (starterTitle.textContent !== heading) starterTitle.textContent = heading;
    starterInstruction.textContent = founded ? instruction : foundingMessage;
    starterDetail.textContent = !founded ? 'Drag the map to look around and scroll to zoom. The harbour opens trade and starts your utility networks.' :
      step !== 2 ? detail : narrow.matches ? 'Tap two parcels inland from the harbour, then tap Build.' :
        'Click beside the harbour, then click inland. Each click builds a segment.';
    if (!founded && narrow.matches) starterDetail.textContent = 'Drag to look around and pinch to zoom.';
    starterProgress.textContent = `Step ${founded ? step : 1} of ${starterSteps}`;
    showStarterTools(founded ? step : 1);
    updateStarterPause();
  }

  // Each step of Ur.Session.starter_guide names tools; offer them as buttons.
  const starterSteps = 7;
  const starterToolIds = { 2: [1], 3: [21, 26], 4: [14, 9, 18], 5: [17, 18], 6: [2, 3] };
  let starterToolsStep = -1;
  function showStarterTools(step) {
    if (step === starterToolsStep) return updateStarterTools();
    starterToolsStep = step;
    const names = new Map(founded ? readCatalog(core).filter(row => row.kind < 6).map(row => [row.tool, row.name]) : []);
    starterTools.replaceChildren(...(starterToolIds[step] ?? []).filter(tool => names.has(tool)).map(tool => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.starterTool = tool;
      button.textContent = names.get(tool);
      button.addEventListener('click', () => toolbar.activate(tool));
      return button;
    }));
    starterTools.hidden = !starterTools.childElementCount;
    updateStarterTools();
  }
  function updateStarterTools() {
    for (const button of starterTools.children) {
      button.setAttribute('aria-pressed', String(selected?.tool === Number(button.dataset.starterTool) && selected.kind < 6));
    }
  }
  // The eruption clock runs with the game's; the forecast is read again each second of it.
  function updateLavaClock() {
    const second = core.ur_lava_seconds();
    if (second === lavaSecond) return;
    if (lavaPlan) {
      // Keep the plan's course on the map: only the panel moves on.
      const plan = lavaPlan;
      refreshLava();
      lavaPlan = plan;
      render.desktop.sites?.(trenchSites(plan));
    } else refreshLava();
  }
  function updateStarterPause() {
    if (lava || town) showGoals();
    starterPaused.hidden = !founded || activeSpeed() > 0;
    starterPaused.textContent = narrow.matches ? 'Paused. Tap 1x to start time.' : 'Paused. Press Space to start time.';
  }

  function stopSimulation(error) {
    failed = true;
    dayGate.drop();
    status.textContent = 'Simulation stopped. Reload to resume your last save or start a new city.';
    updateActions(-1);
    closeInspection();
    canvas.style.pointerEvents = 'none';
    toolbarPanel.hidden = true;
    if (isMapLoading()) failMapLoading(status.textContent);
    console.error(error);
  }

  function canSave() {
    return !demo && !failed && !settling && !saving && !loading;
  }

  // The day's autosave. The city is encoded here, and written while play goes on.
  // One write runs at a time; a day that settles during it replaces the one waiting.
  let autosaveWaiting = null, autosaveWriting = false, autosaveThumbnail = '';
  function autosave() {
    if (!canSave()) return;
    try {
      core.ur_set_street_clock(clock);
      const bytes = saves.save(camera);
      if (meshBatches && !sceneUpdating) {
        updateFrameScene(0);
        draw();
        autosaveThumbnail = captureSaveThumbnail(canvas);
      }
      autosaveWaiting = withSavePreview(bytes, localSaveTime(new Date()), autosaveThumbnail, cityName);
    } catch (error) {
      if (error instanceof WebAssembly.RuntimeError) throw error;
      status.textContent = `Could not autosave. ${error.message}`;
      return;
    }
    if (!autosaveWriting) void writeAutosaves();
  }
  async function writeAutosaves() {
    autosaveWriting = true;
    try {
      while (autosaveWaiting) {
        const saved = autosaveWaiting;
        autosaveWaiting = null;
        await writeSavedCity(autosaveSlot, saved, true);
      }
    } catch (error) {
      status.textContent = `Could not autosave. ${error.message}`;
    } finally {
      autosaveWriting = false;
    }
  }

  async function saveCity(slot, overwrite) {
    if (!canSave()) return false;
    saving = true;
    updateActions(snapshot().stats[0]);
    try {
      core.ur_set_street_clock(clock);
      const savedAt = localSaveTime(new Date());
      const bytes = saves.save(camera);
      let thumbnail = '';
      try {
        const ready = !sceneUpdating || await withDeadline(sceneReady, 2000, 'The scene took too long to refresh.');
        if (ready && meshBatches && !sceneUpdating) {
          updateFrameScene(0);
          draw();
          thumbnail = captureSaveThumbnail(canvas);
        }
      } catch (error) {
        console.warn('Could not capture the save preview.', error);
      }
      const saved = withSavePreview(bytes, savedAt, thumbnail, cityName);
      await writeSavedCity(slot, saved, overwrite);
      status.textContent = 'City saved in this browser.';
      return describeSavedCity(saved);
    } catch (error) {
      if (error.name === 'ConstraintError') return 'occupied';
      status.textContent = `Could not save the city. ${error.message}`;
      return false;
    } finally {
      saving = false;
      updateActions(snapshot().stats[0]);
    }
  }

  function resetCity(cityCamera, message, name) {
    truckPopup.close();
    citizenPanel.close();
    utilityInspector.close();
    forgetNews();
    const [harbour] = snapshot().stats;
    cityName = name;
    autosaveThumbnail = '';
    clock = core.ur_initial_clock() / 1000;
    motionTime = 0;
    lastFrame = undefined;
    foundingLots = readLandings();
    hovered = -1;
    parcel.textContent = '';
    clearDraft();
    closeDetails();
    closeInspection();
    toolbar.clear();
    restoreCamera(cityCamera, harbour);
    refreshToolbar();
    status.textContent = message;
    void loadMap();
  }

  function newRegion(name, ...settings) {
    try {
      if (!core.ur_start_region(...settings)) return false;
      resetCity(null, foundingMessage, name);
      return true;
    } catch (error) {
      stopSimulation(error);
      return false;
    }
  }

  // ?layer=N, ?inspect=lot and ?tab=N, once the first scene is up.
  let presetsApplied = false;
  function applyPresets() {
    if (presetsApplied || !founded) return;
    presetsApplied = true;
    const layerId = number('layer'), lot = number('inspect'), tab = number('tab');
    if (layerId) toolbar.activate(layerId, 7);
    if (lot !== null && lot >= 0 && lot < width * depth) refreshInspection(lot);
    if (tab !== null) showDetails(tab);
    draw(hovered);
  }

  function startScenario(scenario, briefing, name) {
    try {
      if (!core.ur_start_scenario(scenario)) return false;
      const [cx, cz, zoom, yaw] = new Float64Array(core.memory.buffer, core.ur_saved_camera(), 4);
      resetCity({ cx, cz, zoom, yaw }, briefing, name);
      // Open on the goals, with no tool over the town.
      if (lava || town) {
        toolbar.close();
        // The panel says it all, and more.
        status.textContent = '';
      }
      return true;
    } catch (error) {
      stopSimulation(error);
      return false;
    }
  }

  async function loadBrowserCity(slot) {
    if (!canSave()) return false;
    loading = true;
    updateActions(snapshot().stats[0]);
    try {
      const bytes = await readSavedCity(slot);
      if (!bytes) return false;
      const loaded = saves.load(savePayload(bytes));
      resetCity(loaded.camera, 'Saved city resumed.', describeSavedCity(bytes)?.name ?? '');
      return true;
    } catch (error) {
      if (error instanceof WebAssembly.RuntimeError) stopSimulation(error);
      else status.textContent = `Could not load the city. ${error.message}`;
      return false;
    } finally {
      loading = false;
      updateActions(snapshot().stats[0]);
    }
  }

  function exportCity() {
    if (exportButton.disabled) return;
    try {
      const bytes = saves.save(camera);
      const file = new Blob([cityName ? withSavePreview(bytes, '', '', cityName) : bytes], { type: 'application/json' });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      const fileName = cityName.replace(/[<>:"/\\|?*]+/g, '-').replace(/^[\s.-]+|[\s.-]+$/g, '');
      link.download = `ur-${fileName ? fileName + '-' : ''}month-${snapshot().stats[1]}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      status.textContent = 'City file exported.';
    } catch (error) {
      status.textContent = `Could not export the city. ${error.message}`;
    }
  }

  async function loadCityFile() {
    const file = cityFile.files[0];
    cityFile.value = '';
    if (!file || loadButton.disabled) return;
    loading = true;
    updateActions(snapshot().stats[0]);
    try {
      if (!file.size || file.size > maxCityFileBytes) throw new Error('Choose a valid city save file.');
      const raw = new Uint8Array(await file.arrayBuffer());
      const bytes = savePayload(raw);
      if (bytes.byteLength > maxSaveBytes) throw new Error('The city save is larger than 8 MiB.');
      if (failed || (founded && !window.confirm('Replace the current city with this file? Unsaved edits will be lost.'))) return;
      const loaded = saves.load(bytes);
      if (gameMenu.isOpen()) gameMenu.close();
      resetCity(loaded.camera, 'City file loaded.', describeSavedCity(raw)?.name ?? '');
    } catch (error) {
      if (error instanceof WebAssembly.RuntimeError) stopSimulation(error);
      else status.textContent = `Could not load the city. ${error.message}`;
    } finally {
      loading = false;
      updateActions(snapshot().stats[0]);
    }
  }

  // Undo, or redo with [forward].
  function undoCity(forward = false) {
    if (failed || settling || saving || loading || !(forward ? core.ur_redo_count() : core.ur_undo_count())) return;
    try {
      const previousMonth = snapshot().stats[1];
      if (!(forward ? commands.redo() : commands.undo())) return;
      sound.play(forward ? 'redo' : 'undo');
      // Undo took back the chain's last segment: it carries on from the end before it. Redo can't say where
      // the chain stood, so the next click starts a new one.
      if (chaining() && forward) chain.cancel();
      else if (chaining() && chain.segments > 0) chain.undo();
      tappedLot = -1;
      truckPopup.close();
      citizenPanel.close();
      utilityInspector.close();
      const [harbour, month] = snapshot().stats;
      clock = core.ur_initial_clock() / 1000;
      motionTime = 0;
      lastFrame = undefined;
      foundingLots = readLandings();
      clearDraft();
      hovered = -1;
      parcel.textContent = '';
      refreshToolbar();
      refreshInspection();
      if (harbour < 0) {
        initialCamera = defaultCamera;
        Object.assign(camera, initialCamera);
        status.textContent = 'Harbour founding undone.';
      } else {
        status.textContent = forward ? 'Last undone edit is back.' :
          month < previousMonth ? `City restored to month ${month}.` : 'Last city edit undone.';
      }
      rebuildScene();
      draw();
    } catch (error) {
      stopSimulation(error);
    }
  }

  async function settleDay(remaining) {
    const monthly = calendar.day + 1 === calendar.daysPerMonth;
    const previousStatus = status.textContent;
    try {
      const sandDay = core.ur_sand_day();
      const wasInsolvent = Boolean(core.ur_insolvency_notice());
      if (!commands.beginDay()) throw new Error('The game could not start calendar settlement.');
      settling = true;
      dayGate.close();
      document.documentElement.dataset.settling = 'true';
      if (monthly) status.textContent = 'Settling the month…';
      clearTimeout(previewTimer);
      previewTimer = 0;
      previewRequest = null;
      updateActions(snapshot().stats[0]);

      let progress = dayProgress.pending;
      while (progress === dayProgress.pending) {
        await new Promise(resolve => requestAnimationFrame(resolve));
        const deadline = performance.now() + 8;
        do {
          progress = commands.stepDay();
        } while (progress === dayProgress.pending && performance.now() < deadline);
      }
      if (progress !== dayProgress.settled) throw new Error('Calendar settlement stopped unexpectedly.');

      settling = false;
      clock = core.ur_initial_clock() / 1000 + remaining;
      core.ur_set_street_clock(clock);
      calendar = readCalendar(core);
      daySettled();
      refreshToolbar();
      refreshInspection();
      const moved = monthly ? monthLine(readNews(core)) : '';
      const settled = monthly ? `Month ${snapshot().stats[1]} settled.${moved ? ` ${moved}.` : ''}` : previousStatus;
      status.textContent = core.ur_sand_day() > sandDay ? 'A coastal storm passed.' : settled;
      if (core.ur_day_scene_changed()) rebuildScene(false, false, true);
      draw(hovered);
      if (!demo) autosave();
      if (!wasInsolvent) {
        const notice = readString(core, core.ur_insolvency_notice());
        if (notice) gameMenu.open(true, notice);
      }
    } catch (error) {
      stopSimulation(error);
    } finally {
      settling = false;
      delete document.documentElement.dataset.settling;
      if (failed) dayGate.drop();
      else {
        updateActions(snapshot().stats[0]);
        queuePreview(hovered);
        dayGate.open();
      }
    }
  }

  function focusOnHarbour(harbour) {
    initialCamera = { ...regionCamera, cx: harbour % width * 8 + 4,
      cz: Math.floor(harbour / width) * 8 + 4, zoom: 60 };
    Object.assign(camera, initialCamera);
  }

  function restoreCamera(savedCamera, harbour) {
    if (!savedCamera && harbour >= 0) focusOnHarbour(harbour);
    else {
      initialCamera = savedCamera ?? defaultCamera;
      Object.assign(camera, initialCamera);
    }
  }

  function foundHarbour(lot) {
    try {
      if (!commands.found(lot)) {
        status.textContent = 'Choose a gold shoreline parcel.';
        sound.play('refuse');
        return;
      }
      const { stats } = snapshot();
      sound.play('build');
      clock = core.ur_initial_clock() / 1000;
      focusOnHarbour(stats[0]);
      refreshToolbar();
      status.textContent = starterTipsHidden ? '' : foundedNotice;
      rebuildScene();
      draw(lot);
    } catch (error) {
      stopSimulation(error);
    }
  }

  const cutawayLegend = 'Tunnel cutaway. Press T to return to the surface.';
  function setCutaway(active) {
    if (active === tunnelCutaway) return;
    tunnelCutaway = active;
    if (active) {
      layerLegend.textContent = cutawayLegend;
    }
    layerLegend.hidden = !active;
    rebuildScene();
  }

  // A map layer card shows its layer; a utility tool shows the network it
  // builds (water, sewer or power), as the desktop does.
  function cardLayer(card) {
    if (!card) return 0;
    if (card.kind === 6) return card.tool === tunnelLayer ? 0 : card.tool;
    return founded ? core.ur_tool_layer_of(card.tool) : 0;
  }
  // ur_read_layer leaves the network in the scene buffer: copy it before the next batch or frame.
  function showNetwork() {
    const count = core.ur_network_count();
    render.desktop.network?.(new Uint32Array(core.memory.buffer, core.ur_network_ptr(), count * 8).slice());
  }
  function hideNetwork() { render.desktop.network?.(new Uint32Array(0)); }

  function showLayer(card) {
    const id = cardLayer(card);
    if (id !== 0 && core.ur_read_layer(id)) {
      showNetwork();
      layerColors = new Uint8Array(core.memory.buffer, core.ur_layer_colors(), width * depth * 4).slice();
      if (id === 7) {
        for (let offset = 0; offset < layerColors.length; offset += 4) {
          if (layerColors[offset + 3]) layerColors.set([167, 121, 213], offset);
        }
      }
      const parcelLegend = {
        4: 'Amber: low pollution · Orange to red: higher concentrations',
        5: 'Blue marks groundwater',
        38: 'Pale blue: lighter rain · Deeper blue: heavier rain',
      };
      layerLegend.textContent = parcelLegend[id] ?? readString(core, core.ur_layer_legend());
      layerLegend.hidden = !layerLegend.textContent;
    } else {
      layerColors = null;
      hideNetwork();
      layerLegend.hidden = true;
      if (card.kind === 6 && card.tool !== 0) status.textContent = `${card.name} is unavailable in the browser.`;
    }
  }

  const chainTool = () => Boolean(selected) && (selected.kind === 3 || selected.tool === 127);
  const chaining = () => chainTool() && ['straight', 'curve', 'freeform'].includes(chainMode);
  const guided = () => selected?.kind === 2 || (selected?.kind === 3 && mode > 0) ||
    (selected?.kind === 4 && waypoints);
  const freeform = () => selected?.kind === 3 && mode === 8;
  const layout = () => selected?.kind === 3 && (mode === 2 || mode === 3);
  const dragging = () => selected?.kind === 1 || (selected?.kind === 3 && mode === 0) ||
    (selected?.kind === 4 && !waypoints);
  const pinLimit = () => selected?.kind === 2 ? 2 :
    selected?.kind === 3 && mode === 7 ? 3 :
      selected?.kind === 3 && mode >= 2 && mode !== 8 ? 2 : maxPins;
  const enoughPins = () => {
    if (selected?.kind === 3 && (mode === 1 || mode === 4)) return pins.length >= 1;
    return pins.length >= (selected?.kind === 3 && mode === 7 ? 3 : 2);
  };

  function message(text, invalid = false) {
    planMessage.dataset.invalid = String(invalid);
    if (!planHelp.hidden && text === planHelp.textContent) text = '';
    if (selected?.kind === 3 && mode === 0 && !chaining() && text && text !== instructions()) status.textContent = text;
    if (planMessage.textContent !== text) planMessage.textContent = text;
  }

  function instructions() {
    if (chaining() && chain.state === 'chaining') {
      if (chainMode === 'curve' && !chain.bending) return 'Click where the curve bends · Esc or right-click stops';
      return narrow.matches ? 'Tap where the segment ends, then tap it again to build · Cancel stops' :
        'Click where the segment ends · Esc or right-click stops';
    }
    if (chaining()) {
      const start = narrow.matches ? 'Tap to start' : 'Click to start';
      if (chainMode === 'curve') return `${start} · click a bend, then the end · Esc or right-click stops`;
      if (narrow.matches) return 'Tap to start · tap where a segment ends, then tap it again to build · Cancel stops';
      return `${start} · each click builds a segment and carries on · Esc or right-click stops`;
    }
    if (selected?.kind === 2) {
      if (selected.tool === 125) return 'Pin aligned streets up to 448 m apart. Raise the deck to clear ships.';
      if (selected.tool === 126) return 'Center on two water parcels. Both leaves rise for approaching ships.';
      if (selected.tool === 124) return 'Pin two aligned streets. Rise is measured above the higher approach.';
      return 'Set two portals on the same axis. Drag either to adjust.';
    }
    if (selected?.kind === 3 && (mode === 5 || mode === 6)) {
      if (!narrow.matches) return 'Click a start and end · Enter builds and continues from the end';
      if (pins.length === 0) return 'Tap a parcel to start the road.';
      return pins.length === 1 ? 'Tap where the road should end.' : 'Drag a pin to adjust. Tap Build to place the road.';
    }
    if (selected?.kind === 3 && mode === 7) return 'Pin the start, bend handle and end · Drag pins to adjust';
    if (selected?.kind === 3 && mode === 1) return 'Click to add pins · Drag to move · R flips bend · Right-click removes last';
    if (selected?.kind === 3 && mode === 4) return 'Click a street between junctions. Click farther along to extend.';
    if (freeform()) return 'Drag to draw · Release to review · Enter builds';
    if (layout()) return 'Drag out the corners. Drag either corner to resize.';
    if (guided()) return 'Place pins, then choose Build.';
    if (earthwork) return earthworks[earthwork].help;
    if (waterTool && waterHelp(waterTool)) return waterHelp(waterTool);
    if (dragging()) return 'Drag across parcels and release to build.';
    if (selected?.kind === 5) return 'Choose a sidewalk spot on a straight street.';
    return 'Click a parcel to build.';
  }

  function updatePlanActions() {
    if (!planHelp.hidden) planHelp.textContent = instructions();
    planBuild.hidden = chaining() ? tappedLot < 0 : !guided() || pendingCut !== null;
    planBuild.disabled = chaining() ? !chainReport?.valid || !chainReport.changed : !enoughPins() || !preview?.valid || !preview.changed;
    planRemove.hidden = !guided() || !pins.length || pendingCut !== null;
    planConfirm.hidden = pendingCut === null;
    planCancel.hidden = chaining() ? chain.state === 'idle' : !guided() && pendingCut === null;
    planCancel.disabled = chaining() ? false : !pins.length && pendingCut === null;
    planSnap.hidden = !guided() || selected?.kind === 4 || pendingCut !== null;
    planSnap.setAttribute('aria-pressed', String(snap));
    for (const control of planOptions.querySelectorAll('input, select, button')) {
      control.disabled = pendingCut !== null || control.dataset.locked === 'true';
    }
    // A crossing's label follows its pins.
    if (selected?.kind === 2) updateCursorLabel();
  }

  function clearDraft() {
    showGhost(null);
    clearTimeout(previewTimer);
    previewTimer = 0;
    previewRequest = null;
    pins = [];
    pendingCut = null;
    pointer = null;
    preview = null;
    showPlanDetails(null);
    refreshTerrain();
    refreshWater();
    updatePlanActions();
    if (selected?.kind < 6) message(instructions());
  }

  function option(label, control) {
    const item = document.createElement('label');
    item.append(document.createTextNode(label), control);
    return item;
  }

  function choice(label, name, values, value, change) {
    const select = document.createElement('select');
    select.id = name;
    for (const [id, title] of values) select.add(new Option(title, id));
    select.value = value;
    select.addEventListener('change', () => change(Number(select.value)));
    return option(label, select);
  }

  function toggle(label, name, value, change) {
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = name;
    checkbox.checked = value;
    checkbox.addEventListener('change', () => change(checkbox.checked));
    return option(label, checkbox);
  }

  function stepper(name, suffix, min, max, value, change, by = 1) {
    const output = document.createElement('output');
    function control(step, glyph, label) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = glyph;
      button.setAttribute('aria-label', label);
      button.addEventListener('click', () => {
        value += step;
        refresh();
        change(value);
        queuePreview(hovered);
      });
      return button;
    }
    const down = control(-by, '−', `Decrease ${name}`);
    const up = control(by, '+', `Increase ${name}`);
    function refresh() {
      output.value = `${value} ${suffix}`;
      down.disabled = value <= min;
      up.disabled = value >= max;
    }
    refresh();
    planAdjustments.append(down, output, up);
  }

  function showPlanOptions() {
    planControls.hidden = !selected || selected.kind >= 6;
    planOptions.replaceChildren();
    planAdjustments.replaceChildren();
    if (planControls.hidden) return;
    planHelp.hidden = !((guided() || chaining()) && selected.kind !== 4);
    planHelp.textContent = planHelp.hidden ? '' : instructions();
    if (!planHelp.hidden && planMessage.textContent === planHelp.textContent) message('');
    planControls.classList.toggle('road-planner', selected.kind === 2 || selected.kind === 3);
    planControls.classList.toggle('quick-planner', selected.kind === 3 && mode === 0);
    planControls.classList.toggle('terrain-planner', Boolean(earthwork));
    planControls.classList.toggle('crossing-planner', selected.kind === 2);
    planControls.classList.toggle('replace-planner', selected.kind === 3 && mode === 4);
    planTool.textContent = selected.name;
    if (selected.kind === 2) {
      const tabs = document.createElement('div');
      tabs.className = 'route-tabs crossing-tabs';
      for (const [tool, label] of crossings) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.crossing = tool;
        button.textContent = label;
        button.dataset.locked = String(!toolbar.crossingEnabled(tool));
        button.disabled = button.dataset.locked === 'true';
        button.setAttribute('aria-pressed', String(selected.tool === tool));
        button.addEventListener('click', () => {
          toolbar.pickCrossing(tool);
          planOptions.querySelector(`[data-crossing="${tool}"]`)?.focus({ preventScroll: true });
        });
        tabs.append(button);
      }
      planOptions.append(tabs);
      if (selected.maxRise > selected.minRise) {
        stepper('rise', 'm rise', selected.minRise, selected.maxRise, rise, value => { rise = value; });
      }
    }
    if (earthwork) showEarthworkOptions();
    if (waterTool) showWaterOptions();
    if (chainTool()) planOptions.append(modeBar());
    if (selected.kind === 3 && !chainTool()) {
      for (const indexes of [[5, 6, 7, 8, 0], [1, 2, 3, 4]]) {
        const tabs = document.createElement('div');
        tabs.className = `route-tabs ${indexes.length === 5 ? 'street-tabs' : 'layout-tabs'}`;
        for (const index of indexes) {
          const button = document.createElement('button');
          button.type = 'button';
          button.dataset.route = index;
          button.textContent = index === 4 ? 'Replace' : streetModes[index];
          button.setAttribute('aria-pressed', String(index === mode));
          button.addEventListener('click', () => {
            mode = index === 4 && selected.tool === 33 ? 0 : index;
            clearDraft();
            showPlanOptions();
            updatePlanActions();
            planOptions.querySelector(`[data-route="${index}"]`).focus({ preventScroll: true });
            queuePreview(hovered);
          });
          tabs.append(button);
        }
        planOptions.append(tabs);
      }
      if (mode === 3) {
        stepper('spacing', 'parcels', 2, 16, spacing, value => { spacing = value; });
      }
    }
    if (selected.kind === 4) {
      planOptions.append(toggle('Flip bend [R]', 'utility-flip', flip, value => {
        flip = value;
        queuePreview(hovered);
      }));
      if ([18, 26].includes(selected.tool)) {
        planOptions.append(toggle('Follow streets [F]', 'utility-follow', follow, value => {
          follow = value;
          queuePreview(hovered);
        }));
      }
      planOptions.append(toggle('Waypoints [G]', 'utility-waypoints', waypoints, value => {
        waypoints = value;
        clearDraft();
        queuePreview(hovered);
      }));
    }
    if (selected.kind === 5) {
      planOptions.append(choice('Sidewalk spot', 'sidewalk-spot',
        [[0, '1'], [1, '2'], [2, '3'], [3, '4']], spot, value => {
          spot = value;
          queuePreview(hovered);
        }));
    }
  }

  function showEarthworkOptions() {
    const tabs = document.createElement('div');
    tabs.className = 'route-tabs earthwork-tabs';
    for (const [name, { label, help }] of Object.entries(earthworks)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.earthwork = name;
      button.textContent = label;
      button.title = help;
      button.setAttribute('aria-pressed', String(earthwork === name));
      button.addEventListener('click', () => {
        setEarthwork(name);
        planOptions.querySelector(`[data-earthwork="${name}"]`)?.focus({ preventScroll: true });
      });
      tabs.append(button);
    }
    planOptions.append(tabs, toggle('Show heights', 'terrain-heights', showHeights, value => {
      showHeights = value;
      refreshTerrain();
      draw(hovered);
    }));
    const { amount, height } = earthworks[earthwork];
    if (amount) stepper('amount', 'm', 2, 20, earthAmount, value => { earthAmount = value; }, 2);
    if (height) stepper('height', 'm high', 1, 44, earthHeight, value => { earthHeight = value; });
  }
  function setEarthwork(name) {
    const { tool } = earthworks[name];
    if (selected.tool !== tool) toolbar.pickTool(tool);
    if (selected?.tool !== tool) return;
    earthwork = name;
    clearDraft();
    showPlanOptions();
    updatePlanActions();
    queuePreview(hovered);
  }
  const heightsNow = () => {
    const { parcels } = snapshot();
    return Int32Array.from({ length: width * depth }, (_, lot) => parcels[lot * 3]);
  };
  // The colours of a map and what they mean, over a line about the whole city if there is one.
  function showKey(entries, note = '', facts = []) {
    const name = [...entries.map(({ label }) => label), note, ...facts.flat()].join();
    if (layerLegend.querySelector('.height-key')?.dataset.key === name) return;
    const key = document.createElement('span');
    key.className = 'height-key';
    key.dataset.key = name;
    for (const { colors, label } of entries) {
      const item = document.createElement('span');
      const swatch = document.createElement('i');
      swatch.style.background = colors.length === 1 ? `rgb(${colors[0]})` : `linear-gradient(90deg, ${colors.map(color => `rgb(${color})`)})`;
      item.append(swatch, label);
      key.append(item);
    }
    const summary = document.createElement('span');
    summary.className = 'map-summary';
    summary.textContent = note;
    layerLegend.replaceChildren(key, ...note ? [summary] : []);
    if (!facts.length) return;
    const list = document.createElement('dl');
    list.className = 'water-system';
    for (const [fact, value] of facts) {
      const term = document.createElement('dt'), detail = document.createElement('dd');
      term.textContent = fact;
      detail.textContent = value;
      list.append(term, detail);
    }
    layerLegend.append(list);
  }
  // Draw the height map and the plan over it, with its key. Nothing while another tool is in use.
  function refreshTerrain() {
    if (!earthwork) {
      earthColors = null;
      return;
    }
    const planned = preview?.valid && preview.changed ? preview.heights : null;
    earthColors = terrainLayer(heightsNow(), planned, showHeights);
    layerLegend.hidden = !showHeights && !tunnelCutaway;
    if (showHeights) showKey(heightKey);
    else if (tunnelCutaway) layerLegend.textContent = cutawayLegend;
  }

  function readWater() {
    // A map layer has no sites to look for.
    if (!core.ur_read_water(isFloodMap(selected) ? 0 : waterTool)) return;
    waterCells = new Int16Array(core.memory.buffer, core.ur_water_cells(), width * depth * 9).slice();
    waterRows = waterSystem(waterCells, readOutlook(), hour(clock));
    refreshWater();
    const outlook = planOptions.querySelector('#water-outlook');
    if (outlook) outlook.textContent = outlookLabel(readOutlook());
  }
  const readOutlook = () => new Int32Array(core.memory.buffer, core.ur_water_outlook(), 8);
  // Draw the water map, and what a wall or drain would protect, with its key.
  function refreshWater() {
    if (!waterTool || !waterCells) {
      waterColors = null;
      return;
    }
    const after = waterTool !== 127 && preview?.valid && preview.changed ? preview.heights : null;
    const shown = showWater || isFloodMap(selected);
    waterColors = shown ? waterLayer(waterTool, waterCells, after, width) : null;
    layerLegend.hidden = !shown;
    if (shown) {
      const canals = waterCells.some((kind, at) => at % 9 === 4 && kind > 0);
      showKey(waterKey(waterTool, canals), floodSummary(waterTool, waterCells), waterFamily(waterTool) === 'flood' ? waterRows : []);
    }
  }
  function showWaterOptions() {
    if (isPumping(waterTool)) {
      const tabs = document.createElement('div');
      tabs.className = 'route-tabs pump-tabs';
      for (const [stop, label] of [[false, 'Order pumps'], [true, 'Stop pumps']]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.pumps = stop ? 'stop' : 'start';
        button.textContent = label;
        button.setAttribute('aria-pressed', String(stop === stopPumps));
        button.addEventListener('click', () => {
          stopPumps = stop;
          clearDraft();
          showPlanOptions();
          updatePlanActions();
          planOptions.querySelector(`[data-pumps="${button.dataset.pumps}"]`)?.focus({ preventScroll: true });
          queuePreview(hovered);
        });
        tabs.append(button);
      }
      planOptions.append(tabs);
    }
    if (chainTool()) return;
    planOptions.append(toggle('Show water map', 'water-map', showWater, value => {
      showWater = value;
      refreshWater();
      draw(hovered);
    }));
    if (waterFamily(waterTool) === 'flood') {
      const outlook = document.createElement('span');
      outlook.id = 'water-outlook';
      outlook.textContent = outlookLabel(readOutlook());
      planOptions.append(outlook);
    }
  }
  // The sea is drawn at the tide of this day.
  function refreshTide() {
    if (founded && !comparison && core.ur_read_water(0)) waterDay = readOutlook()[6];
  }

  // The City news panel: open problems, and what the last day and month changed.
  const toolNames = new Map();
  const cityNews = createCityNews({
    button: newsButton, panel: document.querySelector('#city-news'),
    toolName: tool => toolNames.get(tool) ?? '',
    onOpen() {
      if (details.isOpen()) closeDetails();
      closeInspection();
    },
    onGo(item) {
      if (narrow.matches) cityNews.close();
      if (item.tab >= 0) {
        cityNews.close();
        showDetails(item.tab);
        return;
      }
      if (item.layer > 0) {
        if (!(selected?.kind === 6 && selected.tool === item.layer)) toolbar.activate(item.layer, 7);
      } else if (buildingTool()) toolbar.clear();
      if (item.lot < 0) return;
      focusDetailsLot(item.lot);
      if (utilityLayer()) utilityInspector.open(item.lot);
      else if (!cityNews.isOpen) refreshInspection(item.lot);
      draw(hovered);
    },
    onTool(item) {
      if (narrow.matches) cityNews.close();
      pickToolAt(item.tool, item.lot);
    },
  });
  // Readings at the last day and month that settled, kept only while the page is open. A reading from any
  // other day, after an undo or a load, is not compared.
  let dayReading = null, monthReading = null, settledDay = null, settledMonth = [];
  function cityReading() {
    const { residents, housing, shops, work } = readOverview(core);
    const { stats } = snapshot();
    return { date: stats[1] * calendar.daysPerMonth + calendar.day, month: stats[1], cash: stats[2], residents, housing, shops, work };
  }
  function daySettled() {
    const now = cityReading();
    settledDay = dayReading?.date === now.date - 1 ? { date: now.date, text: dayChange(dayReading, now) } : null;
    dayReading = now;
    if (monthReading?.month === now.month) return;
    settledMonth = monthReading?.month === now.month - 1 ? demandChange(monthReading, now) : [];
    monthReading = now;
  }
  let newsRead = false;
  function forgetNews() {
    dayReading = monthReading = settledDay = null;
    settledMonth = [];
    newsRead = false;
    cityNews.close();
  }
  function refreshNews() {
    newsButton.hidden = !founded || comparison;
    if (newsButton.hidden) return cityNews.close();
    toolNames.clear();
    for (const row of readCatalog(core)) if (row.kind < 6 && !row.lock) toolNames.set(row.tool, row.name);
    const items = readAttention(core), { people, money, events } = readNews(core);
    const now = cityReading();
    dayReading ??= now;
    monthReading ??= now;
    if (newsRead && newlyUrgent(cityNews.items, items).length) sound.play('warn');
    newsRead = true;
    const changes = [];
    if (settledDay?.date === now.date) changes.push(['Since yesterday', settledDay.text]);
    if (people) changes.push(['People last month', peopleLine(people)]);
    if (money) changes.push(['Money last month', moneyLine(money)]);
    if (settledMonth.length) changes.push(['Demand', settledMonth.join(' ')]);
    if (!changes.length) changes.push(['First day', 'Changes show here after each day and month.']);
    cityNews.update(items, changes, events.slice(0, 4));
  }

  // The road and canal mode bar: how the next segment is placed, with Upgrade and Advanced for streets.
  const chainModes = {
    straight: ['Straight', 'Each click builds a straight segment, snapped to the grid lines and diagonals. Hold Shift for any angle.'],
    curve: ['Curve', 'Click a bend point, then the end: the segment sweeps through the bend.'],
    freeform: ['Freeform', 'Click the end: the segment curves on smoothly from the last one.'],
    upgrade: ['Upgrade', 'Click a street, then click or drag farther along it to change it to this type.'],
  };
  const advancedModes = { block: ['Block', 2], grid: ['Grid', 3] };
  function modeBar() {
    const bar = document.createElement('div');
    bar.className = 'route-tabs mode-bar';
    bar.id = 'plan-modes';
    const names = selected.tool === 127 ? ['straight', 'curve', 'freeform'] : Object.keys(chainModes);
    for (const name of names) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.chainMode = name;
      button.textContent = chainModes[name][0];
      button.title = `${chainModes[name][1]} [V] next mode.`;
      button.setAttribute('aria-pressed', String(chainMode === name));
      button.addEventListener('click', () => setChainMode(name));
      bar.append(button);
    }
    if (selected.tool !== 127) {
      const advanced = document.createElement('select');
      advanced.id = 'plan-advanced';
      advanced.title = 'Lay out a block or a street grid';
      advanced.append(new Option('Advanced ▾', ''), ...Object.entries(advancedModes).map(([key, [label]]) => new Option(label, key)));
      advanced.value = advancedModes[chainMode] ? chainMode : '';
      advanced.addEventListener('change', () => setChainMode(advanced.value || 'straight'));
      bar.append(advanced);
      if (mode === 3) stepper('spacing', 'parcels', 2, 16, spacing, value => { spacing = value; });
    }
    return bar;
  }
  function setChainMode(name) {
    chainMode = name;
    mode = name === 'upgrade' ? 4 : advancedModes[name]?.[1] ?? 0;
    // A road under way carries on when only the shape of its next segment changes.
    if (chainModes[name] && name !== 'upgrade') chain.setMode(name);
    else chain.cancel();
    chainReport = null;
    tappedLot = -1;
    clearDraft();
    showHint(name);
    showPlanOptions();
    updatePlanActions();
    updateCursorLabel();
    planOptions.querySelector(`[data-chain-mode="${name}"]`)?.focus({ preventScroll: true });
    queuePreview(hovered);
  }
  function nextChainMode() {
    const names = Object.keys(chainModes).filter(name => name !== 'upgrade' || selected.tool !== 127);
    setChainMode(names[(names.indexOf(chainMode) + 1) % names.length]);
  }
  // The first time a mode is chosen, say how it places a segment.
  function showHint(name) {
    let seen = {};
    try { seen = JSON.parse(localStorage.getItem('ur.toolHints') || '{}'); } catch {}
    if (seen[name]) return;
    status.textContent = chainModes[name]?.[1] ?? '';
    seen[name] = 1;
    try { localStorage.setItem('ur.toolHints', JSON.stringify(seen)); } catch {}
  }
  function chainRequest(plan, commit) {
    const lots = commit ? [...plan.pins, plan.target] : plan.pins;
    return { tool: selected.tool, anchor: plan.pins[0], target: plan.target, mode: plan.mode, spacing, rise, spot: 0,
      flags: 0, points: lots.map(lot => ({ lot, flip: false })) };
  }
  // A plan for the parcel a street or canal would start on. A route always includes its start, so one refused here is refused.
  function startPlan(lot) {
    // A canal can start in open sea, and only land is asked about.
    if (waterTool && !(waterCells && waterCell(waterCells, lot).land)) return null;
    return makePlan(chainRequest({ pins: [lot], target: lot, mode: 0 }, 0), 0);
  }
  // A click that can't build: show why and shake the label.
  function refuse() {
    sound.play('refuse');
    updateCursorLabel();
    if (cursorLabel.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    cursorLabel.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }],
      { duration: 110, iterations: 2 });
  }
  function chainClick(lot, shift, touch = false) {
    if (chain.state === 'idle') {
      hovered = lot;
      startReport = startPlan(lot);
      if (startReport && !startReport.valid) {
        refusedLot = lot;
        showPlan(startReport);
        refuse();
        draw(lot);
        return;
      }
    }
    const step = chain.click(lot, { shift, touch });
    tappedLot = step.action === 'preview' ? lot : -1;
    if (step.action === 'build') buildSegment(step.plan);
    else if (step.action === 'end') cancelChain();
    else {
      updatePlanActions();
      queuePreview(lot);
    }
  }
  function buildSegment(plan) {
    try {
      const report = makePlan(chainRequest(plan, 1), 1);
      if (!report) return;
      if (!report.committed) {
        chainReport = report;
        showPlan(report);
        refuse();
        return;
      }
      sound.play(selected.icon === 'clear' ? 'clear' : 'build');
      chain.built(report.end >= 0 ? report.end : plan.target, { metres: report.tileCount * 8, cost: report.cost });
      tappedLot = -1;
      chainReport = null;
      showGhost(null);
      refreshToolbar();
      status.textContent = report.explanation || `${selected.name} built.`;
      updatePlanActions();
      rebuildScene();
      queuePreview(hovered);
    } catch (error) {
      stopSimulation(error);
    }
  }
  function cancelChain() {
    chain.cancel();
    chainReport = null;
    showGhost(null);
    tappedLot = -1;
    clearDraft();
    updateCursorLabel();
    draw(hovered);
  }
  // The planned segment as a see-through ghost of what it builds (ur_plan_ghost per parcel); a refused
  // segment keeps the red parcel marks instead. Without a ghost-capable renderer the marks stay.
  const ghostSlot = 30000;
  function showGhost(report) {
    const draw = render.desktop.ghost;
    if (!draw) return;
    if (!report?.valid || !report.changed || !ghosted()) {
      draw(new Uint32Array(0), null);
      return;
    }
    const pieces = [];
    for (let lot = 0; lot < report.tiles.length; lot++) {
      if (!report.tiles[lot]) continue;
      const count = core.ur_plan_ghost(lot);
      if (!count) continue;
      const words = new Uint32Array(core.memory.buffer, core.ur_scene_ptr(), count * 8).slice();
      for (let i = 7; i < words.length; i += 8) words[i] = ghostSlot;
      pieces.push(words);
    }
    core.ur_plan_ghost_done();
    draw(joinWords(pieces), report.tiles);
  }
  // Chained roads and canals, and the crossing tools, show their plan as a ghost.
  const ghosted = () => chaining() || selected?.kind === 2;
  // The parcel marks a plan shows: a ghosted segment needs none.
  function planMarks() {
    // The terrain layer colours a grading plan; only a refusal needs marks.
    if (earthwork && preview?.valid) return null;
    return ghosted() && render.desktop.ghost && preview?.valid ? null : preview;
  }
  // What a drag does depends on the tool, so the cursor and the hint line follow it.
  function updateMapHints() {
    canvas.dataset.cursor = buildingTool() ? 'build' : 'look';
    cameraHint.textContent = `${buildingTool() ? 'Right-drag to pan' : 'Drag to pan'} · Middle-drag to orbit · Wheel to zoom · Space pause · ? controls`;
  }
  // Where a street or crossing can start, or the crossing's span, beside the cursor.
  function streetLabel() {
    if (!founded || hovered < 0 || mapDrag || pendingCut) return null;
    // A finger has nothing to hover, so only a refused tap speaks.
    if (touching && !pins.length && startReport?.valid !== 0) return null;
    const road = () => snapshot().parcels[hovered * 3 + 1];
    if (selected?.kind === 2 && pins.length < 2) {
      const report = pins.length && preview?.target === hovered ? preview : null;
      if (pins.length && hovered === pins[0].lot) return null;
      const text = crossingLabel(report, road(), pins.length > 0);
      return text && { text, invalid: pins.length ? !report.valid : ![1, 2].includes(road()) };
    }
    if (!chaining() || waterTool || chain.state !== 'idle' || startReport?.target !== hovered) return null;
    const text = startLabel(selected.tool, startReport, road());
    return text && { text, invalid: !startReport.valid };
  }
  // Length, cost and slope (a road's steepest step, a canal's most earth moved) beside the cursor.
  const zoning = () => founded && selected?.kind < 6 && isZoneTool(selected.tool);
  function updateCursorLabel() {
    const roadLabel = streetLabel();
    const site = !founded && hovered >= 0 && landing(hovered) && !mapDrag;
    const report = chaining() && chain.state === 'chaining' ? chainReport : null;
    const terrain = earthwork && hovered >= 0 && !mapDrag && !(touching && !pointer);
    const water = waterTool && waterCells && !report && hovered >= 0 && !mapDrag && !(touching && !pointer);
    const zone = zoning() && hovered >= 0 && preview?.target === hovered && !mapDrag && !(touching && !pointer);
    cursorLabel.hidden = !report && !site && !terrain && !water && !zone && !roadLabel;
    if (cursorLabel.hidden) return;
    if (roadLabel) {
      cursorLabel.dataset.invalid = String(roadLabel.invalid);
      cursorLabel.textContent = roadLabel.text;
      placeCursorLabel();
      return;
    }
    if (site) {
      cursorLabel.dataset.invalid = 'false';
      cursorLabel.textContent = 'Found your harbour here';
      placeCursorLabel();
      return;
    }
    if (terrain) {
      const dragged = Boolean(pointer) && pointer.start !== hovered;
      const current = preview?.heights && preview.target === hovered ? preview : null;
      // Before a drag, Level and Ramp show the height they would start from, and a click changes nothing.
      const atStart = !dragged && ['level', 'ramp'].includes(earthwork);
      const heights = heightsNow();
      cursorLabel.dataset.invalid = String(Boolean(current && !atStart && !current.valid));
      const plan = current && !atStart && (current.changed || !current.valid || dragged);
      const change = plan && current.valid && current.changed;
      cursorLabel.textContent = [dragged || change ? '' : heightLabel(heights[hovered]), plan ? planLabel(current, heights, earthwork) : '',
        plan ? planNote(lava, lavaPlan) : '']
        .filter(Boolean).join(' · ');
      cursorLabel.hidden = !cursorLabel.textContent;
      placeCursorLabel();
      return;
    }
    if (zone) {
      cursorLabel.dataset.invalid = String(!preview.valid);
      cursorLabel.textContent = zoneLabel(preview);
      placeCursorLabel();
      return;
    }
    if (water) {
      const current = chaining() ? startReport : preview;
      const plan = current?.target === hovered && (chaining() ? !current.valid : current.changed || !current.valid) ? current : null;
      const dragged = Boolean(pointer) && pointer.start !== hovered;
      cursorLabel.dataset.invalid = String(Boolean(plan && !plan.valid));
      const parts = [dragged ? '' : waterLabel(waterTool, waterCell(waterCells, hovered)), plan ? waterPlanLabel(waterTool, plan, waterCells) : ''];
      cursorLabel.textContent = [...new Set(parts.filter(Boolean))].join(' · ');
      cursorLabel.hidden = !cursorLabel.textContent;
      placeCursorLabel();
      return;
    }
    const atEnd = report.target === chain.end && !chain.bending;
    cursorLabel.dataset.invalid = String(!report.valid && !atEnd);
    cursorLabel.textContent = segmentLabel(selected.tool, report, { atEnd, levels: levelName });
    placeCursorLabel();
  }
  // Beside the cursor, and on its other side near the right and bottom edges.
  function placeCursorLabel() {
    const { offsetWidth: w, offsetHeight: h } = cursorLabel;
    const screen = screenSize(), left = hudPixels(cursorX), top = hudPixels(cursorY);
    const x = left + 18 + w <= screen.width ? left + 18 : left - 18 - w;
    const y = top + 18 + h <= screen.height ? top + 18 : top - 18 - h;
    cursorLabel.style.left = `${Math.max(0, x)}px`;
    cursorLabel.style.top = `${Math.max(0, y)}px`;
  }

  function chooseTool(card, retainPins = false) {
    const previousPins = retainPins && selected?.kind === 2 ? pins : [];
    selected = card;
    // The plan panel opens where the news is.
    if (buildingTool()) cityNews.close();
    if (card) closeInspection();
    earthwork = card?.kind === 1 ? earthworkOf(card.tool) : null;
    waterTool = isFloodMap(card) || (card?.kind < 6 && waterFamily(card.tool)) ? card.tool : 0;
    waterCells = null;
    stopPumps = false;
    mode = 0;
    chainMode = 'straight';
    chain = createChain();
    chainReport = null;
    startReport = null;
    tappedLot = -1;
    spacing = 4;
    rise = card?.rise ?? 0;
    spot = 0;
    flip = false;
    follow = false;
    waypoints = false;
    clearDraft();
    pins = previousPins;
    layerColors = null;
    const cutawayCard = card?.group === 7 && card.tool === tunnelLayer;
    setCutaway(cutawayCard || (tunnelCutaway && (card?.kind === 2 || card?.tool === 54)));
    layerLegend.hidden = !tunnelCutaway;
    if (cardLayer(card) && !cutawayCard) showLayer(card);
    else hideNetwork();
    refreshTerrain();
    if (waterTool) readWater();
    else refreshWater();
    updateCursorLabel();
    showPlanOptions();
    updatePlanActions();
    updateStarterTools();
    updateMapHints();
    details.refresh();
    utilityInspector.refresh();
    draw(hovered);
    queuePreview(hovered);
  }

  function planRequest({ anchor, target, path = pins }) {
    const points = selected.kind === 4 ? path.slice(1) : path;
    return {
      tool: selected.tool, anchor, target, mode: earthwork ? earthworks[earthwork].mode : waterTool && !chaining() ? waterMode(waterTool, stopPumps) : selected.kind === 3 ? mode : 0,
      spacing, rise: !earthwork ? rise : earthworks[earthwork].height ? earthHeight : earthAmount, spot, flags: Number(flip) | (Number(follow) << 1) | (Number(bypassSnap) << 2),
      points: points.map(point => ({ ...point })),
    };
  }

  function makePlan(request, commit) {
    if (!commands.plan(request, commit)) return null;
    const [valid, changed, committed, cost, blocked, upkeep, rise, tileCount, end, exposed] = new Int32Array(core.memory.buffer, core.ur_plan_result(), 10);
    const explanation = readString(core, core.ur_plan_message());
    const tiles = new Uint8Array(core.memory.buffer, core.ur_plan_tiles(), width * depth).slice();
    const impacts = readString(core, core.ur_plan_impacts());
    const clearance = readString(core, core.ur_plan_clearance());
    const profile = core.ur_plan_profile();
    const samples = profile ? new Float32Array(core.memory.buffer, profile, 46 * 3).slice() : null;
    const heights = earthwork || waterTool ? new Int16Array(core.memory.buffer, core.ur_plan_heights(), width * depth).slice() : null;
    return { start: request.anchor, target: request.target, heights, exposed, valid, changed, committed, cost, blocked, upkeep, rise, tileCount, end, explanation, tiles, impacts, clearance, samples };
  }

  function showPlanDetails(report) {
    for (const [element, value] of [[planImpacts, report?.impacts], [planClearance, report?.clearance]]) {
      if (element.textContent !== (value ?? '')) element.textContent = value ?? '';
      element.hidden = !value;
    }
    const samples = report?.samples;
    planProfile.hidden = !samples;
    if (!samples) return;
    const ctx = planProfile.getContext('2d');
    ctx.clearRect(0, 0, planProfile.width, planProfile.height);
    for (let i = 0; i < samples.length; i += 3) {
      const x = i / 3 * 8.6;
      const ground = samples[i], deck = samples[i + 1];
      ctx.fillStyle = samples[i + 2] > 0 ? 'rgb(20% 37% 34% / .93)' : 'rgb(15% 42% 57% / .93)';
      ctx.fillRect(x, ground, 8.8, 47 - ground);
      ctx.fillStyle = 'rgb(55% 95% 86%)';
      ctx.fillRect(x, deck, 8.8, 2);
    }
  }

  function showPlan(report) {
    preview = report;
    planLava(report);
    updatePlanActions();
    showPlanDetails(report);
    refreshTerrain();
    refreshWater();
    if (earthwork || waterTool || zoning()) updateCursorLabel();
    if (!report) {
      message(instructions());
      return;
    }
    if (chaining()) {
      message(chainSummary(chain.total, report, instructions()), !report.valid);
      return;
    }
    if (earthwork || waterTool) {
      // The price and heights are beside the cursor; the panel keeps the help unless the plan is refused.
      message(report.valid ? instructions() : report.explanation, !report.valid);
      return;
    }
    const price = report.cost > 0 ? `$${report.cost.toLocaleString()}` : '';
    const monthly = report.upkeep !== 0 ? `$${report.upkeep.toLocaleString()}/mo change` : '';
    message(report.explanation || [price, monthly].filter(Boolean).join(' · ') || instructions(), !report.valid);
  }

  function finishPlan(input, commit = 1) {
    try {
      const request = commit === 2 ? input : planRequest(input);
      const before = earthwork ? heightsNow() : null;
      const report = makePlan(request, commit);
      if (!report) return;
      if (report.committed) {
        sound.play(selected.icon === 'clear' ? 'clear' : 'build');
        const name = selected.name;
        // Say what was graded, from the heights before the plan was built.
        const graded = earthwork ? `${name}: ${planLabel({ ...report, explanation: '' }, before, earthwork)}.` : '';
        const last = pins.at(-1);
        showPlan(report);
        clearDraft();
        if (selected.kind === 3 && (mode === 5 || mode === 6) && last) pins = [last];
        refreshToolbar();
        status.textContent = graded || report.explanation || `${name} built.`;
        // The label quotes the next job from here; a finger leaves nothing hovering.
        if (earthwork || waterTool) {
          if (touching) hovered = -1;
          updateCursorLabel();
          queuePreview(hovered);
        }
        updatePlanActions();
        rebuildScene();
      } else {
        if (commit === 1 && report.valid && report.changed && report.explanation && [19, 27].includes(selected.tool)) {
          pendingCut = request;
        } else if (commit && !report.valid) sound.play('refuse');
        showPlan(report);
        updatePlanActions();
      }
      draw(hovered);
    } catch (error) {
      stopSimulation(error);
    }
  }

  function commitPins() {
    if (!selected || !guided() || !enoughPins() || pendingCut) return;
    finishPlan({ anchor: pins[0].lot, target: -1 });
  }

  function removePin() {
    if (!pins.length || pendingCut || pointer) return;
    pins.pop();
    updatePlanActions();
    queuePreview(hovered);
  }

  function queuePreview(lot) {
    if (failed || !selected || selected.kind >= 6 || pendingCut) return;
    previewRequest = lot;
    if (previewTimer) return;
    previewTimer = setTimeout(() => {
      previewTimer = 0;
      if (previewRequest === null || pendingCut || failed || settling || !selected || selected.kind >= 6) return;
      const target = previewRequest;
      previewRequest = null;
      try {
        if (chaining()) {
          const plan = target >= 0 ? chain.hover(target, { shift: bypassSnap }) : null;
          chainReport = plan ? makePlan(chainRequest(plan, 0), 0) : null;
          // Before the chain starts, ask whether the parcel under the cursor can be built on, and why not.
          startReport = !plan && target >= 0 ? startPlan(target) : null;
          // The panel keeps the reason for a refused click until the cursor moves on.
          if (target !== refusedLot) refusedLot = -1;
          showPlan(chainReport ?? (startReport && refusedLot >= 0 ? startReport : null));
          showGhost(chainReport ?? startReport);
          updateCursorLabel();
          draw(hovered);
          return;
        }
        let request = null;
        if (pointer && (dragging() || freeform() || layout()) && target >= 0) {
          const path = pointer.stroke.length ? pointer.stroke : layout() && !pins.length ?
            [{ lot: pointer.start, flip }, { lot: target, flip }] : pins;
          request = { anchor: pointer.start, target, path };
        } else if (guided() && pins.length) {
          request = { anchor: pins[0].lot, target: pins.length >= pinLimit() ? -1 : target };
        } else if (!guided() && target >= 0) {
          request = { anchor: target, target };
        }
        if ((!request || request.target < 0) && guided() && !enoughPins()) request = null;
        const report = request ? makePlan(planRequest(request), 0) : null;
        showPlan(report);
        showGhost(report);
        if (selected.kind === 2) updateCursorLabel();
        draw(hovered);
      } catch (error) {
        stopSimulation(error);
      }
    }, 60);
  }

  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    const u = (event.clientX - rect.left) / rect.width;
    const v = (event.clientY - rect.top) / rect.height;
    if (comparison || u < 0 || u >= 1 || v < 0 || v >= 1) return -1;
    // While a scene is rebuilt the last one stays drawn, so its parcels can still be picked.
    if (!sceneDrawn || isMapLoading()) return -1;
    const aspect = rect.width / rect.height;
    const lot = render.desktop.pick(u, v, camera, aspect);
    if (lot >= 0) return lot;
    // Shallow shoreline and water use the sea surface for picking.
    const [rawX, rawZ] = parcelRay(camera, u, v, aspect);
    const x = Math.floor(rawX), z = Math.floor(rawZ);
    if (x < 0 || x >= width || z < 0 || z >= depth) return -1;
    const water = z * width + x;
    const pickable = founded ? snapshot().parcels[water * 3] <= 12 : landing(water);
    return pickable ? water : -1;
  }

  function addPin(lot) {
    const existing = pins.findIndex(pin => pin.lot === lot);
    if (existing >= 0) return;
    const point = { lot, flip };
    if (pins.length >= pinLimit()) {
      if (pinLimit() < maxPins) pins[pins.length - 1] = point;
    } else pins.push(point);
  }

  // [view] is the camera the event happened under; a held click can run after the camera has moved.
  function pointAt(event, lot = pick(event), movingPin = pointer?.pin, view = camera) {
    if (event.shiftKey !== bypassSnap) {
      bypassSnap = event.shiftKey;
      queuePreview(lot);
    }
    if (lot < 0 || !guided() || selected?.kind === 4 || pendingCut) return lot;
    const straight = selected.kind === 3 && mode === 5;
    const from = (straight && movingPin !== 0 ? pins[0] : pins.at(-1))?.lot ?? -1;
    const aligned = straight ? straightParcel(from, lot) : lot;
    if (!snap || bypassSnap) return aligned;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    const match = core.ur_scene_road_snap(aligned, from, rect.width, rect.height,
      view.cx, view.cz, view.zoom, view.yaw, x, y, Number(straight));
    return match < 0 ? aligned : match;
  }

  function straightParcel(from, to) {
    if (from < 0) return to;
    const fx = from % width, fz = Math.floor(from / width);
    const tx = to % width, tz = Math.floor(to / width);
    return Math.abs(tx - fx) >= Math.abs(tz - fz) ? fz * width + tx : tz * width + fx;
  }

  // A right click steps back: it stops a road, then removes a pin, then puts the tool away.
  function stepBack() {
    if (chaining() && chain.state === 'chaining') cancelChain();
    else if (guided() && pins.length && !pendingCut) removePin();
    else if (buildingTool() && !pendingCut) toolbar.clear();
  }
  // Right- and middle-button drags, and left drags with no building tool, move the camera.
  // A press only becomes a drag once it has moved, so clicks still pick parcels.
  let mapDrag = null, rightPressed = false, touching = false;
  const dragSlack = 5;
  function beginMapDrag(event) {
    mapDrag = { id: event.pointerId, button: event.button, x: event.clientX, y: event.clientY, moved: false };
    canvas.setPointerCapture(event.pointerId);
  }
  function moveMapDrag(event) {
    if (mapDrag?.id !== event.pointerId) return false;
    if (!mapDrag.moved) {
      if (Math.hypot(event.clientX - mapDrag.x, event.clientY - mapDrag.y) < dragSlack) return mapDrag.button !== 0;
      mapDrag.moved = true;
      if (mapDrag.button === 0) cancelPointer();
      canvas.dataset.dragging = 'true';
    }
    if (mapDrag.button === 1) {
      camera.yaw += (event.clientX - mapDrag.x) * 0.006;
      redrawCamera();
    } else moveMap({ x: mapDrag.x, y: mapDrag.y, spread: 0 }, { x: event.clientX, y: event.clientY, spread: 0 });
    mapDrag.x = event.clientX;
    mapDrag.y = event.clientY;
    updateCursorLabel();
    return true;
  }
  // True when the button that was let go had been dragging the map.
  function endMapDrag(event) {
    if (mapDrag?.id !== event.pointerId || (event.type === 'pointerup' && event.button !== mapDrag.button)) return false;
    const { moved } = mapDrag;
    mapDrag = null;
    delete canvas.dataset.dragging;
    return moved;
  }
  canvas.addEventListener('contextmenu', event => {
    if (comparison) return;
    event.preventDefault();
    // A right button acts when it is let go, once it is known not to be a drag.
    if (rightPressed) return;
    dayGate.run(stepBack);
  });

  const touches = new Map();
  let panning = false;

  function touchCentre() {
    const [first, second] = touches.values();
    if (!second) return { x: first.x, y: first.y, spread: 0 };
    return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2,
      spread: Math.hypot(first.x - second.x, first.y - second.y) };
  }

  function cancelPointer() {
    if (!pointer) return;
    if (pins[pointer.pin]) pins[pointer.pin].lot = pointer.start;
    pointer = null;
    queuePreview(-1);
  }

  function moveTouch(event) {
    const contact = touches.get(event.pointerId);
    if (!contact) return true;
    const previous = touchCentre();
    contact.x = event.clientX;
    contact.y = event.clientY;
    const current = touchCentre();
    if (panning) {
      moveMap(previous, current);
      return true;
    }
    if (pointer?.pin >= 0 || (pointer && (dragging() || layout() || freeform()))) return false;
    if (Math.hypot(contact.x - contact.start.x, contact.y - contact.start.y) < 8) return true;
    cancelPointer();
    panning = true;
    moveMap(contact.start, current);
    return true;
  }

  function endTouch(event) {
    if (event.pointerType !== 'touch') return false;
    const preventPlacement = panning || !touches.has(event.pointerId);
    touches.delete(event.pointerId);
    if (touches.size === 0) panning = false;
    return preventPlacement;
  }

  canvas.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' && moveTouch(event)) return;
    if (moveMapDrag(event)) return;
    touching = event.pointerType === 'touch';
    cursorX = event.clientX;
    cursorY = event.clientY;
    if (!cursorLabel.hidden) updateCursorLabel();
    const lot = pointAt(event);
    if (lot === hovered) return;
    hovered = lot;
    parcel.textContent = lot < 0 ? '' : `Parcel ${lot % width}, ${Math.floor(lot / width)}`;
    if (!founded || earthwork || waterTool || zoning() || chaining() || selected?.kind === 2) updateCursorLabel();
    if (pointer && pointer.id === event.pointerId && lot >= 0) {
      if (pointer.pin >= 0 && !pendingCut) pins[pointer.pin].lot = lot;
      const last = pointer.stroke.at(-1);
      if (last && last.lot !== lot && pointer.stroke.length < maxPins) pointer.stroke.push({ lot, flip });
    }
    queuePreview(lot);
    draw(lot);
  });

  canvas.addEventListener('pointerleave', () => {
    if (pointer || mapDrag) return;
    hovered = -1;
    parcel.textContent = '';
    if (!founded || earthwork || waterTool || zoning() || chaining() || selected?.kind === 2) updateCursorLabel();
    queuePreview(-1);
    draw();
  });

  canvas.addEventListener('pointerdown', event => {
    rightPressed = event.button === 2;
    touching = event.pointerType === 'touch';
    if (failed || loading || saving || comparison) return;
    if (event.pointerType !== 'touch' && !pointer && !mapDrag &&
        (event.button === 1 || event.button === 2 || (event.button === 0 && !buildingTool()))) {
      beginMapDrag(event);
      if (event.button !== 0) {
        event.preventDefault();
        canvas.focus({ preventScroll: true });
        return;
      }
    }
    if (event.button !== 0 || pendingCut) return;
    if (event.pointerType === 'touch') {
      const x = event.clientX, y = event.clientY;
      touches.set(event.pointerId, { x, y, start: { x, y, spread: 0 } });
      canvas.setPointerCapture(event.pointerId);
      if (touches.size > 1) {
        cancelPointer();
        panning = true;
      }
      if (panning) return;
    }
    if (pointer) return;
    if (chaining()) {
      const lot = pick(event);
      if (lot < 0) return;
      pointer = { id: event.pointerId, start: lot, pin: -1, stroke: [], chain: true };
      if (event.pointerType !== 'touch') {
        canvas.setPointerCapture(event.pointerId);
        canvas.focus({ preventScroll: true });
      }
      return;
    }
    const raw = pick(event);
    const pin = guided() && !freeform() ? pins.findIndex(point => point.lot === raw) : -1;
    const lot = pin >= 0 ? raw : pointAt(event, raw, pin);
    if (lot < 0) return;
    const stroke = freeform() || selected?.tool === 53 ? [{ lot, flip }] : [];
    pointer = { id: event.pointerId, start: lot, pin, stroke };
    if (event.pointerType !== 'touch') {
      canvas.setPointerCapture(event.pointerId);
      canvas.focus({ preventScroll: true });
    }
    queuePreview(lot);
  });

  canvas.addEventListener('pointerup', event => {
    if (endTouch(event)) return;
    const button = mapDrag?.button, dragged = endMapDrag(event);
    if (dragged) return;
    if (event.button === 2 && button === 2) dayGate.run(stepBack);
    if (event.button !== 0 || pointer?.id !== event.pointerId) return;
    const active = pointer;
    const lot = pick(event);
    const view = { ...camera };
    pointer = null;
    dayGate.run(() => releasePointer(event, active, lot, view));
  });

  function releasePointer(event, active, picked, view) {
    if (failed || loading || saving) return;
    const lot = pointAt(event, picked, active.pin, view);
    if (lot < 0 || pendingCut) {
      queuePreview(-1);
      return;
    }
    if (!founded) {
      if (lot === active.start) foundHarbour(lot);
      return;
    }
    if (!buildingTool()) {
      if (lot === active.start) {
        try {
          const free = !details.isOpen() && !pickingDetails;
          if (free && citizenPanel.pick(event.clientX, event.clientY)) {
            closeInspection();
            truckPopup.close();
          } else if (free && utilityLayer()) {
            truckPopup.close();
            citizenPanel.close();
            closeInspection();
            const rect = canvas.getBoundingClientRect();
            const badge = core.ur_utility_badge_pick(rect.width, rect.height, camera.cx, camera.cz, camera.zoom, camera.yaw,
              event.clientX - rect.left, event.clientY - rect.top, utilityLayer(), farUtilities() ? 1 : 0);
            utilityInspector.open(badge >= 0 ? badge : lot);
          } else if (free && truckPopup.hit(event.clientX, event.clientY)) {
            closeInspection();
            citizenPanel.close();
            truckPopup.show();
          } else if (details.isOpen() || pickingDetails) {
            if (core.ur_details_pick(lot, activeLayer()) && pickingDetails) showDetails();
            details.refresh();
          } else {
            truckPopup.close();
            citizenPanel.close();
            refreshInspection(lot);
          }
          draw(lot);
        } catch (error) {
          stopSimulation(error);
        }
      }
      return;
    }
    if (selected.kind >= 6) return;
    if (active.chain) {
      chainClick(lot, event.shiftKey, event.pointerType === 'touch');
      return;
    }
    if (active.stroke.length && active.stroke.at(-1).lot !== lot) {
      const end = { lot, flip };
      if (active.stroke.length < maxPins) active.stroke.push(end);
      else active.stroke[active.stroke.length - 1] = end;
    }
    if (guided()) {
      if (freeform()) pins = active.stroke;
      else if (layout() && !pins.length && lot !== active.start) pins = [{ lot: active.start, flip }, { lot, flip }];
      else if (active.pin >= 0) pins[active.pin].lot = lot;
      else addPin(lot);
      updatePlanActions();
      queuePreview(lot);
    } else if (earthwork === 'height' && event.shiftKey && lot === active.start) {
      // Shift-click copies the parcel's height.
      const height = snapshot().parcels[lot * 3];
      if (height > 0) earthHeight = Math.min(44, Math.max(1, Math.round(height / 4)));
      showPlanOptions();
      queuePreview(lot);
    } else if (dragging() || lot === active.start) {
      finishPlan({ anchor: dragging() ? active.start : lot, target: lot, path: active.stroke });
    }
  }

  function cancelContact(event) {
    endTouch(event);
    endMapDrag(event);
    if (pointer?.id === event.pointerId) cancelPointer();
  }
  canvas.addEventListener('pointercancel', cancelContact);
  canvas.addEventListener('lostpointercapture', cancelContact);

  const pickPrompt = 'Tap a parcel on the map.';
  function updateDetailsButton() {
    const visible = details.isOpen();
    detailsButton.setAttribute('aria-expanded', String(visible));
    detailsButton.setAttribute('aria-label', visible ? 'Hide details' : 'Show details');
    detailsButton.textContent = visible ? 'Hide details −' : 'Show details +';
  }

  function closeDetails() {
    pickingDetails = false;
    if (status.textContent === pickPrompt) status.textContent = '';
    details.hide();
    updateDetailsButton();
  }

  function showDetails(tab) {
    if (detailsButton.disabled) return;
    if (tab !== undefined && !core.ur_details_select(tab)) return;
    if (pickingDetails) {
      pickingDetails = false;
      if (status.textContent === pickPrompt) status.textContent = '';
    }
    closeInspection();
    if (buildingTool()) toolbar.clear();
    details.show();
    details.refresh();
    updateDetailsButton();
    draw(hovered);
  }

  function beginDetailsPick() {
    if (!founded || detailsButton.disabled) return;
    if (buildingTool()) toolbar.clear();
    details.hide();
    pickingDetails = true;
    updateDetailsButton();
    status.textContent = pickPrompt;
    draw();
  }

  function focusDetailsLot(lot) {
    const col = lot % width + 0.5;
    const row = Math.floor(lot / width) + 0.5;
    camera.cx = col * 8;
    camera.cz = row * 8;
    redrawCamera();
  }

  function clickDetails(w, h, mx, my) {
    if (detailsButton.disabled) return;
    try {
      if (!core.ur_details_click(w, h, mx, my)) return;
      const [committed, lot, layer, tool, close] =
        new Int32Array(core.memory.buffer, core.ur_details_result(), 5);
      const notice = readString(core, core.ur_details_message());
      if (committed) {
        refreshToolbar();
        rebuildScene(false, false, true);
      }
      if (tool === 0) toolbar.clear();
      if (layer >= 0) toolbar.activate(layer, 7);
      if (tool > 0) toolbar.activate(tool);
      if (close) closeDetails();
      if (lot >= 0) focusDetailsLot(lot);
      if (notice) status.textContent = notice;
      draw(hovered);
    } catch (error) {
      stopSimulation(error);
    }
  }

  const gameMenu = makeGameMenu(document.querySelector('#game-menu'), {
    listSaves: listSavedCities, canSave, create: newRegion, startScenario, save: saveCity, load: loadBrowserCity,
    suggestName: entropy => readString(core, core.ur_suggest_city_name(entropy)),
    seaLevel: () => core.ur_sea_storms(),
    setSea: level => core.ur_set_sea_storms(level),
    regionSeed: () => core.ur_region_seed(),
    lightingAvailable: render.desktop.lightingAvailable,
    setLighting: values => render.desktop.setLighting?.(values),
    commitLighting: values => {
      if (!render.desktop.lightingAvailable?.[6] || !core.ur_set_window_lamps?.(values[6]) || !meshBatches) return;
      if (sceneUpdating) rebuildScene();
      else rebuildScene(true, true);
    },
    changed: () => { lastFrame = undefined; },
    settings: [
      { name: 'Text and panel size', choices: scaleNames, value: scaleChoice(), change: setScale },
      { name: 'Sound volume', choices: volumeNames, value: sound.volume, change(value) {
        sound.setVolume(value);
        sound.unlock();
        sound.play('build');
      } },
    ],
  });
  for (const kind of ['pointerdown', 'keydown']) window.addEventListener(kind, () => sound.unlock(), { capture: true });
  for (const button of speedButtons) {
    button.addEventListener('click', event => {
      setSpeed(Number(button.dataset.speed));
      if (event.detail > 0 && !narrow.matches) canvas.focus({ preventScroll: true });
    });
  }
  starterDismiss.addEventListener('click', () => {
    starterTipsHidden = true;
    starterGuide.hidden = true;
    if (status.textContent === foundedNotice) status.textContent = '';
  });
  document.addEventListener('visibilitychange', () => { lastFrame = undefined; });
  undoButton.addEventListener('click', () => undoCity());
  redoButton.addEventListener('click', () => undoCity(true));
  gameMenuButton.addEventListener('click', () => gameMenu.open());
  detailsButton.addEventListener('click', () => {
    if (details.isOpen()) {
      closeDetails();
      draw(hovered);
    } else {
      showDetails();
    }
  });
  city.addEventListener('click', () => showDetails(13));
  demand.addEventListener('click', () => showDetails(9));
  demand.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopPropagation();
    showDetails(9);
  });
  webMenu.addEventListener('click', () => {
    webActions.hidden = !webActions.hidden;
    webMenu.setAttribute('aria-expanded', String(!webActions.hidden));
  });
  exportButton.addEventListener('click', exportCity);
  loadButton.addEventListener('click', () => cityFile.click());
  cityFile.addEventListener('change', loadCityFile);
  inspectButton.addEventListener('click', () => {
    toolbar.clear();
    canvas.focus({ preventScroll: true });
  });
  function dismissInspection() {
    closeInspection();
    canvas.focus({ preventScroll: true });
    draw(hovered);
  }
  document.querySelector('#inspector-close').addEventListener('click', dismissInspection);
  facilityOperation.addEventListener('click', () => editFacility(facilityAction.toggle));
  staffingDecrease.addEventListener('click', () => editFacility(facilityAction.decrease));
  staffingIncrease.addEventListener('click', () => editFacility(facilityAction.increase));
  planBuild.addEventListener('click', () => (chaining() && tappedLot >= 0 ? chainClick(tappedLot, false, true) : commitPins()));
  planSnap.addEventListener('click', () => {
    snap = !snap;
    updatePlanActions();
    queuePreview(hovered);
  });
  planRemove.addEventListener('click', removePin);
  planConfirm.addEventListener('click', () => {
    if (!pendingCut) return;
    const request = pendingCut;
    pendingCut = null;
    finishPlan(request, 2);
  });
  planCancel.addEventListener('click', () => {
    if (chaining()) cancelChain();
    clearDraft();
    draw(hovered);
  });
  function redrawCamera() {
    hovered = -1;
    parcel.textContent = '';
    if (cutSide() !== requestedCutSide) rebuildScene();
    if (failed || animationFailed) draw();
    else if (inspectedLot >= 0) placeInspection(snapshot().parcels);
  }
  function viewPoint({ x, y }, rect) {
    return { u: (x - rect.left) / rect.width, v: (y - rect.top) / rect.height };
  }
  function moveMap(previous, current) {
    if (failed || loading || saving || gameMenu.isOpen()) return;
    const rect = canvas.getBoundingClientRect();
    const factor = previous.spread >= 8 && current.spread >= 8 ? current.spread / previous.spread : 1;
    dragZoom(camera, viewPoint(previous, rect), viewPoint(current, rect), factor, rect.width / rect.height, bounds);
    redrawCamera();
  }
  function placeUndo() {
    (narrow.matches ? toolDock : desktopActions).append(undoButton, redoButton);
    planBuild.textContent = narrow.matches ? 'Build' : 'Build [Enter]';
    planSnap.textContent = narrow.matches ? 'Snap' : 'Snap [N]';
    if (!planHelp.hidden) planHelp.textContent = instructions();
  }
  narrow.addEventListener('change', placeUndo);
  placeUndo();
  window.addEventListener('resize', () => {
    if (!settling) draw(hovered);
  });
  canvas.addEventListener('wheel', event => {
    if (comparison || event.metaKey) return;
    event.preventDefault();
    if (!event.deltaY || failed || loading) return;
    const rect = canvas.getBoundingClientRect();
    const cursor = viewPoint({ x: event.clientX, y: event.clientY }, rect);
    dragZoom(camera, cursor, cursor, wheelFactor(event), rect.width / rect.height, bounds);
    redrawCamera();
  }, { passive: false });
  document.addEventListener('keydown', event => {
    if (failed || saving || loading || comparison || isMapLoading() || gameMenu.isOpen() || event.altKey || event.defaultPrevented) return;
    if (event.target instanceof HTMLElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName)) return;
    if (detailsHost.contains(event.target) && event.key !== 'Escape') return;
    const action = event.ctrlKey || event.metaKey ? null : cameraAction(event.key);
    // The arrows and Home can scroll a focused panel; the other camera keys work from anywhere.
    if (action && (event.key.length === 1 || !event.target.closest?.('#toolbar, .hud aside, #plan-controls'))) {
      event.preventDefault();
      if (action !== 'reset') heldKeys.press(action, performance.now());
      else {
        Object.assign(camera, initialCamera);
        redrawCamera();
      }
      return;
    }
    if (!settling) {
      pressKey(event);
      return;
    }
    // A focused button still takes its own keys: its click waits in the gate.
    const command = event.ctrlKey || event.metaKey;
    const own = event.target.closest?.('button, [role="button"], a');
    if (command ? !['z', 'y', 's'].includes(event.key.toLowerCase())
      : !(event.key.length === 1 || ['Escape', 'Enter', 'Backspace'].includes(event.key) ||
        (document.activeElement === canvas && (event.key === 'F5' || (event.key === 'Tab' && !event.shiftKey))))) return;
    if (own && [' ', 'Enter'].includes(event.key)) return;
    event.preventDefault();
    if (!event.repeat) dayGate.run(() => pressKey(event));
  });
  document.addEventListener('keyup', event => {
    const action = cameraAction(event.key);
    if (action) heldKeys.release(action, performance.now());
  });
  window.addEventListener('blur', () => heldKeys.clear());

  // Buttons pressed while a day settles act when it is done.
  document.querySelector('.hud').addEventListener('click', event => {
    if (!dayGate.closed) return;
    const target = event.target.closest('button, input, [role="button"], .details-canvas');
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    const { clientX, clientY, detail } = event;
    const key = target.dataset.catalogKey;
    dayGate.run(() => {
      // The toolbar may have been drawn again in the meantime.
      const current = target.isConnected || !key ? target : toolbarPanel.querySelector(`[data-catalog-key="${key}"]`);
      if (!current?.isConnected || current.disabled || saving || loading) return;
      current.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX, clientY, detail }));
    });
  }, true);

  function pressKey(event) {
    if (failed || saving || loading || gameMenu.isOpen()) return;
    const pressed = event.key.toLowerCase(), command = event.ctrlKey || event.metaKey;
    if (pressed === 'z' || (pressed === 'y' && command)) {
      event.preventDefault();
      undoCity(pressed === 'y' || event.shiftKey);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && !event.shiftKey) {
      event.preventDefault();
      if (founded && canSave()) gameMenu.openSaves();
      return;
    }
    if (event.ctrlKey || event.metaKey) return;
    if (event.key === '?') {
      event.preventDefault();
      gameMenu.openControls();
      return;
    }
    const key = event.key.toLowerCase();
    if (key === ' ' && event.target.tagName !== 'BUTTON') {
      event.preventDefault();
      if (!event.repeat) setSpeed(activeSpeed() ? 0 : core.ur_game_speed());
      return;
    }
    if (founded && !event.repeat && Object.hasOwn(policyKeys, event.key)) {
      event.preventDefault();
      changePolicy(...policyKeys[event.key]);
      return;
    }
    // Tab cycles the speed only on the map; anywhere else it keeps moving focus.
    if (event.key === 'Tab' && !event.shiftKey && founded && document.activeElement === canvas) {
      event.preventDefault();
      setSpeed(core.ur_game_paused() ? core.ur_game_speed() : core.ur_game_speed() % 4 + 1);
      return;
    }
    // F5 saves a picture of the map while it has focus; the page still reloads from the browser's own controls.
    if (event.key === 'F5' && !event.shiftKey && document.activeElement === canvas) {
      event.preventDefault();
      screenshotPending = true;
      return;
    }
    if (key === 'v' && chainTool()) {
      event.preventDefault();
      nextChainMode();
      return;
    }
    if (key === 'c' && !newsButton.hidden) {
      event.preventDefault();
      newsButton.click();
      return;
    }
    if (key === 'n' && !planSnap.hidden) {
      event.preventDefault();
      planSnap.click();
      return;
    }
    if (selected?.kind === 4 && (key === 'f' || key === 'g')) {
      const target = document.querySelector(key === 'f' ? '#utility-follow' : '#utility-waypoints');
      if (target && !target.disabled) {
        event.preventDefault();
        target.click();
        return;
      }
    }
    if (event.key.toLowerCase() === 't' && founded) {
      event.preventDefault();
      const active = !tunnelCutaway;
      if (selected?.kind === 6) toolbar.clear();
      setCutaway(active);
      draw();
      return;
    }
    if (/^[1-7]$/.test(event.key) && toolbar.shortcut(Number(event.key))) {
      event.preventDefault();
      return;
    }
    if (event.key === 'Escape' && chaining() && chain.state === 'chaining') {
      event.preventDefault();
      cancelChain();
      return;
    }
    if (event.key === 'Enter' && chaining() && tappedLot >= 0) {
      event.preventDefault();
      chainClick(tappedLot, false, true);
      return;
    }
    if (event.key === 'Escape' && (pins.length || pointer || pendingCut)) {
      event.preventDefault();
      clearDraft();
      draw(hovered);
      return;
    }
    if (event.key === 'Escape' && (details.isOpen() || pickingDetails)) {
      event.preventDefault();
      closeDetails();
      detailsButton.focus({ preventScroll: true });
      draw(hovered);
      return;
    }
    if (event.key === 'Escape' && inspectedLot >= 0) {
      event.preventDefault();
      dismissInspection();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      // Escape steps out: the open tool or layer first, then the menu.
      if (!toolbar.close()) gameMenu.open();
      return;
    }
    if (event.key === 'Backspace' && pins.length && !pendingCut) {
      event.preventDefault();
      removePin();
      return;
    }
    if (event.key === 'Enter' && document.activeElement === canvas && guided()) {
      event.preventDefault();
      commitPins();
      return;
    }
    if (!pendingCut && event.key.toLowerCase() === 'r' && (selected?.kind === 4 || (selected?.kind === 3 && mode === 1))) {
      event.preventDefault();
      const point = pins.find((pin, index) => index > 0 && pin.lot === hovered);
      if (point) point.flip = !point.flip;
      else flip = !flip;
      const checkbox = document.querySelector('#utility-flip');
      if (checkbox) checkbox.checked = flip;
      queuePreview(hovered);
      return;
    }
  }
  const foundingMessage = `${narrow.matches ? 'Tap' : 'Click'} a gold shoreline parcel to found your harbour.`;
  status.textContent = '';
  refreshToolbar();
  updateMapHints();
  if (!await loadMap()) throw new Error(status.textContent || 'Ur could not build the island.');
  if (fresh) {
    params.delete('new');
    history.replaceState(null, '', url);
  }
  if (!demo && !fresh) gameMenu.open(true);
  document.documentElement.dataset.ready = 'true';
  animate(performance.now());
} catch (error) {
  status.textContent = error.message;
  throw error;
}
