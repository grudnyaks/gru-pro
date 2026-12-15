import * as THREE from 'three';

const DURATION = 12;
const RAIN_TICK_RATE = 10;
const RAIN_BASE_CELLS_PER_SECOND = 10;
const RADIUS = 1.18;
const PLAQUE_SCALE = 1.5 * .75;
const PLAQUE_WIDTH = RADIUS * 2;
const PLAQUE_HEIGHT = 1.58;
const PLAQUE_CORNER_RADIUS = .3;
const PLAQUE_DEPTH = .14;
const PITCH = 6 * Math.PI / 180;
const TAU = Math.PI * 2;
const params = new URLSearchParams(location.search);
let captureMode = params.has('capture');
let currentTime = Number(params.get('t')) || 0;
let raf = 0;
let verticalLayout = false;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = document.querySelector('#scene');
const root = document.documentElement;
const links = [...document.querySelectorAll('.catalog .orb')];

function seededRandom(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.info.autoReset = false;
renderer.autoClear = false;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);

const pixelVertex = `
  attribute float aSize;attribute float aRandom;attribute float aLight;
  uniform float uPhase;uniform float uBlur;uniform float uGlitch;
  uniform float uPixelRatio;uniform float uViewFactor;uniform float uLogo;
  varying float vLight;varying float vRandom;varying float vLogo;
  void main(){
    vec3 p=position;
    p.x+=sin(uPhase*13.+aRandom*6.2831853)*.0022*uGlitch;
    p.y+=cos(uPhase*17.+aRandom*6.2831853)*.0018*uGlitch;
    float band=step(.76,sin(floor(position.y*31.)+uPhase*19.+aRandom*4.));
    p.x+=uGlitch*band*(aRandom-.5)*.12;
    vec4 mv=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*mv;
    gl_PointSize=aSize*(1.+uBlur*1.55)*uViewFactor*uPixelRatio/max(.1,-mv.z);
    vLight=aLight;vRandom=aRandom;vLogo=uLogo;
  }
`;
const pixelFragment = `
  uniform vec3 uColor;uniform float uBlur;
  varying float vLight;varying float vRandom;varying float vLogo;
  void main(){
    vec2 edge=abs(gl_PointCoord-.5);
    float square=1.-smoothstep(.42,.5,max(edge.x,edge.y));
    float soft=1.-smoothstep(.18,.5,length(gl_PointCoord-.5));
    float alpha=mix(square,soft,uBlur*.52)*(1.-uBlur*.24);
    float base=mix(.20+.80*vLight,.94,vLogo);
    float spec=pow(vLight,18.)*.22*(1.-vLogo);
    vec3 color=uColor*base+vec3(spec);
    gl_FragColor=vec4(color,alpha);
    #include <colorspace_fragment>
  }
`;
function pixelMaterial(color, logo = false) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) }, uPhase: { value: 0 },
      uBlur: { value: 0 }, uGlitch: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() }, uViewFactor: { value: 1000 },
      uLogo: { value: logo ? 1 : 0 }
    },
    vertexShader: pixelVertex, fragmentShader: pixelFragment,
    transparent: true, depthTest: true, depthWrite: !logo
  });
}
function geometryFrom(points) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.positions, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(points.sizes, 1));
  geometry.setAttribute('aRandom', new THREE.Float32BufferAttribute(points.randoms, 1));
  geometry.setAttribute('aLight', new THREE.Float32BufferAttribute(points.lights, 1));
  geometry.computeBoundingSphere();
  return geometry;
}
function emptyPixels() { return { positions: [], sizes: [], randoms: [], lights: [] }; }

function logoCanvas(width, height, paint) {
  const c = document.createElement('canvas'); c.width = width; c.height = height;
  const ctx = c.getContext('2d', { willReadFrequently: true }); paint(ctx, width, height); return c;
}
function spacedText(ctx, text, x, y, spacing) {
  const widths = [...text].map(ch => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (text.length - 1);
  let cursor = x - total / 2;
  [...text].forEach((ch, i) => { ctx.fillText(ch, cursor + widths[i] / 2, y); cursor += widths[i] + spacing; });
}
function klappLogo() {
  return logoCanvas(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 190px Arial, sans-serif'; ctx.fillText('KLAPP', w / 2, h * .43);
    ctx.font = '400 66px Arial, sans-serif'; spacedText(ctx, 'PRO', w / 2, h * .72, 18);
  });
}
function mesoLogo() {
  return logoCanvas(512, 512, ctx => {
    ctx.strokeStyle = '#080808'; ctx.fillStyle = '#080808'; ctx.lineWidth = 24;
    ctx.strokeRect(44, 44, 424, 424);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = '700 184px Arial, sans-serif'; ctx.fillText('Me', 91, 350);
    ctx.textAlign = 'right'; ctx.font = '700 46px Arial, sans-serif'; ctx.fillText('85', 424, 111);
    ctx.textAlign = 'left'; ctx.font = '600 31px Arial, sans-serif'; ctx.fillText('mesoestetic', 96, 424);
  });
}
function trustLogo() {
  return logoCanvas(512, 512, ctx => {
    const gold = '#c7a15a'; ctx.scale(4, 4); ctx.strokeStyle = gold; ctx.fillStyle = gold;
    ctx.globalAlpha = .9; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(64, 64, 49, 0, TAU); ctx.stroke();
    ctx.globalAlpha = .92;
    ctx.fill(new Path2D('M78 40C70 34 60 32 51 35C38 39 30 50 31 63C32 77 44 87 58 87C63 87 68 85 72 82L65 74C62 76 59 77 55 76C47 75 41 69 40 61C39 52 45 45 54 42C61 40 68 43 73 47L78 40Z'));
    ctx.globalAlpha = .78;
    ctx.fill(new Path2D('M50 88C58 94 68 96 77 93C90 89 98 78 97 65C96 51 84 41 70 41C65 41 60 43 56 46L63 54C66 52 69 51 73 52C81 53 87 59 88 67C89 76 83 83 74 86C67 88 60 85 55 81L50 88Z'));
    ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(64, 64, 5.5, 0, TAU); ctx.fill();
  });
}

const configs = [
  { id: 'klapp', color: '#df2a20', rain: [255, 68, 56], logoColor: '#ffffff', logo: klappLogo, decal: [1.55, .78] },
  { id: 'trust', color: '#282828', rain: [199, 161, 90], logoColor: '#c7a15a', logo: trustLogo, decal: [1.1, 1.1] },
  { id: 'meso', color: '#f4f4f1', rain: [244, 244, 241], logoColor: '#050505', logo: mesoLogo, decal: [1.02, 1.02] }
];
let totalPixels = 0;
function roundedPlaqueDistance(x, y) {
  const qx = Math.abs(x) - (PLAQUE_WIDTH / 2 - PLAQUE_CORNER_RADIUS);
  const qy = Math.abs(y) - (PLAQUE_HEIGHT / 2 - PLAQUE_CORNER_RADIUS);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - PLAQUE_CORNER_RADIUS;
}
function plaquePixels(random) {
  const points = emptyPixels(), step = .0095;
  const halfWidth = PLAQUE_WIDTH / 2, halfHeight = PLAQUE_HEIGHT / 2;
  for (let y = -halfHeight; y <= halfHeight; y += step) {
    for (let x = -halfWidth; x <= halfWidth; x += step) {
      const px = x + (random() - .5) * step * .24;
      const py = y + (random() - .5) * step * .24;
      const distance = roundedPlaqueDistance(px, py);
      if (distance > 0) continue;
      const bevel = THREE.MathUtils.smoothstep(-distance, 0, .12);
      const z = .018 + (PLAQUE_DEPTH - .018) * bevel;
      const diffuse = THREE.MathUtils.clamp(.7 - px / halfWidth * .12 + py / halfHeight * .15, 0, 1);
      const edgeShade = (1 - bevel) * .28;
      points.positions.push(px, py, z);
      points.sizes.push(.0105 + random() * .0037);
      points.randoms.push(random());
      points.lights.push(THREE.MathUtils.clamp(.18 + diffuse * .82 - edgeShade, 0, 1));
    }
  }
  return points;
}
function logoPixels(canvas, config, random) {
  const points = emptyPixels(), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const w = config.decal[0], h = config.decal[1], step = .0058, centerY = RADIUS * .08;
  for (let y = -h / 2; y <= h / 2; y += step) {
    for (let x = -w / 2; x <= w / 2; x += step) {
      const px = Math.min(canvas.width - 1, Math.max(0, Math.floor((x / w + .5) * canvas.width)));
      const py = Math.min(canvas.height - 1, Math.max(0, Math.floor((.5 - y / h) * canvas.height)));
      if (data[(py * canvas.width + px) * 4 + 3] < 100) continue;
      const wx = x + (random() - .5) * step * .16, wy = y + centerY;
      points.positions.push(wx, wy, PLAQUE_DEPTH + .018);
      points.sizes.push(.0064 + random() * .0021);
      points.randoms.push(random()); points.lights.push(1);
    }
  }
  return points;
}
const items = configs.map((config, index) => {
  const random = seededRandom(850126 + index * 971);
  const group = new THREE.Group();
  const surfaceMaterial = pixelMaterial(config.color);
  const logoMaterial = pixelMaterial(config.logoColor, true);
  const surfaceData = plaquePixels(random);
  const logoData = logoPixels(config.logo(), config, random);
  totalPixels += surfaceData.sizes.length + logoData.sizes.length;
  const surface = new THREE.Points(geometryFrom(surfaceData), surfaceMaterial);
  const logo = new THREE.Points(geometryFrom(logoData), logoMaterial);
  logo.renderOrder = 2;
  group.add(surface, logo); scene.add(group);
  return {
    ...config, group, surfaceMaterial, logoMaterial,
    base: new THREE.Vector3(), screen: { x: 0, y: 0, radius: 0 },
    scale: PLAQUE_SCALE, target: PLAQUE_SCALE, phase: index * TAU / 3, blur: 0, glitch: 0
  };
});

/* Только линии и препараты KLAPP и mesoestetic, доверие и назначения косметолога. */
const WORDS = [
  'KLAPP', 'A Classic', 'C Pure', 'Beta Glucan', 'Immun', 'X-treme',
  'Exogen', 'Cell Pro', 'Hyaluronic', 'Retinol MLP', 'ASA Peel',
  'Clean & Active', 'Caviar Power', 'Clinical Care', 'MLP Cleansing',
  'Sun Protection', 'Niacinamide', 'Problem Skin Care', 'Skin Boost',
  'Skin Natural', 'Skinconcellular', 'Stri-PeXan', 'Ultimate Skincare',
  'A Classic эффект-маска', 'Beta Glucan крем-уход', 'C Pure очищающая пенка',
  'Caviar Power императорская сыворотка', 'Hyaluronic дневной крем',
  'Immun солнцезащитный крем', 'Stri-PeXan сыворотка',
  'mesoestetic', 'age element', 'blemiderm', 'cleansing solutions',
  'cosmelan', 'dermamelan', 'global antiaging', 'mesopeel',
  'melan tran3x', 'mesoprotech', 'moisturising solutions',
  'sensitive skin solutions', 'skinretin', 'tricology',
  'woman care solutions', 'age element brightening cream',
  'age element firming cream', 'proteoglycans ampoules',
  'antiaging flash ampoules', 'melatonin ampoules', 'aox ferulic',
  'hydracream fusion', 'hydra-vital light', 'ha densimatrix',
  'доверие без давления', 'спокойная рекомендация', 'услышать клиента',
  'понять запрос', 'объяснить варианты', 'согласовать план',
  'посильный домашний уход', 'рекомендация после процедуры',
  'назначение косметолога', 'индивидуальный подбор', 'прозрачные назначения',
  'обоснованные рекомендации', 'забота о клиенте', 'поддержка специалиста',
  'уверенность косметолога', 'честная консультация', 'доверительный диалог',
  'выбор клиента', 'сопровождение', 'контроль результата', 'курс процедур',
  'показания', 'противопоказания', 'активные компоненты', 'состав INCI',
  'персональная схема', 'поддержание результата', 'здоровье кожи',
  'комфорт кожи', 'глубокое увлажнение', 'восстановление кожи',
  'защита кожи', 'сияние кожи', 'ровный тон', 'упругость', 'гладкость'
];
const rainCanvas = document.querySelector('#rain');
const rainContext = rainCanvas.getContext('2d', { alpha: false });
const GLYPHS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'];
const RAIN_COLORS = configs.map(config => `rgb(${config.rain.join(',')})`);
const RAIN_HEAD_COLORS = configs.map(config => `rgb(${config.rain.map(value => Math.round(value + (255 - value) * .42)).join(',')})`);
const RAIN_SHADOWS = configs.map(config => `rgba(${config.rain.join(',')},.9)`);
const RAIN_BASE_STREAM_SIZE = 11;
const RAIN_GLYPH_SCALE = 1.3;
const RAIN_STREAM_SIZE = RAIN_BASE_STREAM_SIZE * RAIN_GLYPH_SCALE;
const RAIN_COLUMN_WIDTH = 18;
const RAIN_MAX_STREAM_LENGTH = 36;
const RAIN_DEPTHS = [
  { scale: .82, alpha: .34 },
  { scale: 1, alpha: .56 },
  { scale: 1.18, alpha: .78 }
];
let streams = [], rainDpr = 1, rainColumns = 0;
function resetRain() {
  const width = innerWidth, height = innerHeight;
  rainDpr = Math.min(devicePixelRatio, 1.5);
  rainCanvas.width = Math.round(width * rainDpr); rainCanvas.height = Math.round(height * rainDpr);
  rainContext.setTransform(rainDpr, 0, 0, rainDpr, 0, 0);
  const random = seededRandom(26051986 + width * 7 + height * 13);
  const columnWidth = RAIN_COLUMN_WIDTH;
  rainColumns = Math.ceil(width / columnWidth);
  streams = [];
  const baseSpeed = RAIN_BASE_STREAM_SIZE * 1.2 * RAIN_BASE_CELLS_PER_SECOND;
  for (let column = 0; column < rainColumns; column++) {
    const depthIndex = Math.floor(random() * RAIN_DEPTHS.length);
    const depth = RAIN_DEPTHS[depthIndex];
    const speedMultiplier = column % 2 === 0 ? .75 + random() * .75 : 1;
    const size = RAIN_STREAM_SIZE * depth.scale, cell = size * 1.2;
    const length = Math.max(12, Math.min(RAIN_MAX_STREAM_LENGTH, Math.floor(height / cell)));
    const span = length * cell, range = height + span + cell * 2;
    const columnOffset = random() * range;
    const fittingWords = WORDS.filter(word => [...word].length <= length - 5);
    for (let row = 0; row < 2; row++) {
      const word = [...fittingWords[Math.floor(random() * fittingWords.length)]];
      const glyphs = Array.from({ length: length + 1 }, () => GLYPHS[Math.floor(random() * GLYPHS.length)]);
      const wordStart = 2 + Math.floor(random() * Math.max(1, length - word.length - 3));
      streams.push({
        x: column * columnWidth + columnWidth / 2,
        offset: (columnOffset + row * range / 2) % range,
        range, speed: baseSpeed * speedMultiplier, speedMultiplier,
        depthIndex, size, cell, length, glyphs, word, wordStart,
        alpha: depth.alpha, seed: Math.floor(random() * 4096)
      });
    }
  }
  if (window.__CATALOG_STATE__) {
    const speeds = streams.map(stream => stream.speed);
    const durations = streams.map(stream => stream.range / stream.speed);
    Object.assign(window.__CATALOG_STATE__, {
      rainDrops: streams.length, rainStreams: streams.length, rainColumns, rainRenderScale: rainDpr,
      rainGlyphs: streams.reduce((sum, stream) => sum + stream.glyphs.length, 0),
      rainLayers: RAIN_DEPTHS.length, rainParallax: true, rainDepth: true,
      rainDepths: RAIN_DEPTHS.map(depth => ({ ...depth })),
      rainUniformSize: false, rainBaseStreamSize: RAIN_BASE_STREAM_SIZE,
      rainGlyphScale: RAIN_GLYPH_SCALE, rainStreamSize: RAIN_STREAM_SIZE,
      rainStreamSizes: RAIN_DEPTHS.map(depth => RAIN_STREAM_SIZE * depth.scale),
      rainStreamLength: RAIN_MAX_STREAM_LENGTH, rainColumnWidth: RAIN_COLUMN_WIDTH,
      rainUniformSpeed: false, rainVariableSpeedShare: .5,
      rainVariableSpeedColumns: Math.ceil(rainColumns / 2),
      rainBaseSpeedColumns: Math.floor(rainColumns / 2),
      rainSpeedMultiplierRange: [.75, 1.5],
      rainSpeedMultipliers: streams.map(stream => stream.speedMultiplier),
      rainDesynchronized: true,
      rainNoOverlaps: streams.every(stream => stream.length * stream.cell <= stream.range / 2),
      rainMotion: 'continuous-streams', rainTickRate: RAIN_TICK_RATE,
      rainHeadCellsPerSecond: RAIN_BASE_CELLS_PER_SECOND,
      rainBaseSpeedPxPerSecond: baseSpeed,
      rainSpeedPxPerSecond: [Math.min(...speeds), Math.max(...speeds)],
      rainCycleDuration: [Math.min(...durations), Math.max(...durations)],
      verticalRain: true, switchingGlyphs: true, headGlyphSwitching: 'every-tick', rainGlyphSet: 'A-Z0-9'
    });
  }
}
function rainZoneIndex(x, y) {
  const coordinate = verticalLayout ? y : x;
  const firstBoundary = verticalLayout
    ? (items[0].screen.y + items[1].screen.y) / 2
    : (items[0].screen.x + items[1].screen.x) / 2;
  const secondBoundary = verticalLayout
    ? (items[1].screen.y + items[2].screen.y) / 2
    : (items[1].screen.x + items[2].screen.x) / 2;
  return coordinate < firstBoundary ? 0 : coordinate < secondBoundary ? 1 : 2;
}
function streamGlyph(stream, j, tick) {
  if (j === 0) {
    return GLYPHS[(stream.seed + tick * 7) % GLYPHS.length];
  }
  const wordIndex = stream.word.length - 1 - (j - stream.wordStart);
  if (wordIndex >= 0 && wordIndex < stream.word.length) return stream.word[wordIndex];
  if ((j * 17 + stream.seed + tick) % 9 === 0) {
    return GLYPHS[(j * 31 + stream.seed + tick * 13) % GLYPHS.length];
  }
  return stream.glyphs[j];
}
function drawRain(t) {
  const width = innerWidth, height = innerHeight;
  const tick = Math.floor(t * RAIN_TICK_RATE);
  rainContext.globalAlpha = 1; rainContext.fillStyle = '#000000';
  rainContext.fillRect(0, 0, width, height);
  rainContext.textBaseline = 'middle'; rainContext.textAlign = 'center';
  streams.forEach(stream => {
    const travel = (stream.offset + t * stream.speed) % stream.range;
    const headY = (travel < 0 ? travel + stream.range : travel) - stream.cell;
    const x = stream.x;
    let zone = verticalLayout ? 0 : rainZoneIndex(x, 0);
    rainContext.font = `500 ${stream.size}px "SFMono-Regular",Consolas,"Liberation Mono",monospace`;
    rainContext.fillStyle = RAIN_COLORS[zone];
    for (let j = stream.length; j >= 0; j--) {
      const y = headY - j * stream.cell;
      if (y < -stream.cell || y > height + stream.cell) continue;
      if (verticalLayout) {
        const nextZone = rainZoneIndex(x, y);
        if (nextZone !== zone) {
          zone = nextZone;
          rainContext.fillStyle = RAIN_COLORS[zone];
        }
      }
      if (j === 0) {
        rainContext.font = `700 ${stream.size + .7}px "SFMono-Regular",Consolas,"Liberation Mono",monospace`;
        rainContext.shadowColor = RAIN_SHADOWS[zone];
        rainContext.shadowBlur = stream.size * 1.1;
        rainContext.fillStyle = RAIN_HEAD_COLORS[zone];
        rainContext.globalAlpha = Math.min(1, stream.alpha + .25);
      } else {
        rainContext.shadowBlur = 0;
        rainContext.globalAlpha = stream.alpha * (1 - j / (stream.length + 1));
      }
      rainContext.fillText(streamGlyph(stream, j, tick), x, y);
      if (j === 0) rainContext.fillStyle = RAIN_COLORS[zone];
    }
  });
  rainContext.shadowBlur = 0; rainContext.globalAlpha = 1;
}

function resize() {
  const width = innerWidth, height = innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  verticalLayout = width <= 640 || camera.aspect < .95;
  const spacing = verticalLayout ? PLAQUE_HEIGHT * PLAQUE_SCALE * 1.5 : RADIUS * 3.15;
  const fitSpacing = RADIUS * (verticalLayout ? 2.58 : 2.78);
  items.forEach((item, i) => {
    const offset = i - 1;
    item.base.set(verticalLayout ? 0 : offset * spacing, verticalLayout ? -offset * spacing : 0, 0);
  });
  const span = (items.length - 1) * fitSpacing + RADIUS * 2;
  const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const horizontalSpan = verticalLayout ? RADIUS * 2 : span;
  const horizontalDistance = horizontalSpan / (verticalLayout ? .62 : .8) / (2 * tangent * camera.aspect);
  const verticalDistance = verticalLayout ? span / .8 / (2 * tangent) : RADIUS * 2 / .42 / (2 * tangent);
  const distance = Math.max(horizontalDistance, verticalDistance) * 1.04;
  camera.position.set(0, Math.sin(PITCH) * distance, Math.cos(PITCH) * distance);
  camera.lookAt(0, 0, 0);
  camera.near = .1; camera.far = distance * 6;
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const viewFactor = height / (2 * tangent);
  items.forEach(item => {
    [item.surfaceMaterial, item.logoMaterial].forEach(material => {
      material.uniforms.uPixelRatio.value = renderer.getPixelRatio();
      material.uniforms.uViewFactor.value = viewFactor;
    });
  });
  resetRain();
}

const projected = new THREE.Vector3();
const edge = new THREE.Vector3();
function updateLinks() {
  const width = innerWidth, height = innerHeight;
  items.forEach((item, i) => {
    item.group.updateMatrixWorld(true);
    projected.setFromMatrixPosition(item.group.matrixWorld).project(camera);
    const x = (projected.x * .5 + .5) * width;
    const y = (-projected.y * .5 + .5) * height;
    edge.set(PLAQUE_WIDTH / 2, 0, 0).applyMatrix4(item.group.matrixWorld).project(camera);
    const halfWidth = Math.max(44, Math.abs(edge.x - projected.x) * width * .5);
    edge.set(0, PLAQUE_HEIGHT / 2, 0).applyMatrix4(item.group.matrixWorld).project(camera);
    const halfHeight = Math.max(32, Math.abs(edge.y - projected.y) * height * .5);
    const link = links[i];
    link.style.width = `${halfWidth * 2}px`;
    link.style.height = `${halfHeight * 2}px`;
    link.style.transform = `translate3d(${x - halfWidth}px,${y - halfHeight}px,0)`;
    item.screen.x = x; item.screen.y = y;
    item.screen.radius = Math.max(halfWidth, halfHeight);
    item.screen.width = halfWidth * 2; item.screen.height = halfHeight * 2;
  });
}

window.__CATALOG_STATE__ = {
  scales: {}, blurs: {}, glitches: {}, cameraPitch: 6, plaqueScale: PLAQUE_SCALE, renderer: 'Three.js WebGL',
  style: 'matrix-pixel-rounded-plaques', plaques: true, hemispheres: false,
  plaqueScaleChange: .75,
  plaqueSize: { width: PLAQUE_WIDTH * PLAQUE_SCALE, height: PLAQUE_HEIGHT * PLAQUE_SCALE, cornerRadius: PLAQUE_CORNER_RADIUS * PLAQUE_SCALE },
  pixels: totalPixels, rainWords: WORDS.length, rainDrops: streams.length,
  rainStreams: streams.length, rainColumns, rainGlyphs: 0, verticalRain: true,
  switchingGlyphs: true, headGlyphSwitching: 'every-tick', rainGlyphSet: 'A-Z0-9',
  rainLayers: RAIN_DEPTHS.length, rainParallax: true, rainDepth: true,
  rainUniformSize: false, rainBaseStreamSize: RAIN_BASE_STREAM_SIZE,
  rainGlyphScale: RAIN_GLYPH_SCALE, rainStreamSize: RAIN_STREAM_SIZE,
  rainUniformSpeed: false, rainVariableSpeedShare: .5, rainDesynchronized: true,
  rainMotion: 'continuous-streams', rainTickRate: RAIN_TICK_RATE,
  rainHeadCellsPerSecond: RAIN_BASE_CELLS_PER_SECOND,
  straightRain: true, flowAround: false, electronicInterference: true,
  cycleDuration: DURATION, drawCalls: 0, triangles: 0
};
function renderAt(t, dt = 0, snap = false) {
  currentTime = t;
  const cycleTime = ((t % DURATION) + DURATION) % DURATION;
  const phase = cycleTime / DURATION * TAU;
  items.forEach((item, index) => {
    item.group.position.copy(item.base);
    if (!reducedMotion.matches) {
      item.group.position.y += Math.sin(phase + item.phase) * .025;
      item.group.rotation.y = Math.sin(phase + item.phase) * .018;
      item.group.rotation.x = Math.cos(phase + item.phase) * .007;
    } else {
      item.group.rotation.set(0, 0, 0);
    }
    item.blur = Math.pow(Math.max(0, Math.sin(phase * (index + 2) + item.phase + .6)), 22) * .82;
    item.glitch = Math.pow(Math.max(0, Math.sin(phase * (index + 3) + item.phase - .8)), 30);
    item.scale = snap || captureMode || reducedMotion.matches ? item.target : THREE.MathUtils.damp(item.scale, item.target, 10, dt);
    item.group.scale.setScalar(item.scale);
    [item.surfaceMaterial, item.logoMaterial].forEach(material => {
      material.uniforms.uPhase.value = phase;
      material.uniforms.uBlur.value = item.blur;
      material.uniforms.uGlitch.value = item.glitch;
    });
    window.__CATALOG_STATE__.scales[item.id] = item.scale;
    window.__CATALOG_STATE__.blurs[item.id] = item.blur;
    window.__CATALOG_STATE__.glitches[item.id] = item.glitch;
  });
  updateLinks(); drawRain(t);
  renderer.info.reset();
  renderer.setRenderTarget(null); renderer.clear(true, true, true);
  renderer.render(scene, camera);
  window.__CATALOG_STATE__.drawCalls = renderer.info.render.calls;
  window.__CATALOG_STATE__.triangles = renderer.info.render.triangles;
}

links.forEach((link, i) => {
  const item = items[i];
  const activate = () => { item.target = PLAQUE_SCALE * 1.07; if (captureMode || reducedMotion.matches) renderAt(currentTime, 0, true); };
  const release = () => { item.target = PLAQUE_SCALE; if (captureMode || reducedMotion.matches) renderAt(currentTime, 0, true); };
  link.addEventListener('pointerenter', activate);
  link.addEventListener('pointerleave', release);
  link.addEventListener('focus', activate);
  link.addEventListener('blur', release);
  link.addEventListener('pointerdown', () => { item.target = PLAQUE_SCALE * 1.035; });
  link.addEventListener('pointerup', activate);
});
let start = performance.now(), previous = start;
function tick(now) {
  if (captureMode) return;
  const dt = Math.min((now - previous) / 1000, .05); previous = now;
  renderAt((now - start) / 1000, dt); raf = requestAnimationFrame(tick);
}
window.__seek = t => {
  captureMode = true; cancelAnimationFrame(raf);
  renderAt(Number(t) || 0, 0, true);
};
addEventListener('resize', () => { resize(); if (captureMode) renderAt(currentTime, 0, true); });
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault(); captureMode = true; cancelAnimationFrame(raf); root.classList.remove('webgl');
});
resize();
renderAt(currentTime, 0, true);
root.classList.add('webgl');
window.__SCENE_READY__ = true;
if (!captureMode) raf = requestAnimationFrame(tick);
