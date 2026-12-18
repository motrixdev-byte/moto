// Shared runtime between the MOTRIX editor and the main game.
// No DOM access. Applies saved editor configs to the existing game objects.

export const ID_RE = /^[a-z0-9][a-z0-9_-]{1,23}$/;
export const SLOT_KEYS = ['start', 'idle', 'low', 'mid', 'high', 'cutoff', 'shift', 'stop'];
export const SLOT_LABELS = {
  start: 'Marş', idle: 'Rölanti', low: 'Düşük devir', mid: 'Orta devir',
  high: 'Yüksek devir', cutoff: 'Gaz kesme', shift: 'Vites değiştirme', stop: 'Motor kapatma',
};
export const SOUND_PACKS = ['kawa', 'cbr', 'bmw', 'ktm', 'r1', 'r6', 'mt07', 'mt9'];
export const KEYS = {
  overrides: 'motrix.editor.overrides.v1',
  ids: 'motrix.editor.ids.v1',
  backups: 'motrix.editor.backups.v1',
};
export const DB_NAME = 'motrix-editor-v1';
const VAULT_KEY = new Uint8Array([106,240,243,35,191,162,206,213,192,37,27,235,143,36,64,242,233,21,219,129,63,43,172,224,105,209,216,68,77,52,4,239]);

const configs = new Map();

export function num(value, fallback, min = -Infinity, max = Infinity) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function baseTorque(dyn) {
  if (!dyn) return 50;
  return Math.max(1, Math.round((num(dyn.hp, 50) * 0.7457 * 9549) / Math.max(1, num(dyn.redline, 10000))));
}

export async function decryptIfVault(buffer) {
  const raw = new Uint8Array(buffer);
  if (raw.length < 20 || raw[0] !== 72 || raw[1] !== 67 || raw[2] !== 82 || raw[3] !== 54) return buffer;
  if (!globalThis.crypto?.subtle) throw new Error('HCR6 şifreli model için HTTPS veya localhost gerekir.');
  const key = await crypto.subtle.importKey('raw', VAULT_KEY, 'AES-GCM', false, ['decrypt']);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(4, 16), tagLength: 128 }, key, raw.subarray(16));
}

export function isGlbBuffer(buffer) {
  const raw = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength));
  return raw.length === 4 && raw[0] === 0x67 && raw[1] === 0x6c && raw[2] === 0x54 && raw[3] === 0x46;
}

export function makeBaseConfig(entry) {
  const d = entry.dynamics || {};
  const a = entry.audio || {};
  const base = baseTorque(d);
  return {
    schema: 1,
    id: entry.id,
    meta: {
      id: entry.id, name: entry.name || entry.id, brand: entry.brand || 'MOTRIX',
      model: entry.edition || '', category: entry.type || 'NAKED', price: num(entry.price, 0, 0),
      description: entry.note || '', image: '', model: '', color: entry.color || '#2456d6',
    },
    physics: {
      hp: num(d.hp, 50), redline: num(d.redline, 10000), idle: num(d.idle, 1250),
      torque: num(d.torqueNm, base), top: num(d.top, 200), mass: num(d.mass, 220),
      maxAccel: num(d.maxAccel, 7), gears: (d.shifts || [0,60,90,120,150,180,200]).slice(1, 7),
      torqueCurve: (d.torque || [.6,.75,.88,.97,1,.9,.7]).slice(0, 7),
      throttleResponse: num(d.throttleResponse, 1), engineBrake: num(d.engineBrake, 1),
      frontSuspension: num(d.frontSuspension, 45), rearSuspension: num(d.rearSuspension, 45),
      tyreGrip: num(d.tyreGrip, 1), brakeForce: num(d.brakeForce, 1),
      steeringSensitivity: num(d.steeringSensitivity, 1), centerOfMass: num(d.centerOfMass, 0),
      wheelie: num(d.wheelie, 1), stoppie: num(d.stoppie, 1),
      limiterHz: num(d.limiterHz, 20), launch: num(d.launch, .8),
      accent: d.accent || entry.color || '#2456d6', dial: d.dial || 'round',
    },
    model: { path: '', format: 'glb', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    parts: {},
    audio: {
      profile: { pitch: num(a.pitch, .97), idlePitch: num(a.idlePitch, .96), cutoff: num(a.cutoff, 6000), tone: num(a.tone, 0) },
      pack: a.pack || '', slots: Object.fromEntries(SLOT_KEYS.map(k => [k, { file: '', volume: .85, loop: k === 'idle' }])),
    },
  };
}

export function normalizeConfig(input, baseEntry) {
  const base = baseEntry ? makeBaseConfig(baseEntry) : makeBaseConfig({ id: input?.id || 'yeni', dynamics: {}, audio: {} });
  const cfg = structuredClone(base);
  if (!input || typeof input !== 'object') return cfg;
  const id = typeof input.id === 'string' && ID_RE.test(input.id) ? input.id : base.id;
  cfg.id = id;
  cfg.meta = { ...cfg.meta, ...(input.meta || {}) };
  cfg.meta.id = id;
  cfg.meta.price = num(cfg.meta.price, 0, 0, 999999999);
  for (const key of Object.keys(base.physics)) {
    cfg.physics[key] = input.physics && key in input.physics ? input.physics[key] : cfg.physics[key];
  }
  const p = cfg.physics;
  p.hp = num(p.hp, base.physics.hp, 1, 500); p.redline = num(p.redline, base.physics.redline, 1000, 30000);
  p.idle = num(p.idle, base.physics.idle, 400, 8000); p.torque = num(p.torque, base.physics.torque, 1, 1000);
  p.top = num(p.top, base.physics.top, 20, 500); p.mass = num(p.mass, 220, 50, 600);
  p.maxAccel = num(p.maxAccel, base.physics.maxAccel, .5, 30);
  p.gears = Array.from({ length: 6 }, (_, i) => num(Array.isArray(p.gears) ? p.gears[i] : base.physics.gears[i], base.physics.gears[i], 5, 600));
  p.torqueCurve = Array.from({ length: 7 }, (_, i) => num(Array.isArray(p.torqueCurve) ? p.torqueCurve[i] : base.physics.torqueCurve[i], base.physics.torqueCurve[i], 0, 2));
  for (const key of ['throttleResponse', 'engineBrake', 'tyreGrip', 'brakeForce', 'steeringSensitivity', 'wheelie', 'stoppie']) {
    p[key] = num(p[key], 1, 0, 3);
  }
  p.frontSuspension = num(p.frontSuspension, 45, 5, 200); p.rearSuspension = num(p.rearSuspension, 45, 5, 200);
  p.centerOfMass = num(p.centerOfMass, 0, -.5, .5); p.limiterHz = num(p.limiterHz, 20, 5, 80); p.launch = num(p.launch, .8, 0, 2);
  cfg.model = { ...cfg.model, ...(input.model || {}) };
  const modelDefault = k => k === 'scale' ? 1 : 0;
  for (const k of ['position', 'rotation', 'scale']) {
    cfg.model[k] = Array.from({ length: 3 }, (_, i) => num(Array.isArray(cfg.model[k]) ? cfg.model[k][i] : modelDefault(k), modelDefault(k), k === 'scale' ? .001 : -1000, k === 'scale' ? 10000 : 1000));
  }
  cfg.parts = {};
  for (const [name, part] of Object.entries(input.parts || {})) {
    cfg.parts[name] = {
      position: Array.from({ length: 3 }, (_, i) => num(part?.position?.[i], 0, -100, 100)),
      rotation: Array.from({ length: 3 }, (_, i) => num(part?.rotation?.[i], 0, -3600, 3600)),
      scale: Array.from({ length: 3 }, (_, i) => num(part?.scale?.[i], 1, .001, 100)),
    };
  }
  cfg.audio = { ...cfg.audio, ...(input.audio || {}) };
  cfg.audio.profile = { ...base.audio.profile, ...(input.audio?.profile || {}) };
  for (const k of ['pitch', 'idlePitch', 'cutoff', 'tone']) cfg.audio.profile[k] = num(cfg.audio.profile[k], base.audio.profile[k], k === 'cutoff' ? 500 : -10, k === 'cutoff' ? 20000 : 10);
  const slots = {};
  for (const key of SLOT_KEYS) {
    const s = input.audio?.slots?.[key] || {};
    slots[key] = { file: typeof s.file === 'string' ? s.file : '', volume: num(s.volume, .85, 0, 1), loop: s.loop === true };
  }
  cfg.audio.slots = slots;
  return cfg;
}

export function loadOverrides() {
  try {
    const data = JSON.parse(localStorage.getItem(KEYS.overrides) || '{}');
    return data && typeof data === 'object' ? data : {};
  } catch { return {}; }
}
export function saveOverrides(map) {
  try { localStorage.setItem(KEYS.overrides, JSON.stringify(map)); return true; } catch { return false; }
}
export function customIds() {
  try { const ids = JSON.parse(localStorage.getItem(KEYS.ids) || '[]'); return Array.isArray(ids) ? ids.filter(id => ID_RE.test(id)) : []; }
  catch { return []; }
}
export function saveCustomIds(ids) {
  try { localStorage.setItem(KEYS.ids, JSON.stringify([...new Set(ids)])); } catch {}
}

export function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('models')) db.createObjectStore('models');
      if (!db.objectStoreNames.contains('audio')) db.createObjectStore('audio');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB açılamadı'));
  });
}
export async function idbGet(store, key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}
export async function idbPut(store, key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}
export async function idbDelete(store, key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

let shippedIndex = null;
export async function fetchShippedIndex() {
  if (shippedIndex) return shippedIndex;
  try {
    const res = await fetch(new URL('./bikes/index.json', import.meta.url), { cache: 'no-store' });
    const data = res.ok ? await res.json() : null;
    shippedIndex = Array.isArray(data?.configs) ? data.configs : [];
  } catch { shippedIndex = []; }
  return shippedIndex;
}
export async function fetchShippedConfig(id) {
  try {
    const list = await fetchShippedIndex();
    if (!list.includes(id)) return null;
    const res = await fetch(new URL(`./bikes/${id}/config/${id}.json`, import.meta.url), { cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

export async function hydrateConfigs(ids, baseById = new Map()) {
  const overrides = loadOverrides();
  for (const id of ids) {
    const shipped = await fetchShippedConfig(id);
    const merged = overrides[id] ? normalizeConfig(overrides[id], baseById.get(id)) : (shipped ? normalizeConfig(shipped, baseById.get(id)) : null);
    if (merged) configs.set(id, merged);
  }
  return configs;
}
export function getConfig(id) { return configs.get(id) || loadOverrides()[id] || null; }
export function setConfig(id, cfg) { configs.set(id, cfg); }

export async function modelBuffer(id) {
  const stored = await idbGet('models', id).catch(() => null);
  if (stored?.buffer) return decryptIfVault(stored.buffer);
  const cfg = configs.get(id) || loadOverrides()[id];
  const path = cfg?.model?.path;
  if (!path) return null;
  const res = await fetch(new URL('./' + path.replace(/^\.?\//, ''), import.meta.url), { cache: 'no-store' });
  if (!res.ok) throw new Error('Model dosyası bulunamadı: ' + path + ' (' + res.status + ')');
  return decryptIfVault(await res.arrayBuffer());
}

export function applyConfigToGame(cfg, refs) {
  if (!cfg || !refs) return;
  const { catalog, dynamics, prices, audioProfiles, soundMap } = refs;
  const m = cfg.meta || {}, p = cfg.physics || {};
  const meta = {
    id: cfg.id, name: m.name || cfg.id, brand: m.brand || 'MOTRIX', edition: m.model || '',
    type: m.category || 'NAKED', color: m.color || '#2456d6', note: m.description || '',
  };
  let entry = catalog.find(b => b.id === cfg.id);
  if (!entry) { entry = meta; catalog.push(entry); } else Object.assign(entry, meta);
  if (prices) prices[cfg.id] = num(m.price, 0, 0);
  if (dynamics) {
    const base = dynamics[cfg.id] || {};
    Object.assign(base, {
      hp: p.hp, redline: p.redline, idle: p.idle, top: p.top, maxAccel: p.maxAccel,
      shifts: [0, ...(p.gears || []).slice(0, 6)], torque: (p.torqueCurve || []).slice(0, 7),
      limiterHz: p.limiterHz, launch: p.launch, accent: p.accent, dial: p.dial,
      mass: p.mass, torqueNm: p.torque, torqueFactor: p.torque / baseTorque({ hp: p.hp, redline: p.redline }),
      throttleResponse: p.throttleResponse, engineBrake: p.engineBrake,
      frontSuspension: p.frontSuspension, rearSuspension: p.rearSuspension,
      tyreGrip: p.tyreGrip, brakeForce: p.brakeForce, steeringSensitivity: p.steeringSensitivity,
      centerOfMass: p.centerOfMass, wheelie: p.wheelie, stoppie: p.stoppie,
    });
    dynamics[cfg.id] = base;
  }
  if (audioProfiles && cfg.audio?.profile) Object.assign(audioProfiles[cfg.id] ||= {}, cfg.audio.profile);
  if (soundMap && cfg.audio?.pack && SOUND_PACKS.includes(cfg.audio.pack)) soundMap[cfg.id] = cfg.audio.pack;
}

export function applyAllOverridesToGame(refs) {
  const overrides = loadOverrides();
  for (const [id, raw] of Object.entries(overrides)) {
    const entry = refs.catalog.find(b => b.id === id);
    const cfg = normalizeConfig(raw, entry);
    configs.set(id, cfg);
    applyConfigToGame(cfg, refs);
  }
}

export async function hydrateGameFromFiles(refs) {
  const baseById = new Map(refs.catalog.map(b => [b.id, b]));
  const ids = new Set([...(await fetchShippedIndex()), ...customIds()]);
  await hydrateConfigs(ids, baseById);
  for (const cfg of configs.values()) applyConfigToGame(cfg, refs);
}
