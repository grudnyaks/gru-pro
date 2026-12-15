import * as THREE from 'three';

const DURATION = 12;
const RADIUS = 1.18;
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

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setClearColor(0x000000, 1);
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
    p.x+=sin(uPhase*13.+aRandom*6.2831853)*.0022;
    p.y+=cos(uPhase*17.+aRandom*6.2831853)*.0018;
    float band=step(.76,sin(floor(position.y*31.)+uPhase*19.+aRandom*4.));
    p.x+=uGlitch*band*(aRandom-.5)*.16;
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
function hemispherePixels(random) {
  const points = emptyPixels(), step = .018;
  for (let y = -RADIUS; y <= RADIUS; y += step) {
    for (let x = -RADIUS; x <= RADIUS; x += step) {
      const px = x + (random() - .5) * step * .34;
      const py = y + (random() - .5) * step * .34;
      const d2 = px * px + py * py;
      if (d2 > RADIUS * RADIUS) continue;
      const z = Math.sqrt(RADIUS * RADIUS - d2);
      const nx = px / RADIUS, ny = py / RADIUS, nz = z / RADIUS;
      const diffuse = Math.max(0, nx * -.34 + ny * .48 + nz * .81);
      const rim = Math.pow(1 - nz, 2) * .15;
      points.positions.push(px, py, z);
      points.sizes.push(.020 + random() * .007);
      points.randoms.push(random());
      points.lights.push(Math.min(1, .18 + diffuse * .82 + rim));
    }
  }
  return points;
}
function logoPixels(canvas, config, random) {
  const points = emptyPixels(), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const w = config.decal[0], h = config.decal[1], step = .0095, centerY = RADIUS * .08;
  for (let y = -h / 2; y <= h / 2; y += step) {
    for (let x = -w / 2; x <= w / 2; x += step) {
      const px = Math.min(canvas.width - 1, Math.max(0, Math.floor((x / w + .5) * canvas.width)));
      const py = Math.min(canvas.height - 1, Math.max(0, Math.floor((.5 - y / h) * canvas.height)));
      if (data[(py * canvas.width + px) * 4 + 3] < 100) continue;
      const wx = x + (random() - .5) * step * .16, wy = y + centerY;
      const z = Math.sqrt(Math.max(.001, RADIUS * RADIUS - wx * wx - wy * wy)) + .018;
      points.positions.push(wx, wy, z);
      points.sizes.push(.0105 + random() * .0035);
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
  const surfaceData = hemispherePixels(random);
  const logoData = logoPixels(config.logo(), config, random);
  totalPixels += surfaceData.sizes.length + logoData.sizes.length;
  const surface = new THREE.Points(geometryFrom(surfaceData), surfaceMaterial);
  const logo = new THREE.Points(geometryFrom(logoData), logoMaterial);
  logo.renderOrder = 2;
  group.add(surface, logo); scene.add(group);
  return {
    ...config, group, surfaceMaterial, logoMaterial,
    base: new THREE.Vector3(), screen: { x: 0, y: 0, radius: 0 },
    scale: 1, target: 1, phase: index * TAU / 3, blur: 0, glitch: 0
  };
});

/* Линии KLAPP и Mesoestetic, категории домашнего ухода и профессиональной заботы. */
const WORDS = [
  'a classic', 'c pure', 'beta glucan', 'immun', 'x-treme', 'exogen',
  'cell pro', 'hyaluronic', 'retinol mlp', 'asa peel', 'clean&active',
  'caviar power', 'clinical care', 'mlp cleansing', 'sun protection',
  'niacinamide', 'problem skin care', 'skin boost', 'skin natural',
  'skinconcellular', 'stri-pexan', 'ultimate skincare', 'vitamin c',
  'age element', 'blemiderm', 'cleansing solutions', 'cosmelan',
  'global antiaging solutions', 'mesopeel', 'melan tran3x', 'mesoprotech',
  'moisturising solutions', 'sensitive skin solutions', 'skinretin',
  'tricology', 'woman care solutions', 'доверие', 'экономика',
  'рекомендации', 'уход', 'забота', 'снятие блоков',
  'повышение уверенности', 'крем', 'сыворотка', 'маска', 'очищение',
  'тоник', 'крем для век', 'качественный уход', 'профессиональный уход',
  'индивидуальный подход', 'бережная забота', 'забота косметолога',
  'здоровье кожи', 'сияние кожи', 'глубокое увлажнение',
  'восстановление кожи', 'защита кожи', 'комфорт кожи',
  'внимание к деталям', 'грамотный подбор', 'персональная схема',
  'деликатный уход', 'домашний уход', 'поддержание результата',
  'увлажнение', 'питание', 'ровный тон', 'упругость', 'гладкость'
];
const rainCanvas = document.createElement('canvas');
const rainContext = rainCanvas.getContext('2d');
const rainTexture = new THREE.CanvasTexture(rainCanvas);
rainTexture.colorSpace = THREE.SRGBColorSpace;
rainTexture.minFilter = THREE.LinearFilter; rainTexture.magFilter = THREE.LinearFilter;
rainTexture.generateMipmaps = false;
const GLYPHS = [...'01アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ<>+*#=/'];
let streams = [], rainDpr = 1, rainColumns = 0;
function resetRain() {
  const width = innerWidth, height = innerHeight;
  rainDpr = Math.min(devicePixelRatio, 1.5);
  rainCanvas.width = Math.round(width * rainDpr); rainCanvas.height = Math.round(height * rainDpr);
  rainContext.setTransform(rainDpr, 0, 0, rainDpr, 0, 0);
  const random = seededRandom(26051986 + width * 7 + height * 13);
  const columnWidth = verticalLayout ? 18 : 20;
  rainColumns = Math.ceil(width / columnWidth);
  streams = [];
  for (let column = 0; column < rainColumns; column++) {
    if (random() < .05) continue;
    const count = random() > .52 ? 2 : 1;
    for (let row = 0; row < count; row++) {
      const size = 9.8 + random() * 2.1;
      const cell = size * (1.18 + random() * .12);
      const length = 26 + Math.floor(random() * 50);
      const fittingWords = WORDS.filter(word => [...word].length <= length - 5);
      const word = [...fittingWords[Math.floor(random() * fittingWords.length)]];
      const span = length * cell;
      const range = height + span + cell * 2;
      const glyphs = Array.from({ length: length + 1 }, () => GLYPHS[Math.floor(random() * GLYPHS.length)]);
      const wordStart = 2 + Math.floor(random() * Math.max(1, length - word.length - 3));
      streams.push({
        x: column * columnWidth + columnWidth / 2 + (random() - .5) * 2,
        offset: random() * range, range, cycles: 1 + Math.floor(random() * 2),
        phase: random() * TAU, size, cell, length, glyphs, word, wordStart,
        alpha: .56 + random() * .38, seed: Math.floor(random() * 4096)
      });
    }
  }
  if (window.__CATALOG_STATE__) {
    Object.assign(window.__CATALOG_STATE__, {
      rainDrops: streams.length, rainStreams: streams.length, rainColumns,
      rainGlyphs: streams.reduce((sum, stream) => sum + stream.glyphs.length, 0),
      verticalRain: true
    });
  }
}
function rainZone(x, y) {
  let selected = 0, distance = Infinity;
  items.forEach((item, i) => {
    const d = Math.abs((verticalLayout ? y - item.screen.y : x - item.screen.x));
    if (d < distance) { distance = d; selected = i; }
  });
  return configs[selected].rain;
}
function streamGlyph(stream, j, tick) {
  const wordIndex = stream.word.length - 1 - (j - stream.wordStart);
  if (wordIndex >= 0 && wordIndex < stream.word.length) return stream.word[wordIndex];
  if (j > 1 && (j * 17 + stream.seed + tick) % 9 === 0) {
    return GLYPHS[(j * 31 + stream.seed + tick * 13) % GLYPHS.length];
  }
  return stream.glyphs[j];
}
function drawRain(t) {
  const width = innerWidth, height = innerHeight;
  const phase = t / DURATION, tick = Math.floor(t * 9);
  rainContext.globalAlpha = 1; rainContext.fillStyle = '#000000';
  rainContext.fillRect(0, 0, width, height);
  rainContext.textBaseline = 'middle'; rainContext.textAlign = 'center';
  streams.forEach(stream => {
    const headY = ((stream.offset + phase * stream.cycles * stream.range) % stream.range) - stream.cell;
    const x = stream.x + Math.sin(phase * TAU + stream.phase) * .65;
    rainContext.font = `500 ${stream.size}px "SFMono-Regular",Consolas,"Liberation Mono",monospace`;
    for (let j = stream.length; j >= 0; j--) {
      const y = headY - j * stream.cell;
      if (y < -stream.cell || y > height + stream.cell) continue;
      const rgb = rainZone(x, y), color = `${rgb[0]},${rgb[1]},${rgb[2]}`;
      if (j === 0) {
        const head = rgb.map(value => Math.round(value + (255 - value) * .42)).join(',');
        rainContext.font = `700 ${stream.size + .7}px "SFMono-Regular",Consolas,"Liberation Mono",monospace`;
        rainContext.shadowColor = `rgba(${color},.9)`;
        rainContext.shadowBlur = stream.size * 1.1;
        rainContext.fillStyle = `rgba(${head},${Math.min(1, stream.alpha + .25)})`;
      } else {
        const fade = Math.pow(1 - j / (stream.length + 1), 1.02);
        rainContext.shadowBlur = 0;
        rainContext.fillStyle = `rgba(${color},${stream.alpha * fade})`;
      }
      rainContext.fillText(streamGlyph(stream, j, tick), x, y);
    }
  });
  rainContext.shadowBlur = 0; rainContext.globalAlpha = 1;
  rainTexture.needsUpdate = true;
}

const orbUniforms = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()];
const rainMaterial = new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: {
    tRain: { value: rainTexture }, uAspect: { value: 1 },
    uPhase: { value: 0 }, uOrbs: { value: orbUniforms }
  },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `
    precision highp float;
    varying vec2 vUv;uniform sampler2D tRain;uniform float uAspect;uniform float uPhase;uniform vec4 uOrbs[3];
    void main(){
      vec2 warped=vUv;
      for(int i=0;i<3;i++){
        vec2 center=uOrbs[i].xy;float radius=uOrbs[i].z;
        vec2 delta=warped-center;delta.x*=uAspect;float d=length(delta);
        float inner=smoothstep(radius*.48,radius*.88,d);
        float outer=1.-smoothstep(radius*.88,radius*1.85,d);
        float field=inner*outer;
        vec2 direction=delta/max(d,.0001);
        vec2 tangent=vec2(-direction.y,direction.x);
        float side=sign(delta.x+.0001);
        warped+=vec2(tangent.x*side/uAspect,tangent.y*side)*field*radius*.19;
        warped.x+=sin(warped.y*290.+uPhase*23.+float(i))*field*.0022/uAspect;
      }
      vec3 color=texture2D(tRain,clamp(warped,vec2(.001),vec2(.999))).rgb;
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }
  `
});
const rainScene = new THREE.Scene();
const rainCamera = new THREE.Camera();
const rainQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), rainMaterial);
rainQuad.frustumCulled = false; rainScene.add(rainQuad);

function resize() {
  const width = innerWidth, height = innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  rainMaterial.uniforms.uAspect.value = camera.aspect;
  verticalLayout = width <= 640 || camera.aspect < .95;
  const spacing = RADIUS * (verticalLayout ? 2.58 : 2.78);
  items.forEach((item, i) => {
    const offset = i - 1;
    item.base.set(verticalLayout ? 0 : offset * spacing, verticalLayout ? -offset * spacing : 0, 0);
  });
  const span = (items.length - 1) * spacing + RADIUS * 2;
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
    edge.set(RADIUS, 0, 0).applyMatrix4(item.group.matrixWorld).project(camera);
    const x = (projected.x * .5 + .5) * width;
    const y = (-projected.y * .5 + .5) * height;
    const radius = Math.max(44, Math.abs(edge.x - projected.x) * width * .62);
    const link = links[i];
    link.style.width = link.style.height = `${radius * 2}px`;
    link.style.transform = `translate3d(${x - radius}px,${y - radius}px,0)`;
    item.screen.x = x; item.screen.y = y; item.screen.radius = radius;
    orbUniforms[i].set(x / width, 1 - y / height, radius / height, 1 + Math.max(0, item.scale - 1) * 4);
  });
}

window.__CATALOG_STATE__ = {
  scales: {}, blurs: {}, cameraPitch: 6, renderer: 'Three.js WebGL',
  style: 'matrix-pixel-hemispheres', hemispheres: true,
  pixels: totalPixels, rainWords: WORDS.length, rainDrops: streams.length,
  rainStreams: streams.length, rainColumns, rainGlyphs: 0, verticalRain: true,
  flowAround: true, electronicInterference: true, drawCalls: 0, triangles: 0
};
function renderAt(t, dt = 0, snap = false) {
  currentTime = t;
  const cycleTime = ((t % DURATION) + DURATION) % DURATION;
  const phase = cycleTime / DURATION * TAU;
  items.forEach((item, index) => {
    item.group.position.copy(item.base);
    item.blur = 0; item.glitch = 0;
    if (!reducedMotion.matches) {
      item.group.position.y += Math.sin(phase + item.phase) * .025;
      item.group.rotation.y = Math.sin(phase + item.phase) * .018;
      item.group.rotation.x = Math.cos(phase + item.phase) * .007;
      item.blur = Math.pow(Math.max(0, Math.sin(phase * (index + 2) + item.phase + .6)), 22) * .82;
      item.glitch = Math.pow(Math.max(0, Math.sin(phase * (index + 3) + item.phase - .8)), 30);
    }
    item.scale = snap || captureMode || reducedMotion.matches ? item.target : THREE.MathUtils.damp(item.scale, item.target, 10, dt);
    item.group.scale.setScalar(item.scale);
    [item.surfaceMaterial, item.logoMaterial].forEach(material => {
      material.uniforms.uPhase.value = phase;
      material.uniforms.uBlur.value = item.blur;
      material.uniforms.uGlitch.value = item.glitch;
    });
    window.__CATALOG_STATE__.scales[item.id] = item.scale;
    window.__CATALOG_STATE__.blurs[item.id] = item.blur;
  });
  updateLinks(); drawRain(cycleTime);
  rainMaterial.uniforms.uPhase.value = phase;
  renderer.info.reset();
  renderer.setRenderTarget(null); renderer.clear(true, true, true);
  renderer.render(rainScene, rainCamera);
  renderer.clearDepth(); renderer.render(scene, camera);
  window.__CATALOG_STATE__.drawCalls = renderer.info.render.calls;
  window.__CATALOG_STATE__.triangles = renderer.info.render.triangles;
}

links.forEach((link, i) => {
  const item = items[i];
  const activate = () => { item.target = 1.07; if (captureMode || reducedMotion.matches) renderAt(currentTime, 0, true); };
  const release = () => { item.target = 1; if (captureMode || reducedMotion.matches) renderAt(currentTime, 0, true); };
  link.addEventListener('pointerenter', activate);
  link.addEventListener('pointerleave', release);
  link.addEventListener('focus', activate);
  link.addEventListener('blur', release);
  link.addEventListener('pointerdown', () => { item.target = 1.035; });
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
