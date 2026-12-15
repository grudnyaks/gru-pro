import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const DURATION = 12;
const RADIUS = 1.18;
const PITCH = 16 * Math.PI / 180;
const TAU = Math.PI * 2;
const params = new URLSearchParams(location.search);
let captureMode = params.has('capture');
let currentTime = Number(params.get('t')) || 0;
let raf = 0;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = document.querySelector('#scene');
const root = document.documentElement;
const links = [...document.querySelectorAll('.catalog .orb')];
const soundButton = document.querySelector('#sound');

function seededRandom(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setClearColor(0x000000, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.info.autoReset = false;
renderer.autoClear = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
const pmrem = new THREE.PMREMGenerator(renderer);
const room = new RoomEnvironment();
const environment = pmrem.fromScene(room, 0.04);
scene.environment = environment.texture;
scene.environmentIntensity = 0.38;
room.dispose();
pmrem.dispose();

const key = new THREE.DirectionalLight(0xffffff, 2.8);
key.position.set(-4.5, 7, 6);
scene.add(key);
const fill = new THREE.HemisphereLight(0xe8edff, 0x030303, 0.5);
scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 1.15);
rim.position.set(4, 2, -4);
scene.add(rim);

const spaceTarget = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, stencilBuffer: false });
const spaceScene = new THREE.Scene();
const spaceCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
spaceCamera.position.z = 2;
const nebulaMaterial = new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false, toneMapped: false,
  uniforms: { uPhase: { value: 0 }, uAspect: { value: 1 } },
  vertexShader: `
    varying vec2 vUv;
    void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}
  `,
  fragmentShader: `
    precision highp float;
    varying vec2 vUv;
    uniform float uPhase;
    uniform float uAspect;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
    }
    float fbm(vec2 p){
      float v=0.,a=.52;mat2 r=mat2(.80,.60,-.60,.80);
      for(int i=0;i<5;i++){v+=a*noise(p);p=r*p*2.03+13.7;a*=.49;}
      return v;
    }
    void main(){
      vec2 p=(vUv-.5)*vec2(uAspect,1.);
      vec2 drift=vec2(cos(uPhase),sin(uPhase))*.035;
      float veil=fbm(p*2.15+drift+vec2(2.1,-1.7));
      float detail=fbm(p*4.4-drift*.7+veil*1.35);
      float blue=pow(smoothstep(.30,.91,veil),2.15);
      float violet=pow(smoothstep(.40,.94,detail),2.5);
      float gold=pow(smoothstep(.48,.93,fbm(p*3.1+vec2(-3.2,2.4)-drift)),3.1);
      vec3 color=vec3(.00035,.00055,.0012);
      color+=vec3(.020,.038,.095)*blue;
      color+=vec3(.055,.017,.078)*violet*(.35+.65*blue);
      color+=vec3(.042,.025,.012)*gold*.32;
      float vignette=1.-smoothstep(.28,1.12,length(p*vec2(.74,1.)));
      color*=.58+.42*vignette;
      gl_FragColor=vec4(color,1.);
    }
  `
});
const nebula = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), nebulaMaterial);
nebula.frustumCulled = false;
spaceScene.add(nebula);

const starRandom = seededRandom(850126);
const starPositions = [], starSizes = [], starPhases = [], starColors = [];
const constellationLines = [];
function addStar(x, y, size, brightness, tint = 0) {
  starPositions.push(x, y, 0);
  starSizes.push(size);
  starPhases.push(starRandom() * TAU);
  starColors.push(brightness * (1 - tint * .25), brightness * (1 - tint * .08), brightness * (1 + tint * .18));
}
for (let i = 0; i < 720; i++) {
  const x = starRandom() * 2 - 1, y = starRandom() * 2 - 1;
  const bright = .18 + Math.pow(starRandom(), 4) * .68;
  addStar(x, y, .7 + Math.pow(starRandom(), 5) * 2.8, bright, starRandom());
}
const constellationCenters = [[-.74,.61],[.68,.64],[-.68,-.62],[.73,-.55]];
constellationCenters.forEach(([cx, cy], cluster) => {
  let previous = null, first = null;
  const count = 5 + (cluster % 2);
  for (let j = 0; j < count; j++) {
    const angle = j * 1.17 + cluster * .63;
    const spread = .055 + starRandom() * .07;
    const point = [cx + Math.cos(angle) * spread * (1.1 + j * .08), cy + Math.sin(angle) * spread];
    addStar(point[0], point[1], 2.3 + starRandom() * 1.25, .82, .65);
    if (previous) constellationLines.push(...previous, 0, ...point, 0);
    if (!first) first = point;
    previous = point;
  }
  constellationLines.push(...previous, 0, ...first, 0);
});
const field = new THREE.Group();
const starGeometry = new THREE.BufferGeometry();
starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
starGeometry.setAttribute('aSize', new THREE.Float32BufferAttribute(starSizes, 1));
starGeometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(starPhases, 1));
starGeometry.setAttribute('aColor', new THREE.Float32BufferAttribute(starColors, 3));
const starMaterial = new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  uniforms: { uPhase: { value: 0 }, uPixelRatio: { value: renderer.getPixelRatio() } },
  vertexShader: `
    attribute float aSize;attribute float aPhase;attribute vec3 aColor;
    uniform float uPhase;uniform float uPixelRatio;
    varying vec3 vColor;varying float vAlpha;
    void main(){
      vColor=aColor;vAlpha=.72+.28*sin(uPhase+aPhase);
      gl_PointSize=aSize*uPixelRatio*(.88+.12*sin(uPhase+aPhase));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }
  `,
  fragmentShader: `
    varying vec3 vColor;varying float vAlpha;
    void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.06,d)*vAlpha;gl_FragColor=vec4(vColor,a);}
  `
});
const stars = new THREE.Points(starGeometry, starMaterial);
stars.renderOrder = 2;
field.add(stars);
const lineGeometry = new THREE.BufferGeometry();
lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(constellationLines, 3));
const lines = new THREE.LineSegments(lineGeometry, new THREE.LineBasicMaterial({
  color: 0x7d91bd, transparent: true, opacity: .17, blending: THREE.AdditiveBlending,
  depthTest: false, depthWrite: false, toneMapped: false
}));
lines.renderOrder = 1;
field.add(lines);
spaceScene.add(field);

const orbUniforms = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()];
const lensMaterial = new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: { tSpace: { value: spaceTarget.texture }, uAspect: { value: 1 }, uOrbs: { value: orbUniforms } },
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader: `
    precision highp float;
    varying vec2 vUv;uniform sampler2D tSpace;uniform float uAspect;uniform vec4 uOrbs[3];
    void main(){
      vec2 warped=vUv;float fringe=0.;
      for(int i=0;i<3;i++){
        vec2 center=uOrbs[i].xy;float radius=uOrbs[i].z;
        vec2 delta=warped-center;delta.x*=uAspect;float d=length(delta);
        float inner=smoothstep(radius*.76,radius*1.02,d);
        float outer=1.-smoothstep(radius*1.02,radius*2.45,d);
        float ring=inner*outer;
        vec2 direction=delta/max(d,.0001);
        float bend=ring*radius*.075*uOrbs[i].w;
        warped-=vec2(direction.x/uAspect,direction.y)*bend;
        fringe+=ring*.0014;
      }
      vec2 chroma=normalize(warped-.5+.0001)*fringe;
      vec3 color;
      color.r=texture2D(tSpace,warped+chroma).r;
      color.g=texture2D(tSpace,warped).g;
      color.b=texture2D(tSpace,warped-chroma).b;
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
});
const lensScene = new THREE.Scene();
const lensCamera = new THREE.Camera();
const lensQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lensMaterial);
lensQuad.frustumCulled = false;
lensScene.add(lensQuad);

function canvasTexture(width, height, paint) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  const ctx = c.getContext('2d');
  paint(ctx, width, height);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return texture;
}

function spacedText(ctx, text, x, y, spacing) {
  const widths = [...text].map(ch => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (text.length - 1);
  let cursor = x - total / 2;
  [...text].forEach((ch, i) => { ctx.fillText(ch, cursor + widths[i] / 2, y); cursor += widths[i] + spacing; });
}

function klappLogo() {
  return canvasTexture(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 190px Arial, sans-serif'; ctx.fillText('KLAPP', w / 2, h * 0.43);
    ctx.font = '400 66px Arial, sans-serif'; spacedText(ctx, 'PRO', w / 2, h * 0.72, 18);
  });
}

function mesoLogo() {
  return canvasTexture(512, 512, ctx => {
    ctx.strokeStyle = '#080808'; ctx.fillStyle = '#080808'; ctx.lineWidth = 24;
    ctx.strokeRect(44, 44, 424, 424);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = '700 184px Arial, sans-serif'; ctx.fillText('Me', 91, 350);
    ctx.textAlign = 'right'; ctx.font = '700 46px Arial, sans-serif'; ctx.fillText('85', 424, 111);
    ctx.textAlign = 'left'; ctx.font = '600 31px Arial, sans-serif'; ctx.fillText('mesoestetic', 96, 424);
  });
}

function trustLogo() {
  return canvasTexture(512, 512, ctx => {
    const gold = '#c7a15a'; ctx.scale(4, 4); ctx.strokeStyle = gold; ctx.fillStyle = gold;
    ctx.globalAlpha = 0.9; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(64, 64, 49, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 0.92;
    ctx.fill(new Path2D('M78 40C70 34 60 32 51 35C38 39 30 50 31 63C32 77 44 87 58 87C63 87 68 85 72 82L65 74C62 76 59 77 55 76C47 75 41 69 40 61C39 52 45 45 54 42C61 40 68 43 73 47L78 40Z'));
    ctx.globalAlpha = 0.78;
    ctx.fill(new Path2D('M50 88C58 94 68 96 77 93C90 89 98 78 97 65C96 51 84 41 70 41C65 41 60 43 56 46L63 54C66 52 69 51 73 52C81 53 87 59 88 67C89 76 83 83 74 86C67 88 60 85 55 81L50 88Z'));
    ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(64, 64, 5.5, 0, TAU); ctx.fill();
  });
}

function glowTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,.8)');
    g.addColorStop(0.32, 'rgba(255,255,255,.62)');
    g.addColorStop(0.48, 'rgba(255,255,255,.42)');
    g.addColorStop(0.64, 'rgba(255,255,255,.21)');
    g.addColorStop(0.79, 'rgba(255,255,255,.075)');
    g.addColorStop(0.92, 'rgba(255,255,255,.018)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

const haloMap = glowTexture();
const configs = [
  { id: 'klapp', color: '#df2a20', glow: '#ff4438', roughness: 0.29, metalness: 0.1, clearcoat: 0.72, logo: klappLogo, decal: [1.55, 0.78] },
  { id: 'trust', color: '#181818', glow: '#c7a15a', roughness: 0.36, metalness: 0.38, clearcoat: 0.55, logo: trustLogo, decal: [1.1, 1.1] },
  { id: 'meso', color: '#f4f4f1', glow: '#ffffff', roughness: 0.27, metalness: 0.04, clearcoat: 0.65, logo: mesoLogo, decal: [1.02, 1.02] }
];

const items = configs.map((config, index) => {
  const group = new THREE.Group();
  const material = new THREE.MeshPhysicalMaterial({
    color: config.color, roughness: config.roughness, metalness: config.metalness,
    clearcoat: config.clearcoat, clearcoatRoughness: 0.16, envMapIntensity: 0.8
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 96, 64), material);
  sphere.updateMatrixWorld(true);
  group.add(sphere);
  const decalMaterial = new THREE.MeshBasicMaterial({
    map: config.logo(), transparent: true, depthWrite: false, depthTest: true,
    polygonOffset: true, polygonOffsetFactor: -4, toneMapped: false
  });
  const decal = new THREE.Mesh(
    new DecalGeometry(sphere, new THREE.Vector3(0, RADIUS * 0.08, RADIUS), new THREE.Euler(0, 0, 0), new THREE.Vector3(config.decal[0], config.decal[1], RADIUS * 1.4)),
    decalMaterial
  );
  decal.renderOrder = 2;
  group.add(decal);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloMap, color: config.glow, transparent: true, opacity: .58,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true
  }));
  halo.position.z = -RADIUS * .52;
  halo.scale.setScalar(RADIUS * 5.5);
  halo.renderOrder = 1;
  group.add(halo);
  scene.add(group);
  return { ...config, group, sphere, halo, base: new THREE.Vector3(), scale: 1, target: 1, phase: index * TAU / 3 };
});

function resize() {
  const width = innerWidth, height = innerHeight;
  renderer.setSize(width, height, false);
  const ratio = renderer.getPixelRatio();
  spaceTarget.setSize(Math.round(width * ratio), Math.round(height * ratio));
  starMaterial.uniforms.uPixelRatio.value = ratio;
  camera.aspect = width / height;
  const aspect = camera.aspect;
  nebulaMaterial.uniforms.uAspect.value = aspect;
  lensMaterial.uniforms.uAspect.value = aspect;
  spaceCamera.left = -aspect; spaceCamera.right = aspect;
  spaceCamera.updateProjectionMatrix();
  field.scale.x = aspect;
  const vertical = width <= 640 || camera.aspect < 0.95;
  const spacing = RADIUS * (vertical ? 2.58 : 2.78);
  items.forEach((item, i) => {
    const offset = i - 1;
    item.base.set(vertical ? 0 : offset * spacing, vertical ? -offset * spacing : 0, 0);
  });
  const span = (items.length - 1) * spacing + RADIUS * 2;
  const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const horizontalSpan = vertical ? RADIUS * 2 : span;
  const horizontalDistance = horizontalSpan / (vertical ? 0.62 : 0.8) / (2 * tangent * camera.aspect);
  const verticalDistance = vertical ? span / 0.8 / (2 * tangent) : RADIUS * 2 / 0.42 / (2 * tangent);
  const distance = Math.max(horizontalDistance, verticalDistance) * 1.04;
  camera.position.set(0, Math.sin(PITCH) * distance, Math.cos(PITCH) * distance);
  camera.lookAt(0, 0, 0);
  camera.near = 0.1; camera.far = distance * 6;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

const projected = new THREE.Vector3();
const edge = new THREE.Vector3();
function updateLinks() {
  const width = innerWidth, height = innerHeight;
  items.forEach((item, i) => {
    item.group.updateMatrixWorld(true);
    projected.setFromMatrixPosition(item.group.matrixWorld).project(camera);
    edge.set(RADIUS, 0, 0).applyMatrix4(item.group.matrixWorld).project(camera);
    const x = (projected.x * 0.5 + 0.5) * width;
    const y = (-projected.y * 0.5 + 0.5) * height;
    const radius = Math.max(44, Math.abs(edge.x - projected.x) * width * 0.62);
    const link = links[i];
    link.style.width = link.style.height = `${radius * 2}px`;
    link.style.transform = `translate3d(${x - radius}px,${y - radius}px,0)`;
    orbUniforms[i].set(x / width, 1 - y / height, radius / height, 1 + Math.max(0, item.scale - 1) * 4);
  });
}

let audioContext = null, masterGain = null, audioOn = false, audioBusy = false;
function createAmbientAudio() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) throw new Error('Web Audio unavailable');
  audioContext = new AudioContextClass();
  masterGain = audioContext.createGain();
  masterGain.gain.value = 0;
  const filter = audioContext.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 760; filter.Q.value = .5;
  filter.connect(masterGain); masterGain.connect(audioContext.destination);
  [55, 82.4069, 110, 146.8324, 174.6141].forEach((frequency, i) => {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const panner = audioContext.createStereoPanner();
    oscillator.type = i < 2 ? 'sine' : 'triangle';
    oscillator.frequency.value = frequency;
    oscillator.detune.value = (i - 2) * 1.7;
    gain.gain.value = i < 2 ? .032 : .013;
    panner.pan.value = (i - 2) * .19;
    oscillator.connect(gain); gain.connect(panner); panner.connect(filter);
    oscillator.start();
  });
  const lfo = audioContext.createOscillator(), lfoGain = audioContext.createGain();
  lfo.frequency.value = .05; lfoGain.gain.value = 150;
  lfo.connect(lfoGain); lfoGain.connect(filter.frequency); lfo.start();
}
async function startAudio() {
  if (audioBusy || audioOn) return;
  audioBusy = true;
  try {
    if (!audioContext) createAmbientAudio();
    await audioContext.resume();
    masterGain.gain.cancelScheduledValues(audioContext.currentTime);
    masterGain.gain.setTargetAtTime(.24, audioContext.currentTime, .8);
    audioOn = true;
    soundButton.classList.add('on');
    soundButton.setAttribute('aria-label', 'Выключить космическую музыку');
    soundButton.setAttribute('aria-pressed', 'true');
    window.__CATALOG_STATE__.audio = 'playing';
  } catch (_) {
    window.__CATALOG_STATE__.audio = 'unavailable';
  } finally { audioBusy = false; }
}
async function stopAudio() {
  if (!audioContext || audioBusy) return;
  audioBusy = true; audioOn = false;
  masterGain.gain.cancelScheduledValues(audioContext.currentTime);
  masterGain.gain.setTargetAtTime(0, audioContext.currentTime, .16);
  soundButton.classList.remove('on');
  soundButton.setAttribute('aria-label', 'Включить космическую музыку');
  soundButton.setAttribute('aria-pressed', 'false');
  window.__CATALOG_STATE__.audio = 'muted';
  setTimeout(() => { if (!audioOn) audioContext.suspend(); audioBusy = false; }, 650);
}
soundButton.addEventListener('click', event => { event.stopPropagation(); if (audioOn) stopAudio(); else startAudio(); });
document.addEventListener('pointerdown', event => { if (!soundButton.contains(event.target)) startAudio(); });
document.addEventListener('keydown', event => { if (event.target !== soundButton && !event.metaKey && !event.ctrlKey && !event.altKey) startAudio(); });
document.addEventListener('visibilitychange', () => {
  if (!audioContext || !audioOn) return;
  if (document.hidden) audioContext.suspend(); else audioContext.resume();
});

window.__CATALOG_STATE__ = {
  scales: {}, cameraPitch: 16, renderer: 'Three.js WebGL', drawCalls: 0, triangles: 0,
  stars: starSizes.length, constellations: constellationCenters.length, lensing: true, audio: 'waiting'
};
function renderAt(t, dt = 0, snap = false) {
  currentTime = t;
  const cycleTime = ((t % DURATION) + DURATION) % DURATION;
  const phase = cycleTime / DURATION * TAU;
  nebulaMaterial.uniforms.uPhase.value = phase;
  starMaterial.uniforms.uPhase.value = phase;
  items.forEach(item => {
    item.group.position.copy(item.base);
    if (!reducedMotion.matches) {
      item.group.position.y += Math.sin(phase + item.phase) * 0.09;
      item.group.rotation.y = Math.sin(phase + item.phase) * 0.035;
      item.group.rotation.x = Math.cos(phase + item.phase) * 0.012;
    }
    item.scale = snap || captureMode || reducedMotion.matches ? item.target : THREE.MathUtils.damp(item.scale, item.target, 10, dt);
    item.group.scale.setScalar(item.scale);
    item.halo.material.opacity = .62 + Math.max(0, item.scale - 1) * 1.6;
    window.__CATALOG_STATE__.scales[item.id] = item.scale;
  });
  updateLinks();
  renderer.info.reset();
  renderer.setRenderTarget(spaceTarget);
  renderer.clear(true, true, true);
  renderer.render(spaceScene, spaceCamera);
  renderer.setRenderTarget(null);
  renderer.clear(true, true, true);
  renderer.render(lensScene, lensCamera);
  renderer.clearDepth();
  renderer.render(scene, camera);
  window.__CATALOG_STATE__.drawCalls = renderer.info.render.calls;
  window.__CATALOG_STATE__.triangles = renderer.info.render.triangles;
}

links.forEach((link, i) => {
  const item = items[i];
  const activate = () => { item.target = 1.09; if (captureMode || reducedMotion.matches) renderAt(currentTime, 0, true); };
  const release = () => { item.target = 1; if (captureMode || reducedMotion.matches) renderAt(currentTime, 0, true); };
  link.addEventListener('pointerenter', activate);
  link.addEventListener('pointerleave', release);
  link.addEventListener('focus', activate);
  link.addEventListener('blur', release);
  link.addEventListener('pointerdown', () => { item.target = 1.045; });
  link.addEventListener('pointerup', activate);
});

let start = performance.now();
let previous = start;
function tick(now) {
  if (captureMode) return;
  const dt = Math.min((now - previous) / 1000, 0.05); previous = now;
  renderAt((now - start) / 1000, dt);
  raf = requestAnimationFrame(tick);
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
