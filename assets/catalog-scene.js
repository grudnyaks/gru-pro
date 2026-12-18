import * as THREE from 'three';

const DURATION = 12;
const RAIN_TICK_RATE = 10;
const RAIN_BASE_CELLS_PER_SECOND = 10;
const RADIUS = 1.18;
const LOGO_SCALE = 1.65;
const PITCH = 0;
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

const metalVertex = `
  uniform float uPhase;uniform float uGlitch;
  varying vec2 vUv;
  void main(){
    vUv=uv;
    vec3 p=position;
    float band=step(.94,sin(floor(uv.y*84.)+uPhase*19.));
    p.x+=uGlitch*band*sin(uv.y*157.+uPhase*23.)*.035;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }
`;
const metalFragment = `
  uniform sampler2D uMask;uniform vec2 uTexel;
  uniform vec3 uBase;uniform vec3 uEdge;uniform vec3 uShadow;uniform vec3 uAccent;
  uniform float uPhase;uniform float uBlur;uniform float uGlitch;uniform float uDepthLayer;
  varying vec2 vUv;
  float maskAt(vec2 uv){return texture2D(uMask,uv).a;}
  void main(){
    vec2 uv=vUv;
    float tear=step(.965,sin(floor(uv.y*92.)+uPhase*19.));
    uv.x+=uGlitch*tear*sin(uv.y*171.+uPhase*31.)*.012;
    float a=maskAt(uv);
    float soft=(maskAt(uv+uTexel*vec2(2.,0.))+maskAt(uv-uTexel*vec2(2.,0.))+
      maskAt(uv+uTexel*vec2(0.,2.))+maskAt(uv-uTexel*vec2(0.,2.)))*.25;
    a=mix(a,soft,uBlur*.55);
    if(a<.012)discard;
    vec2 d=uTexel*1.35;
    float dx=maskAt(uv+vec2(d.x,0.))-maskAt(uv-vec2(d.x,0.));
    float dy=maskAt(uv+vec2(0.,d.y))-maskAt(uv-vec2(0.,d.y));
    vec3 normal=normalize(vec3(-dx*5.2,dy*5.2,1.));
    float inner=min(min(maskAt(uv+vec2(d.x*1.2,0.)),maskAt(uv-vec2(d.x*1.2,0.))),
      min(maskAt(uv+vec2(0.,d.y*1.2)),maskAt(uv-vec2(0.,d.y*1.2))));
    float edge=clamp(a-inner,0.,1.);
    vec3 lightDir=normalize(vec3(-.42+.12*sin(uPhase),.58,.82));
    float diffuse=.35+.65*max(dot(normal,lightDir),0.);
    float spec=pow(max(dot(normal,normalize(lightDir+vec3(0.,0.,1.))),0.),42.);
    float studio=.5+.5*sin((uv.x*.55+uv.y*.85)*6.2831853+1.1);
    vec3 metal=mix(uShadow,uBase,clamp(diffuse*.78+studio*.28,0.,1.));
    metal=mix(metal,uEdge,edge*.22);
    metal+=uEdge*spec*.42+uAccent*spec*.12;
    float sweepCenter=mod(uPhase/6.2831853*1.65,1.65)-.35;
    float sweep=exp(-pow((uv.x*.72+uv.y*.28-sweepCenter)/.055,2.));
    metal+=uEdge*sweep*.28;
    metal=mix(metal,uShadow*.62,uDepthLayer);
    gl_FragColor=vec4(metal,a*(1.-uBlur*.12));
    #include <colorspace_fragment>
  }
`;
function metalMaterial(mask, config, depthLayer = false) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMask: { value: mask }, uTexel: { value: new THREE.Vector2(1 / mask.image.width, 1 / mask.image.height) },
      uBase: { value: new THREE.Color(config.metal.base) },
      uEdge: { value: new THREE.Color(config.metal.edge) },
      uShadow: { value: new THREE.Color(config.metal.shadow) },
      uAccent: { value: new THREE.Color(config.metal.accent) },
      uPhase: { value: 0 }, uBlur: { value: 0 }, uGlitch: { value: 0 },
      uDepthLayer: { value: depthLayer ? 1 : 0 }
    },
    vertexShader: metalVertex, fragmentShader: metalFragment,
    transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide
  });
}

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
    ctx.strokeStyle = '#080808'; ctx.fillStyle = '#080808'; ctx.lineWidth = 10;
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
    ctx.globalAlpha = 1; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(64, 64, 49, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fill(new Path2D('M78 40C70 34 60 32 51 35C38 39 30 50 31 63C32 77 44 87 58 87C63 87 68 85 72 82L65 74C62 76 59 77 55 76C47 75 41 69 40 61C39 52 45 45 54 42C61 40 68 43 73 47L78 40Z'));
    ctx.globalAlpha = 1;
    ctx.fill(new Path2D('M50 88C58 94 68 96 77 93C90 89 98 78 97 65C96 51 84 41 70 41C65 41 60 43 56 46L63 54C66 52 69 51 73 52C81 53 87 59 88 67C89 76 83 83 74 86C67 88 60 85 55 81L50 88Z'));
    ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(64, 64, 5.5, 0, TAU); ctx.fill();
  });
}

const configs = [
  {
    id: 'klapp', rain: [255, 68, 56], logo: klappLogo, decal: [1.9, 1], scaleBoost: 1.3,
    metal: { base: '#cbd2d8', edge: '#d7dde1', shadow: '#4c545d', accent: '#df2a20' }
  },
  {
    id: 'trust', rain: [199, 161, 90], logo: trustLogo, decal: [1.3, 1.3],
    metal: { base: '#c7a15a', edge: '#e2c98f', shadow: '#493319', accent: '#e0bd78' }
  },
  {
    id: 'meso', rain: [244, 244, 241], logo: mesoLogo, decal: [1.23, 1.23],
    metal: { base: '#aab2b9', edge: '#c0c8ce', shadow: '#20262d', accent: '#d6e2e8' }
  }
];
const items = configs.map((config, index) => {
  const group = new THREE.Group();
  const mask = new THREE.CanvasTexture(config.logo());
  mask.magFilter = THREE.LinearFilter;
  mask.minFilter = THREE.LinearMipmapLinearFilter;
  mask.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const geometry = new THREE.PlaneGeometry(config.decal[0], config.decal[1]);
  const depthMaterial = metalMaterial(mask, config, true);
  const logoMaterial = metalMaterial(mask, config);
  const depth = new THREE.Mesh(geometry, depthMaterial);
  depth.position.set(.009, -.01, -.04); depth.renderOrder = 1;
  depth.visible = config.id !== 'klapp';
  const logo = new THREE.Mesh(geometry, logoMaterial); logo.renderOrder = 2;
  group.add(depth, logo); scene.add(group);
  const baseScale = LOGO_SCALE * (config.scaleBoost ?? 1);
  return {
    ...config, group, logoMaterial, depthMaterial, materials: [depthMaterial, logoMaterial],
    base: new THREE.Vector3(), screen: { x: 0, y: 0, radius: 0 }, baseScale,
    scale: baseScale, target: baseScale, phase: index * TAU / 3, blur: 0, glitch: 0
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
  const spacing = RADIUS * (verticalLayout ? 2.26 : 3.15);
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
    edge.set(item.decal[0] / 2, 0, 0).applyMatrix4(item.group.matrixWorld).project(camera);
    const halfWidth = Math.max(44, Math.abs(edge.x - projected.x) * width * .5);
    edge.set(0, item.decal[1] / 2, 0).applyMatrix4(item.group.matrixWorld).project(camera);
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
  scales: {}, blurs: {}, glitches: {}, cameraPitch: 0, logoScale: LOGO_SCALE, renderer: 'Three.js WebGL',
  style: 'jewel-metallic-logos', metallicLogos: true, plaques: false, hemispheres: false,
  logoTreatment: 'fine-jewellery-polished-metal', pixelLogos: false, metalLayers: 2,
  thickWhiteOutline: false, klappDepthLayer: false,
  frontalLogos: true, singlePlane: true, klappScaleBoost: 1.3,
  rainWords: WORDS.length, rainDrops: streams.length,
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
    }
    item.group.rotation.set(0, 0, 0);
    item.blur = Math.pow(Math.max(0, Math.sin(phase * (index + 2) + item.phase + .6)), 22) * .82;
    item.glitch = Math.pow(Math.max(0, Math.sin(phase * (index + 3) + item.phase - .8)), 30);
    item.scale = snap || captureMode || reducedMotion.matches ? item.target : THREE.MathUtils.damp(item.scale, item.target, 10, dt);
    item.group.scale.setScalar(item.scale);
    item.materials.forEach(material => {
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
  const activate = () => { item.target = item.baseScale * 1.07; if (captureMode || reducedMotion.matches) renderAt(currentTime, 0, true); };
  const release = () => { item.target = item.baseScale; if (captureMode || reducedMotion.matches) renderAt(currentTime, 0, true); };
  link.addEventListener('pointerenter', activate);
  link.addEventListener('pointerleave', release);
  link.addEventListener('focus', activate);
  link.addEventListener('blur', release);
  link.addEventListener('pointerdown', () => { item.target = item.baseScale * 1.035; });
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
