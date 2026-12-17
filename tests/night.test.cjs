// The night side's lights and aurora, run from planet.js and night.js without a browser.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const source = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const RAD = Math.PI / 180;

function load() {
  const ctx = { URLSearchParams, location: { search: '' }, atob, document: { createElement: () => ({ getContext: () => ({}), setAttribute() {}, style: {} }) } };
  vm.runInNewContext(`${source('planet.js')}\n${source('night.js')}
    this.api = { loadLamps, lampAt, loadOval, ovalAt, auroraAt, LIGHT_W, LIGHT_H, setLevel: k => { lampLevel = k; } };`, ctx);
  return ctx.api;
}
// Looking straight down on (pitch, 0) with the sun behind the Earth, so all of the disc is night.
const above = (pitch, more) => ({ cl: 1, sl: 0, cp: Math.cos(pitch), sp: Math.sin(pitch), Sx: 0, Sy: 0, Sz: -1, yaw: 0, ...more });

test('a lamp is found at its own latitude and longitude on every grid, and nowhere else', () => {
  const { loadLamps, lampAt, LIGHT_W, LIGHT_H, setLevel } = load();
  const pixels = new Float32Array(LIGHT_W * LIGHT_H), lat = 45.5, lon = -73.6;
  assert.strictEqual(lampAt(lat * RAD, lon * RAD), 0, 'dark until the file loads');
  pixels[Math.floor((90 - lat) * 4) * LIGHT_W + Math.floor((lon + 180) * 4)] = 1;
  loadLamps(pixels);
  for (let k = 0; k < 5; k++) {
    setLevel(k);
    assert.ok(lampAt(lat * RAD, lon * RAD) > 0, `grid ${k}`);
    assert.ok(Math.abs(lampAt(lat * RAD, (lon + 360) * RAD) - lampAt(lat * RAD, lon * RAD)) < 1e-9, 'longitude wraps');
    assert.strictEqual(lampAt(-lat * RAD, lon * RAD), 0);
  }
});

test('the aurora forecast is read at whole degrees and joins up at Greenwich', () => {
  const { loadOval, ovalAt } = load();
  loadOval([[0, 65, 12], [359, 65, 12]]);
  for (const lon of [0, -1, -.5, 359]) assert.ok(Math.abs(ovalAt(65 * RAD, lon * RAD) - .5) < 1e-6, `lon ${lon}`);
  assert.strictEqual(ovalAt(-65 * RAD, 0), 0);
});

test('aurora shows at night only, and only for the present hour', () => {
  const { loadOval, auroraAt } = load(), ring = [];
  for (let lon = 0; lon < 360; lon++) for (let lat = 60; lat < 72; lat++) ring.push([lon, lat, 30]);
  const most = cam => { let top = 0; for (let y = -.5; y <= .5; y += .02) for (let x = -.5; x <= .5; x += .02) top = Math.max(top, auroraAt(x, y, cam, 0)); return top; };
  assert.strictEqual(most(above(65 * RAD)), 0, 'no forecast, no aurora');
  loadOval(ring);
  assert.ok(most(above(65 * RAD)) > .3);
  assert.strictEqual(most(above(65 * RAD, { Sz: 1 })), 0, 'daylight');
  assert.strictEqual(most(above(65 * RAD, { calm: true })), 0, 'a later hour');
});
