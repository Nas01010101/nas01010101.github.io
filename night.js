// The night side both pages draw: city lights, the aurora, and the light they and the air give off. Classic script, loaded after planet.js.
'use strict';
// City lights: NASA Black Marble 2016 (public domain), a quarter degree per cell, north edge first. scripts/night_lights.py writes it.
const LIGHT_W = 1440, LIGHT_H = 720, TURN = 2 * Math.PI;
// lamps[k] halves the grid k times, so a small planet samples whole cities instead of flickering between streets.
let lamps = null, lampLevel = 0;
function loadLamps(pixels) {
  lamps = [pixels];
  for (let k = 1; k < 5; k++) {
    const w = LIGHT_W >> k, h = LIGHT_H >> k, from = lamps[k - 1], to = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const a = from[4 * j * w + 2 * i], b = from[4 * j * w + 2 * i + 1], d = from[(4 * j + 2) * w + 2 * i], e = from[(4 * j + 2) * w + 2 * i + 1];
      to[j * w + i] = .3 * Math.max(a, b, d, e) + .7 * (a + b + d + e) / 4;
    }
    lamps.push(to);
  }
}
function lampAt(lat, lon) {
  if (!lamps) return 0;
  const w = LIGHT_W >> lampLevel, h = LIGHT_H >> lampLevel;
  return lamps[lampLevel][Math.min(h - 1, Math.floor((.5 - lat / Math.PI) * h)) * w + Math.floor(((lon / TURN + .5) % 1 + 1) % 1 * w) % w];
}

// The aurora: NOAA's 30 to 90 minute OVATION forecast, percent chance per whole degree.
const AURORA = 'https://services.swpc.noaa.gov/json/ovation_aurora_latest.json', AURORA_FULL = 24;
let oval = null;
function loadOval(triples) {
  const next = new Float32Array(360 * 181);
  for (const [lon, lat, chance] of triples) next[(lat + 90) * 360 + (lon + 360) % 360] = Math.min(1, chance / AURORA_FULL);
  oval = next;
}
function ovalAt(lat, lon) {
  const y = Math.min(179.999, (lat / Math.PI + .5) * 180), x = ((lon / TURN) % 1 + 1) % 1 * 360, j = Math.floor(y), i = Math.floor(x) % 360, fy = y - j, fx = x - Math.floor(x), n = (i + 1) % 360;
  return (oval[j * 360 + i] * (1 - fx) + oval[j * 360 + n] * fx) * (1 - fy) + (oval[(j + 1) * 360 + i] * (1 - fx) + oval[(j + 1) * 360 + n] * fx) * fy;
}
// The forecast says where and how strong. The folds and rays inside it are drawn, not measured.
function curtain(lat, lon, t) {
  const sway = 2.2 * Math.sin(3 * lon + t * .11) + 1.3 * Math.sin(7 * lon - t * .17) + .7 * Math.sin(13 * lon + t * .29);
  const fold = .5 + .5 * Math.sin(lat * 62 + sway), ray = noise(lon * 34 + sway, t * .5, 3);
  return .1 + 1.5 * fold * fold * fold * (.3 + .7 * ray);
}
// Heights are stretched about four times so the curtains stand clear of the rim. Green below, violet on top.
const SHELLS = [1.015, 1.04, 1.065, 1.09], AIR = new Float32Array(2);
// Adds up the aurora along one line of sight into AIR: [green, violet]. (dx, ny) is the place on the disc in radii.
function auroraAt(dx, ny, cam, t) {
  AIR[0] = AIR[1] = 0;
  // calm: the forecast covers this hour only, so a later moment shows none.
  if (!oval || cam.calm) return 0;
  const r2 = dx * dx + ny * ny, qx = dx * cam.cl - ny * cam.sl, qy = dx * cam.sl + ny * cam.cl;
  for (let k = 0; k < 4; k++) {
    const h = SHELLS[k], depth = h * h - r2;
    if (depth <= 0) continue;
    // Beside the planet the far curtain shows too; over it the ground hides that half.
    for (let side = 1; side >= (r2 < 1 ? 1 : -1); side -= 2) {
      const z = side * Math.sqrt(depth), ey = (qy * cam.cp + z * cam.sp) / h;
      if (Math.abs(ey) < .7) continue;
      const dark = 1 - smooth(-.14, .06, (dx * cam.Sx + ny * cam.Sy + z * cam.Sz) / h);
      if (!dark) continue;
      const lat = Math.asin(Math.max(-1, Math.min(1, ey))), lon = Math.atan2(qx, z * cam.cp - qy * cam.sp) + cam.yaw, there = ovalAt(lat, lon);
      if (there < .06) continue;
      const light = there * dark * curtain(lat, lon, t);
      AIR[0] += light * [.5, .36, .12, .03][k]; AIR[1] += light * [0, .06, .2, .16][k];
    }
  }
  return AIR[0] + AIR[1];
}
const AURORA_GLYPHS = [DOT, COLON, PIPE, PIPE];

// Glow: one pixel per glyph cell, stretched over the planet and blurred by the browser, added to the glyphs under it.
const glow = document.createElement('canvas'), glowCtx = glow.getContext('2d');
let haze = null, box = null;
glow.setAttribute('aria-hidden', 'true');
// Starts a frame. (cx, cy) and (rx, ry) are the planet's centre and radii in cells.
function beginNight(cx, cy, rx, ry, cols, rows, cw, ch) {
  const l = Math.max(0, Math.floor(cx - rx * 1.2)), r = Math.min(cols, Math.ceil(cx + rx * 1.2)), top = Math.max(0, Math.floor(cy - ry * 1.2)), b = Math.min(rows, Math.ceil(cy + ry * 1.2));
  const w = Math.max(1, r - l), h = Math.max(1, b - top);
  if (!haze || haze.width !== w || haze.height !== h) { glow.width = w; glow.height = h; haze = glowCtx.createImageData(w, h); }
  haze.data.fill(0);
  for (let i = 3; i < haze.data.length; i += 4) haze.data[i] = 255;
  const key = `${l},${top},${w},${h},${cw},${ch}`;
  if (box?.key !== key) Object.assign(glow.style, { position: 'absolute', left: `${l * cw}px`, top: `${top * ch}px`, width: `${w * cw}px`, height: `${h * ch}px`, filter: `blur(${(cw * .9).toFixed(1)}px)`, mixBlendMode: 'screen', pointerEvents: 'none' });
  box = { l, top, w, h, key };
  // The finest grid whose cells are no smaller than a glyph's width on the ground.
  lampLevel = Math.max(0, Math.min(4, Math.round(Math.log2(LIGHT_W / TURN / Math.sqrt(rx * ry)))));
}
function shine(col, row, red, green, blue) {
  const i = 4 * ((row - box.top) * box.w + col - box.l);
  haze.data[i] += red; haze.data[i + 1] += green; haze.data[i + 2] += blue;
}
const endNight = () => glowCtx.putImageData(haze, 0, 0);
// Lays the night's light over one cell that surface or limb has already chosen, and returns the cell to draw.
function nightCell(cell, col, row, dx, ny, cam, t) {
  const ink = cell & 255, r = Math.sqrt(dx * dx + ny * ny);
  if (cell >= 0 && ink >= LAMP && ink < LAMP + 4) { const k = (ink - LAMP + 1) / 4; shine(col, row, 255 * k * k, 158 * k * k, 66 * k * k); }
  if (r > .93) {
    // Air scatters blue on the sunlit rim, and a thin band of it stays visible a little way into the night.
    const sun = smooth(-.45, .7, (dx * cam.Sx + ny * cam.Sy) / r), fall = r < 1 ? (r - .93) / .07 : Math.exp(-(r - 1) * 30);
    shine(col, row, 22 * fall * sun, (7 + 63 * sun) * fall, (16 + 124 * sun) * fall);
  }
  const strength = auroraAt(dx, ny, cam, t);
  if (strength < .05) return cell;
  const green = AIR[0], violet = AIR[1];
  shine(col, row, 30 * green + 190 * violet, 255 * green + 40 * violet, 130 * green + 235 * violet);
  if (strength < .13 || (ink >= LAMP + 2 && ink < LAMP + 4)) return cell;
  return AURORA_GLYPHS[level(Math.min(1, strength * 1.5), 4)] * 256 + (violet > green * .9 ? VIOLET + level(Math.min(1, strength * 2), 2) : CURTAIN + level(Math.min(1, strength * 1.6), 3));
}
// Either file missing leaves that light out. redraw runs when one arrives.
function lightNight(canvas, redraw) {
  canvas.after(glow);
  const image = new Image();
  image.onload = () => {
    const read = document.createElement('canvas'); read.width = LIGHT_W; read.height = LIGHT_H;
    const pen = read.getContext('2d', { willReadFrequently: true }); pen.drawImage(image, 0, 0);
    const { data } = pen.getImageData(0, 0, LIGHT_W, LIGHT_H);
    loadLamps(new Float32Array(LIGHT_W * LIGHT_H).map((_, i) => data[i * 4] / 255));
    redraw();
  };
  image.src = 'lights.png';
  const aurora = () => fetch(AURORA).then(r => (r.ok ? r.json() : Promise.reject(r.status))).then(({ coordinates }) => { loadOval(coordinates); redraw(); }).catch(() => {});
  // The forecast is for the present hour, so a previewed moment gets none.
  if (Number.isNaN(forced)) { aurora(); setInterval(aurora, 18e5); }
}
