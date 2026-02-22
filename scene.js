// ============================================================
//  Cosmic Arcana — scene.js  (Art Direction v2)
//  Glossy luxury surreal cloud world.
//  Candy palette · Pearlescent materials · Cinematic bloom.
//
//  Phase 1 → Camera inside luminous cloud layer
//  Phase 2 → Candy sky · 5 sculptural objects · idle drift
// ============================================================


// ─── Phase state ────────────────────────────────────────────

const PHASE = { CLOUD: "cloud", ASCENDING: "ascending", WORLD: "world" };
let currentPhase = PHASE.CLOUD;


// ─── Scene globals ──────────────────────────────────────────

let renderer, scene, camera, composer;
let cloudMeshes  = [];
let worldObjects = [];
let orbGlowShell = null;   // extra glow sphere around orb
let pearlMesh    = null;   // reference for iridescence shimmer
let skySphere    = null;
let worldSphere  = null;
let envTexture   = null;   // synthetic PMREM environment map

// Per-object float base Y
const objectBaseY = [];

// Hover / selection
let hoveredObject  = null;
let selectedObject = null;
const objectTargetScale    = new Map();
const objectTargetEmissive = new Map();

// Ascension
let ascensionStart = null;
const ASCENSION_DURATION = 5000;

// Camera lerp target
const cameraTarget = { x: 0, y: 0, z: 6 };

// Fog
let fogDensityTarget = 0.016;

// Mouse NDC
const mouse    = new THREE.Vector2(-9999, -9999);
const raycaster = new THREE.Raycaster();

const clock = new THREE.Clock();

// ─── Card system globals ─────────────────────────────────────

let bloomPass           = null;   // stored in initPostProcessing for lerp
let bloomStrengthTarget = 0.50;

let tarotCards       = [];   // loaded from data/cards.json
let cardMeshes       = [];   // active card THREE.Mesh objects in scene
let cardParticles    = [];   // active THREE.Points convergence systems
let cardOutlines     = [];   // active THREE.Line glow frames
let cardSweeps       = [];   // active light-sweep child meshes
let cardRevealActive = false;
let hoveredCard      = null;


// ─── Utilities ──────────────────────────────────────────────

function lerp(a, b, t) { return a + (b - a) * t; }
function easeInOut(t)   { return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t; }
function clamp(v, lo, hi) { return Math.min(Math.max(v, lo), hi); }


// ─── 1. Renderer ────────────────────────────────────────────

function initRenderer() {
  renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.physicallyCorrectLights = true;
  renderer.toneMapping      = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type    = THREE.PCFSoftShadowMap;
  // Required for MeshPhysicalMaterial transmission
  renderer.outputEncoding   = THREE.sRGBEncoding;

  document.getElementById("scene-container").appendChild(renderer.domElement);
}


// ─── 2. Scene + Fog + Camera ────────────────────────────────

function initScene_() {
  scene = new THREE.Scene();
  // Blush-tinted fog — very light
  scene.fog = new THREE.FogExp2(0xffd8e8, 0.016);
  fogDensityTarget = 0.016;
}

function initCamera() {
  camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 1000);
  camera.position.set(0, -2, 6);
  cameraTarget.x = 0;
  cameraTarget.y = -2;
  cameraTarget.z = 6;
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
}


// ─── 3. Post-processing ─────────────────────────────────────

// Inline chromatic aberration shader
const ChromaticAberrationShader = {
  uniforms: {
    tDiffuse: { value: null },
    strength: { value: 0.0018 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float strength;
    varying vec2 vUv;
    void main() {
      vec2 offset = strength * (vUv - 0.5);
      float r = texture2D(tDiffuse, vUv - offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv + offset).b;
      gl_FragColor = vec4(r, g, b, texture2D(tDiffuse, vUv).a);
    }
  `,
};

function initPostProcessing() {
  composer = new THREE.EffectComposer(renderer);
  composer.addPass(new THREE.RenderPass(scene, camera));

  // Soft bloom — store global ref so animate() can lerp strength
  bloomPass = new THREE.UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.50,   // strength
    0.55,   // radius
    0.84    // threshold
  );
  composer.addPass(bloomPass);

  // Chromatic aberration — barely perceptible, adds glass-lens feel
  const chromaPass = new THREE.ShaderPass(ChromaticAberrationShader);
  chromaPass.renderToScreen = true;
  composer.addPass(chromaPass);
}


// ─── 4. Lighting ────────────────────────────────────────────
//  4-light luxury setup: warm key · cool fill · rim · soft ambient

function initLighting() {
  // Warm ambient — keeps shadow areas from going dead
  const ambient = new THREE.AmbientLight(0xffe8f0, 0.6);
  scene.add(ambient);

  // Key light — peach-gold sunset warmth, high and to the right
  const key = new THREE.DirectionalLight(0xffd4a0, 2.8);
  key.position.set(6, 12, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near   = 0.5;
  key.shadow.camera.far    = 80;
  key.shadow.camera.left   = -16;
  key.shadow.camera.right  =  16;
  key.shadow.camera.top    =  16;
  key.shadow.camera.bottom = -16;
  key.shadow.bias = -0.0005;
  scene.add(key);

  // Cool fill — sky blue from the opposite side, simulates open sky
  const fill = new THREE.DirectionalLight(0xc0e0ff, 0.9);
  fill.position.set(-8, 4, -2);
  scene.add(fill);

  // Rim light — warm ivory from behind/below, gives pearlescent backlit sheen
  const rim = new THREE.DirectionalLight(0xfff8f0, 1.2);
  rim.position.set(0, -2, -8);
  scene.add(rim);
}


// ─── 5. Synthetic Environment Map ───────────────────────────
//  Builds a candy gradient cube texture used as envMap on all
//  physical materials so objects reflect the sky colours.

function buildEnvMap() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width  = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0.0,  "#d4b8f0");  // lavender top
  grad.addColorStop(0.35, "#ffb8ce");  // blush
  grad.addColorStop(0.65, "#ffcba4");  // peach
  grad.addColorStop(1.0,  "#ff9e7a");  // coral bottom
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const dataTexture = new THREE.CanvasTexture(canvas);
  dataTexture.mapping = THREE.EquirectangularReflectionMapping;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  envTexture = pmrem.fromEquirectangular(dataTexture).texture;
  pmrem.dispose();
  dataTexture.dispose();

  scene.environment = envTexture;  // all PBR materials reflect this
}


// ─── 6. Cloud Noise Texture ─────────────────────────────────
//  1024px, candy-luminous, glossy puff shapes.

function makeNoiseTexture(size = 1024) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");

  // Base: very light pearlescent ivory
  ctx.fillStyle = "#fff8f5";
  ctx.fillRect(0, 0, size, size);

  // Saturated puff blobs — blush + lavender + peach
  const puffColors = [
    [255, 180, 210],   // blush
    [200, 170, 255],   // lavender
    [255, 200, 170],   // peach
    [255, 220, 240],   // light pink
    [220, 200, 255],   // soft violet
  ];

  for (let i = 0; i < 20; i++) {
    const x   = Math.random() * size;
    const y   = Math.random() * size;
    const rx  = 60 + Math.random() * 160;
    const ry  = 40 + Math.random() * 100;
    const col = puffColors[i % puffColors.length];
    const g   = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
    g.addColorStop(0,   `rgba(${col[0]},${col[1]},${col[2]},0.30)`);
    g.addColorStop(0.5, `rgba(${col[0]},${col[1]},${col[2]},0.12)`);
    g.addColorStop(1,   `rgba(${col[0]},${col[1]},${col[2]},0)`);
    ctx.save();
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(x, y * (rx / ry), rx, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }

  // Glossy highlight streaks — white radial, simulates light catching surface
  for (let i = 0; i < 7; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 30 + Math.random() * 80;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0,   "rgba(255,255,255,0.55)");
    g.addColorStop(0.3, "rgba(255,255,255,0.15)");
    g.addColorStop(1,   "rgba(255,255,255,0)");
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
  }

  // Fine grain for texture richness
  for (let i = 0; i < size * size * 0.08; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const a = Math.random() * 0.04;
    ctx.beginPath();
    ctx.arc(x, y, Math.random() * 1.5, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(230,210,245,${a})`;
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.5);
  return tex;
}


// ─── 7. Cloud Planes — Phase 1 ──────────────────────────────
//  Upgraded to MeshPhysicalMaterial for glossy pearlescent feel.

function createClouds() {
  const noiseTexture = makeNoiseTexture(1024);

  const layers = [
    // background / base clouds
    { y: -2.0, opacity: 0.55, scale: 2.2, xOff:  2.5, zOff: -4,  color: 0xffeef8 },
    { y: -1.2, opacity: 0.48, scale: 2.4, xOff: -2.0, zOff: -2,  color: 0xffddee },
    // mid layer
    { y: -0.4, opacity: 0.40, scale: 2.6, xOff:  0.8, zOff: -1,  color: 0xffe8f4 },
    { y:  0.4, opacity: 0.32, scale: 2.8, xOff: -1.5, zOff:  0,  color: 0xffd8ec },
    // foreground — closer, slightly more opaque
    { y:  1.2, opacity: 0.28, scale: 3.0, xOff:  1.2, zOff:  2,  color: 0xfff0fa },
    { y:  2.0, opacity: 0.20, scale: 3.4, xOff: -0.6, zOff:  3,  color: 0xfff8fd },
    // extra foreground wisps
    { y: -0.8, opacity: 0.22, scale: 1.6, xOff:  3.5, zOff:  2,  color: 0xffecf8 },
    { y:  0.8, opacity: 0.18, scale: 1.8, xOff: -3.0, zOff:  2.5, color: 0xfff4fb },
  ];

  cloudMeshes = layers.map((layer, i) => {
    const geo = new THREE.PlaneGeometry(30 * layer.scale, 30 * layer.scale, 1, 1);

    const mat = new THREE.MeshPhysicalMaterial({
      map:              noiseTexture,
      transparent:      true,
      opacity:          layer.opacity,
      color:            new THREE.Color(layer.color),
      roughness:        0.05,
      metalness:        0.0,
      reflectivity:     0.5,
      envMap:           envTexture,
      envMapIntensity:  0.6,
      emissive:         new THREE.Color(0xffc8e8),
      emissiveIntensity: 0.06,
      depthWrite:       false,
      side:             THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(layer.xOff, layer.y, layer.zOff);
    mesh.userData.baseOpacity = layer.opacity;
    mesh.userData.driftPhase  = i * 1.1 + Math.random() * 0.5;

    scene.add(mesh);
    return mesh;
  });
}

function removeClouds() {
  cloudMeshes.forEach(m => {
    scene.remove(m);
    m.geometry.dispose();
    m.material.dispose();
  });
  cloudMeshes = [];
}


// ─── 8. Object Materials ────────────────────────────────────

// Crystal / glass base
function crystalMaterial(colorHex, emissiveHex, emissiveIntensity = 0.1) {
  return new THREE.MeshPhysicalMaterial({
    color:             new THREE.Color(colorHex),
    transmission:      0.88,
    roughness:         0.02,
    metalness:         0.0,
    ior:               1.8,
    thickness:         0.6,
    envMap:            envTexture,
    envMapIntensity:   1.4,
    emissive:          new THREE.Color(emissiveHex),
    emissiveIntensity: emissiveIntensity,
  });
}

// Marble / clearcoat base
function marbleMaterial(colorHex, clearcoat = 0.6) {
  return new THREE.MeshPhysicalMaterial({
    color:               new THREE.Color(colorHex),
    roughness:           0.20,
    metalness:           0.0,
    clearcoat:           clearcoat,
    clearcoatRoughness:  0.08,
    reflectivity:        0.7,
    envMap:              envTexture,
    envMapIntensity:     1.0,
  });
}

// Frosted glass / translucent slab
function frostedMaterial(colorHex, emissiveHex) {
  return new THREE.MeshPhysicalMaterial({
    color:             new THREE.Color(colorHex),
    transmission:      0.65,
    roughness:         0.18,
    metalness:         0.0,
    ior:               1.4,
    thickness:         0.2,
    envMap:            envTexture,
    envMapIntensity:   1.2,
    emissive:          new THREE.Color(emissiveHex),
    emissiveIntensity: 0.12,
    transparent:       true,
    opacity:           0.88,
  });
}

// Pearl / high iridescence base (shimmer applied each frame)
function pearlBaseMaterial(colorHex) {
  return new THREE.MeshPhysicalMaterial({
    color:              new THREE.Color(colorHex),
    roughness:          0.05,
    metalness:          0.1,
    clearcoat:          1.0,
    clearcoatRoughness: 0.04,
    reflectivity:       0.9,
    envMap:             envTexture,
    envMapIntensity:    1.6,
    emissive:           new THREE.Color(0xffccff),
    emissiveIntensity:  0.3,
  });
}

// Orb — glowing emissive core
function orbMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color:             new THREE.Color(0xfff0ff),
    roughness:         0.0,
    metalness:         0.0,
    transmission:      0.3,
    ior:               1.3,
    envMap:            envTexture,
    envMapIntensity:   1.0,
    emissive:          new THREE.Color(0xffccff),
    emissiveIntensity: 1.4,
  });
}


// ─── 9. Sculptural Objects — Phase 2 ────────────────────────

function createPrism() {
  const geo  = new THREE.ConeGeometry(0.6, 1.8, 6);
  const mesh = new THREE.Mesh(geo, crystalMaterial(0xddeeff, 0x88aaff, 0.15));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.pathId    = "thinking";
  mesh.userData.pathLabel = "Archetypes";
  return mesh;
}

function createPillar() {
  const geo  = new THREE.CylinderGeometry(0.3, 0.4, 2.2, 16);
  const mesh = new THREE.Mesh(geo, marbleMaterial(0xfaf5f0, 0.6));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.pathId    = "leadership";
  mesh.userData.pathLabel = "Timeline";
  return mesh;
}

function createBlueprint() {
  const geo  = new THREE.BoxGeometry(2.0, 0.08, 1.4);
  const mesh = new THREE.Mesh(geo, frostedMaterial(0xe8eeff, 0x99bbff));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.pathId    = "building";
  mesh.userData.pathLabel = "Random Signal";
  return mesh;
}

function createShell() {
  // Shell body
  const shellGeo  = new THREE.SphereGeometry(0.5, 12, 8);
  const shellMesh = new THREE.Mesh(shellGeo, marbleMaterial(0xfff0ea, 0.9));
  shellMesh.userData.baseScaleX = 1.5;
  shellMesh.userData.baseScaleY = 0.65;
  shellMesh.userData.baseScaleZ = 1.1;
  shellMesh.scale.set(1.5, 0.65, 1.1);
  shellMesh.castShadow = shellMesh.receiveShadow = true;
  shellMesh.userData.pathId    = "personal";
  shellMesh.userData.pathLabel = "Personal";

  // Pearl — iridescence shimmer applied in animate()
  const pearlGeo  = new THREE.SphereGeometry(0.18, 24, 24);
  const pMesh     = new THREE.Mesh(pearlGeo, pearlBaseMaterial(0xfff8ff));
  pMesh.position.set(0, 0.1, 0.3);
  shellMesh.add(pMesh);
  pearlMesh = pMesh;   // global ref for shimmer

  return shellMesh;
}

function createOrb() {
  // Core orb
  const geo  = new THREE.SphereGeometry(0.55, 32, 32);
  const mesh = new THREE.Mesh(geo, orbMaterial());
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.pathId    = "random";
  mesh.userData.pathLabel = "Random Insight";

  // Glow shell — larger transparent envelope for bloom halo
  const glowGeo = new THREE.SphereGeometry(0.78, 24, 24);
  const glowMat = new THREE.MeshPhysicalMaterial({
    color:             new THREE.Color(0xffffff),
    transparent:       true,
    opacity:           0.07,
    roughness:         0.0,
    metalness:         0.0,
    emissive:          new THREE.Color(0xffccff),
    emissiveIntensity: 0.5,
    depthWrite:        false,
    side:              THREE.BackSide,
  });
  orbGlowShell = new THREE.Mesh(glowGeo, glowMat);
  mesh.add(orbGlowShell);

  return mesh;
}

function createWorldObjects() {
  const factories  = [createPrism, createPillar, createBlueprint, createShell, createOrb];
  const xPositions = [-3.5, -1.8, 0, 1.8, 3.5];
  const zOffsets   = [  1.0, -0.5, 0.5, -0.5, 1.0];

  worldObjects = factories.map((fn, i) => {
    const mesh = fn();
    mesh.position.set(xPositions[i], 0, zOffsets[i]);
    mesh.userData.baseX        = xPositions[i];
    mesh.userData.baseZ        = zOffsets[i];
    mesh.userData.floatPhase   = i * (Math.PI * 2 / 5);
    mesh.userData.baseEmissive = mesh.material.emissiveIntensity ?? 0;

    objectBaseY.push(0);
    objectTargetScale.set(mesh,    1.0);
    objectTargetEmissive.set(mesh, mesh.userData.baseEmissive);

    scene.add(mesh);
    return mesh;
  });
}

function removeWorldObjects() {
  worldObjects.forEach(m => {
    scene.remove(m);
    m.geometry.dispose();
    m.material.dispose();
  });
  worldObjects    = [];
  pearlMesh       = null;
  orbGlowShell    = null;
  objectBaseY.length = 0;
  objectTargetScale.clear();
  objectTargetEmissive.clear();
}


// ─── 10. Sky + World Sphere — Phase 2 ───────────────────────

function createSkySphere() {
  const geo = new THREE.SphereGeometry(80, 48, 48);

  // Candy-saturated gradient: coral → vivid blush → lavender zenith
  const posAttr  = geo.attributes.position;
  const colors   = new Float32Array(posAttr.count * 3);
  const coral    = new THREE.Color(0xff9e7a);
  const peach    = new THREE.Color(0xffcba4);
  const blush    = new THREE.Color(0xffb8ce);
  const lavender = new THREE.Color(0xd4b8f0);
  const tmp      = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    const t = clamp((y + 80) / 160, 0, 1);  // 0 = bottom, 1 = top

    if (t < 0.2) {
      tmp.lerpColors(coral, peach, t / 0.2);
    } else if (t < 0.5) {
      tmp.lerpColors(peach, blush, (t - 0.2) / 0.3);
    } else {
      tmp.lerpColors(blush, lavender, (t - 0.5) / 0.5);
    }

    colors[i * 3]     = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  skySphere = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    vertexColors: true,
    side:         THREE.BackSide,
  }));
  scene.add(skySphere);
}

function createWorldSphere() {
  worldSphere = new THREE.Mesh(
    new THREE.SphereGeometry(10, 48, 48),
    new THREE.MeshPhysicalMaterial({
      color:       new THREE.Color(0xf0d8e8),
      transparent: true,
      opacity:     0.12,
      roughness:   0.6,
      metalness:   0.0,
      clearcoat:   0.3,
      envMap:      envTexture,
      envMapIntensity: 0.5,
    })
  );
  worldSphere.position.set(0, -14, -4);
  scene.add(worldSphere);
}


// ─── 11. Ascension ──────────────────────────────────────────

function ascend() {
  if (currentPhase !== PHASE.CLOUD) return;
  currentPhase   = PHASE.ASCENDING;
  ascensionStart = performance.now();
  // SOUND — playAscensionSwell();
}

function transitionToPhase2() {
  currentPhase = PHASE.WORLD;
  removeClouds();
  createSkySphere();
  createWorldSphere();
  createWorldObjects();

  cameraTarget.y = 0;
  cameraTarget.z = 7;
  fogDensityTarget = 0.012;

  window.addEventListener("mousemove", onMouseMove);
  window.addEventListener("click",     onObjectClick);
  // SOUND — playAmbientWorld();
}


// ─── 12. Interaction ────────────────────────────────────────

function onMouseMove(e) {
  mouse.x =  (e.clientX / window.innerWidth)  * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
}

function onObjectClick() {
  if (currentPhase !== PHASE.WORLD) return;
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(worldObjects, true);
  if (!hits.length) return;

  // Walk up to root world object if a child (e.g. pearl) was hit
  let hit = hits[0].object;
  while (hit.parent && !worldObjects.includes(hit)) hit = hit.parent;
  if (!worldObjects.includes(hit)) return;
  if (selectedObject === hit) return;

  selectedObject = hit;
  cameraTarget.x = hit.position.x * 0.4;
  cameraTarget.y = hit.position.y * 0.1;
  cameraTarget.z = hit.position.z + 3.5;

  worldObjects.forEach(obj => { if (obj !== hit) obj.userData.baseZ += 1.5; });
  fogDensityTarget = 0.022;

  // SOUND — playSelectionChime(hit.userData.pathId);
  spawnTarotCards(hit);
}

function onFirstClick() {
  ascend();
  window.removeEventListener("click", onFirstClick);
}


// ─── 13. spawnTarotCards → full implementation in Section 23 ─


// ─── 14. Animation Loop ─────────────────────────────────────

function animate() {
  requestAnimationFrame(animate);
  const time = clock.getElapsedTime();

  // ── Ascension ───────────────────────────────────────
  if (currentPhase === PHASE.ASCENDING) {
    const raw      = clamp((performance.now() - ascensionStart) / ASCENSION_DURATION, 0, 1);
    const progress = easeInOut(raw);
    camera.position.y = lerp(-2, 4, progress);
    cloudMeshes.forEach(m => {
      m.material.opacity = lerp(m.userData.baseOpacity, 0, progress);
    });
    if (raw >= 1) transitionToPhase2();
  }

  // ── Cloud drift (Phase 1 + ascending) ───────────────
  if (currentPhase === PHASE.CLOUD || currentPhase === PHASE.ASCENDING) {
    cloudMeshes.forEach(m => {
      const p = m.userData.driftPhase;
      m.position.x += Math.sin(time * 0.035 + p) * 0.0012;
      m.position.y += Math.sin(time * 0.25  + p) * 0.0005;
      m.position.z += Math.cos(time * 0.02  + p) * 0.0006;
    });
  }

  // ── Phase 2 ─────────────────────────────────────────
  if (currentPhase === PHASE.WORLD) {

    // Object float + slow rotation
    worldObjects.forEach((obj, i) => {
      obj.position.y  = objectBaseY[i] + Math.sin(time * 0.5 + obj.userData.floatPhase) * 0.14;
      obj.rotation.y += 0.0008;
    });

    // Pearl iridescence — cycle emissive hue through rainbow
    if (pearlMesh) {
      const hue = (time * 0.06) % 1.0;
      pearlMesh.material.emissive.setHSL(hue, 0.55, 0.72);
      pearlMesh.material.emissiveIntensity = 0.35 + Math.sin(time * 1.2) * 0.1;
    }

    // Orb glow shell pulse
    if (orbGlowShell) {
      orbGlowShell.material.opacity = 0.06 + Math.sin(time * 1.5) * 0.02;
    }

    // World sphere slow rotation
    if (worldSphere) worldSphere.rotation.y += 0.0002;

    // ── Hover raycasting ──────────────────────────────
    raycaster.setFromCamera(mouse, camera);
    const hits   = raycaster.intersectObjects(worldObjects, true);
    let   hitObj = null;
    if (hits.length) {
      hitObj = hits[0].object;
      while (hitObj.parent && !worldObjects.includes(hitObj)) hitObj = hitObj.parent;
      if (!worldObjects.includes(hitObj)) hitObj = null;
    }

    if (hitObj !== hoveredObject) {
      if (hoveredObject) {
        objectTargetScale.set(hoveredObject, 1.0);
        objectTargetEmissive.set(hoveredObject, hoveredObject.userData.baseEmissive);
        document.body.style.cursor = "default";
      }
      if (hitObj) {
        objectTargetScale.set(hitObj, 1.08);
        objectTargetEmissive.set(hitObj, Math.min((hitObj.userData.baseEmissive ?? 0) + 0.4, 1.0));
        document.body.style.cursor = "pointer";
      }
      hoveredObject = hitObj;
    }

    // Lerp scale + emissive
    worldObjects.forEach(obj => {
      const ts  = objectTargetScale.get(obj) ?? 1.0;
      const te  = objectTargetEmissive.get(obj) ?? obj.userData.baseEmissive;
      const bsx = obj.userData.baseScaleX ?? 1.0;
      const bsy = obj.userData.baseScaleY ?? 1.0;
      const bsz = obj.userData.baseScaleZ ?? 1.0;
      obj.scale.x = lerp(obj.scale.x, bsx * ts, 0.07);
      obj.scale.y = lerp(obj.scale.y, bsy * ts, 0.07);
      obj.scale.z = lerp(obj.scale.z, bsz * ts, 0.07);
      obj.material.emissiveIntensity = lerp(obj.material.emissiveIntensity, te, 0.07);
    });

    // ── Idle camera drift (slow, cinematic, weightless) ─
    cameraTarget.x += Math.sin(time * 0.09) * 0.0003;
    cameraTarget.y += Math.sin(time * 0.07) * 0.0002;
    camera.rotation.z = Math.sin(time * 0.06) * 0.005;  // subtle tilt

    // Camera lerp toward target
    camera.position.x = lerp(camera.position.x, cameraTarget.x, 0.025);
    camera.position.y = lerp(camera.position.y, cameraTarget.y, 0.025);
    camera.position.z = lerp(camera.position.z, cameraTarget.z, 0.025);
  }

  // ── Fog density lerp ──────────────────────────────
  if (scene.fog) scene.fog.density = lerp(scene.fog.density, fogDensityTarget, 0.018);

  // ── Bloom strength lerp (bumped during card reveal) ─
  if (bloomPass) bloomPass.strength = lerp(bloomPass.strength, bloomStrengthTarget, 0.04);

  // ── Card system animation ─────────────────────────
  animateCardSystem(time);

  // ── Render via post-processing composer ───────────
  composer.render();
}


// ─── 15. Card Data ──────────────────────────────────────────

async function loadCardData() {
  try {
    const res  = await fetch("./data/cards.json");
    tarotCards = await res.json();
  } catch (e) {
    console.warn("[Cosmic Arcana] Could not load cards.json:", e);
  }
}


// ─── 16. Card Geometry ──────────────────────────────────────
//  Rounded rectangle extruded to slight depth — reused for all cards.

let _cardGeoCache = null;
function makeCardGeometry() {
  if (_cardGeoCache) return _cardGeoCache;

  const w = 1.4, h = 2.0, depth = 0.045, r = 0.08;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 + r,  -h / 2);
  shape.lineTo( w / 2 - r,  -h / 2);
  shape.quadraticCurveTo( w / 2, -h / 2,  w / 2, -h / 2 + r);
  shape.lineTo( w / 2,  h / 2 - r);
  shape.quadraticCurveTo( w / 2,  h / 2,  w / 2 - r,  h / 2);
  shape.lineTo(-w / 2 + r,  h / 2);
  shape.quadraticCurveTo(-w / 2,  h / 2, -w / 2,  h / 2 - r);
  shape.lineTo(-w / 2, -h / 2 + r);
  shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);

  _cardGeoCache = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled:    true,
    bevelThickness:  0.008,
    bevelSize:       0.008,
    bevelSegments:   2,
  });
  return _cardGeoCache;
}

// Rounded rect path points (shared by outline + geometry)
function roundedRectPoints(w, h, r, segments = 80) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 + r,  -h / 2);
  shape.lineTo( w / 2 - r,  -h / 2);
  shape.quadraticCurveTo( w / 2, -h / 2,  w / 2, -h / 2 + r);
  shape.lineTo( w / 2,  h / 2 - r);
  shape.quadraticCurveTo( w / 2,  h / 2,  w / 2 - r,  h / 2);
  shape.lineTo(-w / 2 + r,  h / 2);
  shape.quadraticCurveTo(-w / 2,  h / 2, -w / 2,  h / 2 - r);
  shape.lineTo(-w / 2, -h / 2 + r);
  shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  return shape.getPoints(segments).map(p => new THREE.Vector3(p.x, p.y, 0.05));
}


// ─── 17. Card Texture ───────────────────────────────────────
//  Draws card face onto a Canvas2D — no image files needed.

function makeCardTexture(card) {
  const W = 400, H = 600;
  const canvas = document.createElement("canvas");
  canvas.width  = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // Background: pearlescent ivory radial gradient
  const bg = ctx.createRadialGradient(W / 2, H * 0.4, 20, W / 2, H / 2, W * 0.8);
  bg.addColorStop(0,   "#fff8f2");
  bg.addColorStop(0.6, "#ffeef5");
  bg.addColorStop(1,   "#f8e0ed");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Decorative border — manual rounded rect for browser compat
  const inset = 14;
  const br    = 12;

  function drawRoundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y,     x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x,     y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y,         x + r, y);
    ctx.closePath();
  }

  ctx.strokeStyle = "rgba(210, 160, 185, 0.55)";
  ctx.lineWidth   = 1.5;
  drawRoundRect(inset, inset, W - inset * 2, H - inset * 2, br);
  ctx.stroke();

  // Inner border (double line)
  ctx.strokeStyle = "rgba(210, 160, 185, 0.25)";
  ctx.lineWidth   = 0.8;
  drawRoundRect(inset + 5, inset + 5, W - (inset + 5) * 2, H - (inset + 5) * 2, br - 2);
  ctx.stroke();

  // Arcana label (top, small, spaced)
  ctx.fillStyle = "rgba(160, 110, 140, 0.7)";
  ctx.font      = "11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText((card.arcana + " ARCANA").toUpperCase(), W / 2, 48);

  // Symbol — large, centered, gold
  ctx.font        = "72px serif";
  ctx.fillStyle   = "#c9944a";
  ctx.textAlign   = "center";
  ctx.fillText(card.symbol, W / 2, H * 0.38);

  // Decorative thin rule under symbol
  const ruleY = H * 0.46;
  ctx.strokeStyle = "rgba(200, 148, 74, 0.35)";
  ctx.lineWidth   = 0.8;
  ctx.beginPath();
  ctx.moveTo(W * 0.3, ruleY);
  ctx.lineTo(W * 0.7, ruleY);
  ctx.stroke();

  // Card name
  ctx.font        = "italic 22px 'Palatino Linotype', Palatino, Georgia, serif";
  ctx.fillStyle   = "#3d2535";
  ctx.textAlign   = "center";
  ctx.fillText(card.name, W / 2, H * 0.56);

  // Keywords
  ctx.font      = "11px system-ui, sans-serif";
  ctx.fillStyle = "rgba(100, 70, 90, 0.65)";
  ctx.fillText(card.keywords.join("  ·  ").toUpperCase(), W / 2, H * 0.64);

  // Meaning text — word-wrapped
  ctx.font      = "13px 'Palatino Linotype', Palatino, Georgia, serif";
  ctx.fillStyle = "rgba(60, 35, 55, 0.75)";
  const maxW = W - 60;
  const lineH = 19;
  let   lineY = H * 0.72;
  const words = card.meaning.split(" ");
  let   line  = "";
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, W / 2, lineY);
      line  = word;
      lineY += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, W / 2, lineY);

  return new THREE.CanvasTexture(canvas);
}


// ─── 18. Card Material ──────────────────────────────────────

function makeCardMaterial(texture) {
  return new THREE.MeshPhysicalMaterial({
    map:                texture,
    roughness:          0.28,
    metalness:          0.0,
    clearcoat:          0.75,
    clearcoatRoughness: 0.10,
    transparent:        true,
    opacity:            0,       // starts invisible — faded in by animateCardSystem
    emissive:           new THREE.Color(0xffeeff),
    emissiveIntensity:  0.04,
    envMap:             envTexture,
    envMapIntensity:    0.9,
  });
}


// ─── 19. Particle Convergence ───────────────────────────────
//  60 glowing points spawn around the target position and
//  converge toward it over 1.2s, then fade out.

function spawnCardParticles(targetPos) {
  const COUNT = 60;
  const positions    = new Float32Array(COUNT * 3);
  const startPositions = new Float32Array(COUNT * 3);

  for (let i = 0; i < COUNT; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi   = Math.acos(2 * Math.random() - 1);
    const r     = 0.9 + Math.random() * 1.3;
    const x = targetPos.x + r * Math.sin(phi) * Math.cos(theta);
    const y = targetPos.y + r * Math.sin(phi) * Math.sin(theta);
    const z = targetPos.z + r * Math.cos(phi);
    startPositions[i * 3]     = positions[i * 3]     = x;
    startPositions[i * 3 + 1] = positions[i * 3 + 1] = y;
    startPositions[i * 3 + 2] = positions[i * 3 + 2] = z;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    size:        0.038,
    color:       new THREE.Color(0xffccee),
    transparent: true,
    opacity:     0.9,
    blending:    THREE.AdditiveBlending,
    depthWrite:  false,
  });

  const points = new THREE.Points(geo, mat);
  points.userData = {
    startPositions,
    targetPos:  targetPos.clone(),
    spawnTime:  clock.getElapsedTime(),
  };

  scene.add(points);
  cardParticles.push(points);
}


// ─── 20. Glow Outline ───────────────────────────────────────
//  Bright LINE frame around where the card will appear.
//  Fades in fast, then fades out as card opacity rises.

function spawnCardOutline(position) {
  const pts = roundedRectPoints(1.4, 2.0, 0.08, 80);
  // Close the loop
  pts.push(pts[0].clone());

  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color:       new THREE.Color(0xfff0ff),
    transparent: true,
    opacity:     0,
  });

  const line = new THREE.Line(geo, mat);
  line.position.copy(position);
  // Orient toward camera
  line.lookAt(camera.position);
  line.userData = { spawnTime: clock.getElapsedTime() };

  scene.add(line);
  cardOutlines.push(line);
}


// ─── 21. Light Sweep ────────────────────────────────────────
//  Child plane added to card mesh. Traverses bottom→top
//  in local space over 0.8s. Attached in spawnCardMesh().

function spawnLightSweep(cardMesh) {
  const geo = new THREE.PlaneGeometry(1.5, 0.20);
  const mat = new THREE.MeshBasicMaterial({
    color:      0xffffff,
    transparent: true,
    opacity:    0,
    blending:   THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sweep = new THREE.Mesh(geo, mat);
  sweep.position.set(0, -1.1, 0.06);  // starts just below card in local space
  sweep.userData = { sweepStart: clock.getElapsedTime() };
  cardMesh.add(sweep);
  cardSweeps.push(sweep);
}


// ─── 22. Card Mesh Spawn ─────────────────────────────────────

function spawnCardMesh(card, position, index) {
  const geo  = makeCardGeometry();
  const tex  = makeCardTexture(card);
  const mat  = makeCardMaterial(tex);
  const mesh = new THREE.Mesh(geo, mat);

  mesh.position.copy(position);

  // Point toward camera, then tilt slightly for cinematic entry
  mesh.lookAt(camera.position);
  const entryRotY = mesh.rotation.y + Math.PI * 0.14;
  mesh.rotation.y = entryRotY;

  mesh.userData = {
    spawnTime:   clock.getElapsedTime(),
    floatPhase:  index * (Math.PI * 2 / 3),
    baseY:       position.y,
    entryRotY,                  // initial tilted rotation
    settledRotY: mesh.rotation.y - Math.PI * 0.14,  // face-on rotation
    baseEmissive: 0.04,
    card,
  };

  spawnLightSweep(mesh);

  scene.add(mesh);
  cardMeshes.push(mesh);
}


// ─── 23. Spawn Orchestration ────────────────────────────────

function spawnSingleCard(card, index) {
  // Cards fan in an arc, horizontally centred in front of camera
  const spacing  = 1.55;
  const arcZ     = camera.position.z - 3.8;
  const positions = [
    new THREE.Vector3(-spacing, 0.25, arcZ),
    new THREE.Vector3(       0, 0.25, arcZ),
    new THREE.Vector3( spacing, 0.25, arcZ),
  ];
  const pos = positions[index];

  spawnCardParticles(pos);
  spawnCardOutline(pos);

  // Card surface emerges 0.5s after particles — outline and particles lead
  setTimeout(() => spawnCardMesh(card, pos, index), 500);
}

function spawnTarotCards(selectedObj) {
  if (cardRevealActive || tarotCards.length === 0) return;
  cardRevealActive = true;

  // Bloom bump — will lerp back down once cards are revealed
  bloomStrengthTarget = 0.80;

  // Pick 3 random cards
  const picked = [...tarotCards].sort(() => Math.random() - 0.5).slice(0, 3);

  // Stagger spawns — 700ms anticipation then 200ms between each card
  picked.forEach((card, i) => {
    setTimeout(() => spawnSingleCard(card, i), 700 + i * 200);
  });

  // SOUND — playCardRevealSwell();
}


// ─── 24. Card System Animation ──────────────────────────────
//  Called every frame from animate(). Handles:
//   particles convergence · outline fade · card fade + rotation settle
//   float oscillation · light sweep · hover tilt · bloom settle

function animateCardSystem(time) {
  if (!cardRevealActive) return;

  // ── Particle convergence ──────────────────────────
  for (let pi = cardParticles.length - 1; pi >= 0; pi--) {
    const p  = cardParticles[pi];
    const t  = clamp((time - p.userData.spawnTime) / 1.2, 0, 1);
    const et = easeInOut(t);

    const pos   = p.geometry.attributes.position.array;
    const start = p.userData.startPositions;
    const tgt   = p.userData.targetPos;

    for (let i = 0; i < pos.length / 3; i++) {
      pos[i * 3]     = lerp(start[i * 3],     tgt.x, et);
      pos[i * 3 + 1] = lerp(start[i * 3 + 1], tgt.y, et);
      pos[i * 3 + 2] = lerp(start[i * 3 + 2], tgt.z, et);
    }
    p.geometry.attributes.position.needsUpdate = true;

    // Opacity: peaks at t≈0.35, fades to 0 by t=1
    p.material.opacity = t < 0.35
      ? t / 0.35 * 0.9
      : (1 - (t - 0.35) / 0.65) * 0.9;

    // Remove once fully faded
    if (t >= 1) {
      scene.remove(p);
      p.geometry.dispose();
      p.material.dispose();
      cardParticles.splice(pi, 1);
    }
  }

  // ── Glow outline fade in → fade out ──────────────
  for (let oi = cardOutlines.length - 1; oi >= 0; oi--) {
    const outline = cardOutlines[oi];
    const t = clamp((time - outline.userData.spawnTime) / 1.0, 0, 1);

    // Fade in over 0.4s, hold, fade out after 0.7s
    if (t < 0.4) {
      outline.material.opacity = t / 0.4;
    } else if (t < 0.7) {
      outline.material.opacity = 1.0;
    } else {
      outline.material.opacity = 1 - (t - 0.7) / 0.3;
    }

    if (t >= 1) {
      scene.remove(outline);
      outline.geometry.dispose();
      outline.material.dispose();
      cardOutlines.splice(oi, 1);
    }
  }

  // ── Card mesh: fade in · rotation settle · float · micro-rotation ─
  let allFullyRevealed = cardMeshes.length === 3;

  for (const mesh of cardMeshes) {
    const elapsed = time - mesh.userData.spawnTime;

    // Opacity fade in over 0.6s
    const opT = clamp(elapsed / 0.6, 0, 1);
    mesh.material.opacity = easeInOut(opT);

    if (opT < 1) allFullyRevealed = false;

    // Rotation settle: tilt → face-on over 1.2s
    const rotT = clamp(elapsed / 1.2, 0, 1);
    mesh.rotation.y = lerp(
      mesh.userData.entryRotY,
      mesh.userData.settledRotY,
      easeInOut(rotT)
    );

    // Float oscillation
    mesh.position.y = mesh.userData.baseY
      + Math.sin(time * 0.55 + mesh.userData.floatPhase) * 0.10;

    // Micro slow rotation — only after settle is mostly done
    if (rotT > 0.8) mesh.rotation.y += 0.0004;

    // Hover tilt toward camera (X axis only — Y is handled by settle + micro-rotation)
    const isHovered = mesh === hoveredCard;
    const toCamera  = new THREE.Vector3()
      .subVectors(camera.position, mesh.position).normalize();
    const tiltTargetX = isHovered ? toCamera.y * 0.09 : 0;
    mesh.rotation.x = lerp(mesh.rotation.x, tiltTargetX, 0.06);

    // Emissive bump on hover
    const targetEmissive = isHovered ? 0.22 : mesh.userData.baseEmissive;
    mesh.material.emissiveIntensity = lerp(
      mesh.material.emissiveIntensity, targetEmissive, 0.07
    );
  }

  // ── Light sweep traversal ─────────────────────────
  for (let si = cardSweeps.length - 1; si >= 0; si--) {
    const sweep = cardSweeps[si];
    const t     = clamp((time - sweep.userData.sweepStart) / 0.8, 0, 1);

    // Move from y=-1.05 to y=1.05 in local space
    sweep.position.y = lerp(-1.05, 1.05, t);

    // Opacity arc: peaks at 0.28 at t=0.5
    sweep.material.opacity = Math.sin(t * Math.PI) * 0.28;

    if (t >= 1) {
      // Remove from parent and arrays — no longer needed
      if (sweep.parent) sweep.parent.remove(sweep);
      sweep.geometry.dispose();
      sweep.material.dispose();
      cardSweeps.splice(si, 1);
    }
  }

  // ── Hover raycasting on cards ─────────────────────
  if (cardMeshes.length > 0) {
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(cardMeshes, false);
    const hitCard = hits.length ? hits[0].object : null;

    if (hitCard !== hoveredCard) {
      hoveredCard = hitCard;
      document.body.style.cursor = hitCard ? "pointer" : "default";
    }
  }

  // ── Bloom settles back down once all cards fully revealed ─
  if (allFullyRevealed && bloomStrengthTarget > 0.55) {
    bloomStrengthTarget = 0.55;
  }
}


// ─── 25. Sound placeholders ─────────────────────────────────

// SOUND — Phase 1
// playAmbientClouds()   → looping soft luminous cloud pad, starts on init
// playAscensionSwell()  → triggered on first click, swells upward over 5s

// SOUND — Phase 2
// playAmbientWorld()    → open candy-sky pad, starts after transition
// playSelectionChime(id) → crystal bell tone on object click


// ─── Init ────────────────────────────────────────────────────

function initScene() {
  initRenderer();
  initScene_();
  initCamera();
  initLighting();
  buildEnvMap();        // must come after renderer + scene
  initPostProcessing(); // must come after renderer + scene + camera
  createClouds();
  loadCardData();       // non-blocking, populates tarotCards[]

  const app = document.getElementById("app");
  if (app) app.classList.add("scene-active");

  window.addEventListener("click",  onFirstClick);
  window.addEventListener("resize", onResize);

  animate();
  // SOUND — playAmbientClouds();
}

document.addEventListener("DOMContentLoaded", initScene);
