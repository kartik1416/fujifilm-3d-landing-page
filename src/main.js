import './style.css';

// Load mobile styles only on mobile devices
if (window.innerWidth <= 768 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
  import('./mobile.css');
}
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ScrollToPlugin } from 'gsap/ScrollToPlugin';

gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);

// ============================================
// SCENE SETUP
// ============================================
const canvas = document.getElementById('three-canvas');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe8e4e1);

const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.4;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// ============================================
// LIGHTING
// ============================================
scene.add(new THREE.AmbientLight(0xffffff, 0.8));

const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
keyLight.position.set(5, 10, 7);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.bias = -0.0005;
keyLight.shadow.camera.far = 50;
keyLight.shadow.camera.left = -10;
keyLight.shadow.camera.right = 10;
keyLight.shadow.camera.top = 10;
keyLight.shadow.camera.bottom = -10;
scene.add(keyLight);

const fillL = new THREE.DirectionalLight(0xd4e4ff, 0.8);
fillL.position.set(-5, 4, -5);
scene.add(fillL);
const warmL = new THREE.DirectionalLight(0xfff5e6, 0.5);
warmL.position.set(0, -3, 5);
scene.add(warmL);
const topL = new THREE.DirectionalLight(0xffffff, 0.6);
topL.position.set(0, 12, 0);
scene.add(topL);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40),
  new THREE.ShadowMaterial({ opacity: 0.15 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -1.8;
ground.receiveShadow = true;
scene.add(ground);

// Environment
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(
  new THREE.SphereGeometry(20, 32, 32),
  new THREE.MeshBasicMaterial({ color: 0xcccccc, side: THREE.BackSide })
));
[{ pos: [6,6,-4] }, { pos: [-6,4,6] }, { pos: [0,8,0] }].forEach(({ pos }) => {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  m.position.set(...pos);
  m.lookAt(0, 0, 0);
  envScene.add(m);
});
scene.environment = pmrem.fromScene(envScene, 0.04).texture;
pmrem.dispose();

// ============================================
// ORBIT CONTROLS
// ============================================
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 2;
controls.maxDistance = 12;
controls.enabled = false;

// ============================================
// CAMERA STATE — Spherical coordinates
// The "target" is the world-space look-at point
// We offset it sideways to frame model left/right
// ============================================
let isMobile = window.innerWidth <= 768;

const cam = {
  theta: 0.7,   // horizontal angle (radians)
  phi: 1.25,    // vertical angle from top (radians)
  r: 9,         // distance
  tx: 0,        // look-at X offset
  ty: 0,        // look-at Y offset
};
// Smoothed copy for lerping
const camS = { ...cam };

function applyCamera() {
  const x = camS.r * Math.sin(camS.phi) * Math.cos(camS.theta);
  const y = camS.r * Math.cos(camS.phi);
  const z = camS.r * Math.sin(camS.phi) * Math.sin(camS.theta);
  camera.position.set(x, y, z);
  camera.lookAt(camS.tx, camS.ty, 0);
}

// ============================================
// LOAD MODEL
// ============================================
let model = null;
let isExploreMode = false;
const loaderEl = document.getElementById('loader');
const loaderBar = document.getElementById('loader-bar');
const loaderText = document.getElementById('loader-text');

new GLTFLoader().load(
  '/fujifilm-xh2.glb',
  (gltf) => {
    model = gltf.scene;
    const box = new THREE.Box3().setFromObject(model);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    model.position.sub(center);
    const scale = 3.5 / Math.max(size.x, size.y, size.z);
    model.scale.setScalar(scale);

    model.traverse(child => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material) {
          child.material.envMapIntensity = 2.0;
          child.material.needsUpdate = true;
        }
      }
    });

    scene.add(model);

    // Start camera far away for sweep-in
    cam.theta = 1.2; cam.phi = 1.1; cam.r = 14;
    Object.assign(camS, cam);
    applyCamera();

    setTimeout(() => {
      loaderEl.classList.add('loaded');
      runIntro();
    }, 400);
  },
  (xhr) => {
    if (xhr.total) {
      const p = Math.round((xhr.loaded / xhr.total) * 100);
      loaderBar.style.width = p + '%';
      loaderText.textContent = `Loading... ${p}%`;
    }
  },
  (err) => { console.error(err); loaderText.textContent = 'Error loading model'; }
);

// ============================================
// INTRO — Sweep camera in, reveal hero text
// ============================================
function runIntro() {
  const tl = gsap.timeline({ onComplete: setupScrollStory });

  // Camera sweeps in from far
  tl.to(cam, {
    theta: 0.7, phi: 1.5, r: isMobile ? 11 : 9,
    tx: isMobile ? 0 : -4.5,
    ty: isMobile ? -0.5 : 0,
    duration: 2.8,
    ease: 'power3.inOut',
  });

  // Nav appears
  tl.to('#navbar', { autoAlpha: 1, y: 0, duration: 0.7 }, '-=1.5');

  // Hero text slides in from left
  tl.fromTo('#hero-text',
    { x: -120, autoAlpha: 0 },
    { x: 0, autoAlpha: 1, duration: 0.9, ease: 'power3.out' },
    '-=1.2'
  );

  // Scroll prompt
  tl.to('#scroll-prompt', { autoAlpha: 1, duration: 0.6 }, '-=0.4');
}

// ============================================
// SCROLL STORY
//
// Architecture:
// - Each <section class="beat"> is tall (250vh) — it acts as a scroll "panel"
// - We use ScrollTrigger with scrub for camera movement
// - Text uses pin-like behavior: fixed positioned divs that fade in/out
//   synced to the section's scroll progress
//
// Phase structure per beat:
//   0–30%  → previous text exits + camera starts moving
//   30–70% → camera mid-transition (model alone, no text = "breathing room")
//   70–100% → camera arrives + new text enters
//
// This matches camera-webgi.vercel.app's storytelling rhythm exactly.
// ============================================
function setupScrollStory() {

  // ── BEAT 1: HERO (already visible) ──────────────────────────────
  // Hero text exits as user starts scrolling toward beat 2

  const sect2 = document.getElementById('performance');

  // Hero exits (slides left, fades)
  ScrollTrigger.create({
    trigger: sect2,
    start: 'top 90%',
    end: 'top 30%',
    scrub: 1.5,
    onUpdate: (self) => {
      const p = self.progress;
      gsap.set('#hero-text', { x: -80 * p, autoAlpha: 1 - p });
      gsap.set('#scroll-prompt', { autoAlpha: 1 - p * 2 });
    },
  });

  // ── BEAT 2: PERFORMANCE ─────────────────────────────────────────
  ScrollTrigger.create({
    trigger: sect2,
    start: 'top bottom',
    end: 'bottom top',
    scrub: 2,
    onUpdate: (self) => {
      const p = self.progress; // 0 → 1

      // Camera: rotates to show right side of camera, text will be left-aligned
      // Phase 0–0.5: camera moves (model center, no text)
      // Phase 0.5–1: text visible on the right
      const mp = Math.min(p, 0.6);
      cam.theta = gsap.utils.mapRange(0, 0.6, 0.7, 1.6, mp);
      cam.phi   = gsap.utils.mapRange(0, 0.6, 1.25, 1.15, mp);
      if (isMobile) {
        cam.r   = gsap.utils.mapRange(0, 0.6, 11, 10, mp);
        cam.tx  = gsap.utils.mapRange(0, 0.6, 0, 0, mp);
        cam.ty  = gsap.utils.mapRange(0, 0.6, -0.5, -1.5, mp);
      } else {
        cam.r   = gsap.utils.mapRange(0, 0.6, 9, 8, mp);
        cam.tx  = gsap.utils.mapRange(0, 0.6, -1.5, 1.8, mp);
      }

      // Text: enters after camera settles (p > 0.55), exits before beat ends (p > 0.85)
      const textIn  = gsap.utils.clamp(0, 1, gsap.utils.mapRange(0.55, 0.75, 0, 1, p));
      const textOut = gsap.utils.clamp(0, 1, gsap.utils.mapRange(0.82, 0.98, 0, 1, p));
      const opacity = textIn * (1 - textOut);
      const xShift  = (1 - textIn) * 80 + textOut * -80;

      gsap.set('#perf-text', { x: xShift, autoAlpha: opacity });
    },
  });

  // ── BEAT 3: SENSOR / POWER ──────────────────────────────────────
  const sect3 = document.getElementById('sensor');
  ScrollTrigger.create({
    trigger: sect3,
    start: 'top bottom',
    end: 'bottom top',
    scrub: 2,
    onUpdate: (self) => {
      const p = self.progress;

      // Camera: rotates to elevated 3/4 view, text on left
      const mp3 = Math.min(p, 0.6);
      cam.theta = gsap.utils.mapRange(0, 0.6, 1.6, 2.4, mp3);
      cam.phi   = gsap.utils.mapRange(0, 0.6, 1.15, 0.72, mp3);
      if (isMobile) {
        cam.r   = gsap.utils.mapRange(0, 0.6, 10, 9, mp3);
        cam.tx  = gsap.utils.mapRange(0, 0.6, 0, 0, mp3);
        cam.ty  = gsap.utils.mapRange(0, 0.6, -1.5, -1.0, mp3);
      } else {
        cam.r   = gsap.utils.mapRange(0, 0.6, 8, 7, mp3);
        cam.tx  = gsap.utils.mapRange(0, 0.6, 1.8, -1.8, mp3);
      }

      const textIn  = gsap.utils.clamp(0, 1, gsap.utils.mapRange(0.55, 0.75, 0, 1, p));
      const textOut = gsap.utils.clamp(0, 1, gsap.utils.mapRange(0.82, 0.98, 0, 1, p));
      const opacity = textIn * (1 - textOut);
      const xShift  = (1 - textIn) * -80 + textOut * 80;

      gsap.set('#power-text',  { x: xShift, autoAlpha: opacity });
      gsap.set('#power-specs', {
        x: (1 - textIn) * 60 + textOut * -60,
        autoAlpha: opacity,
      });
    },
  });

  // ── BEAT 4: VIDEO / AF ──────────────────────────────────────────
  const sect4 = document.getElementById('video');
  ScrollTrigger.create({
    trigger: sect4,
    start: 'top bottom',
    end: 'bottom top',
    scrub: 2,
    onUpdate: (self) => {
      const p = self.progress;

      // Camera: rotates to rear/left view, model low, text centered top
      const mp4 = Math.min(p, 0.6);
      cam.theta = gsap.utils.mapRange(0, 0.6, 2.4, 3.6, mp4);
      cam.phi   = gsap.utils.mapRange(0, 0.6, 0.72, 1.32, mp4);
      if (isMobile) {
        cam.r   = gsap.utils.mapRange(0, 0.6, 9, 9.5, mp4);
        cam.tx  = gsap.utils.mapRange(0, 0.6, 0, 0, mp4);
        cam.ty  = gsap.utils.mapRange(0, 0.6, -1.0, 0.5, mp4);
      } else {
        cam.r   = gsap.utils.mapRange(0, 0.6, 7, 7.5, mp4);
        cam.tx  = gsap.utils.mapRange(0, 0.6, -1.8, 0, mp4);
        cam.ty  = gsap.utils.mapRange(0, 0.6, 0, 2.0, mp4);
      }

      const textIn  = gsap.utils.clamp(0, 1, gsap.utils.mapRange(0.22, 0.75, 0, 1, p));
      const textOut = gsap.utils.clamp(0, 1, gsap.utils.mapRange(0.82, 0.98, 0, 1, p));
      const opacity = textIn * (1 - textOut);

      gsap.set('#af-text', {
        y: (1 - textIn) * 60 + textOut * -60,
        autoAlpha: opacity,
      });
    },
  });

// ── BEAT 5: 8K / CINEMA (LENS ZOOM — MODEL RIGHT) ──────────────
const sect5 = document.getElementById('ibis');

ScrollTrigger.create({
  trigger: sect5,
  start: 'top bottom',
  end: 'bottom top',
  scrub: 2,
  onUpdate: (self) => {
    const p = self.progress;

    // ── LOCKED START VALUES (from Beat 4 end) ──
    const thetaStart = 3.6;
    const phiStart   = 1.32;
    const txStart    = 0;

    // Camera moves during 0–0.45
    const moveP = gsap.utils.clamp(0, 1, p / 0.45);

    // tx moves FAST (first 35% of movement) — model slides right
    // BEFORE zoom kicks in, preventing leftward visual drift
    const txFastP = gsap.utils.clamp(0, 1, moveP / 0.35);

    // ── CAMERA: ZOOM INTO LENS, MODEL ON RIGHT ──
    cam.theta = gsap.utils.mapRange(0, 1, thetaStart, 3.6, moveP);
    cam.phi   = gsap.utils.mapRange(0, 1, phiStart, 1.4, moveP);
    if (isMobile) {
      cam.r   = gsap.utils.mapRange(0, 1, 9.5, 7.5, moveP);
      cam.tx  = gsap.utils.mapRange(0, 1, txStart, 0, txFastP);
      cam.ty  = gsap.utils.mapRange(0, 1, 0.5, -0.8, moveP);
    } else {
      cam.r   = gsap.utils.mapRange(0, 1, 7.5, 5.5, moveP);
      cam.tx  = gsap.utils.mapRange(0, 1, txStart, 4.0, txFastP);
      cam.ty  = gsap.utils.mapRange(0, 1, 2.0, 0, moveP);
    }

    // ── TEXT: enters after camera settles, visible for a long time ──
    const textIn  = gsap.utils.clamp(0, 1, gsap.utils.mapRange(0.30, 0.45, 0, 1, p));
    const textOut = gsap.utils.clamp(0, 1, gsap.utils.mapRange(0.85, 0.96, 0, 1, p));
    const opacity = textIn * (1 - textOut);
    const xShift  = (1 - textIn) * -100 + textOut * 100;

    gsap.set('#cinema-text', {
      x: xShift,
      autoAlpha: opacity,
    });
  },
});

// ── BEAT 6: EXPLORE / 3D GALLERY (SMOOTH FIX) ──────
const sect6 = document.getElementById('explore');

ScrollTrigger.create({
  trigger: sect6,
  start: 'top bottom',
  end: 'bottom top',
  scrub: 2,
  onUpdate: (self) => {
    const p = self.progress;

    // ✅ CRITICAL FIX: delay start to remove jump
    const delayedP = gsap.utils.clamp(0, 1, (p - 0.08) / 0.92);

    // Camera movement — now starts exactly where Beat 5 ends
    const mp6 = Math.min(delayedP, 0.6);
    cam.theta = gsap.utils.mapRange(0, 0.6, 3.6, 1.6, mp6);
    cam.phi   = gsap.utils.mapRange(0, 0.6, 1.4, 1.15, mp6);
    if (isMobile) {
      cam.r   = gsap.utils.mapRange(0, 0.6, 7.5, 10, mp6);
      cam.tx  = gsap.utils.mapRange(0, 0.6, 0, 0, mp6);
      cam.ty  = gsap.utils.mapRange(0, 0.6, -0.8, -1.0, mp6);
    } else {
      cam.r   = gsap.utils.mapRange(0, 0.6, 5.5, 8, mp6);
      cam.tx  = gsap.utils.mapRange(0, 0.6, 4.0, 1.8, mp6);
    }

    // ✅ TEXT: appears slightly earlier (0.44 → 0.68 instead of 0.48 → 0.72)
    const textIn  = gsap.utils.clamp(0, 1, gsap.utils.mapRange(0.44, 0.68, 0, 1, p));
    const textOut = gsap.utils.clamp(0, 1, gsap.utils.mapRange(0.82, 0.98, 0, 1, p));

    const opacity = textIn * (1 - textOut);
    const xShift  = (1 - textIn) * 80 + textOut * -80;

    gsap.set('#explore-text', { x: xShift, autoAlpha: opacity });
  },
});
}
// ============================================
// EXPLORE MODE
// ============================================
document.getElementById('btn-explore').addEventListener('click', () => {
  isExploreMode = true;
  canvas.classList.add('interactive');
  document.getElementById('explore-overlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';

  const pos = { ...camS };
  const x = pos.r * Math.sin(pos.phi) * Math.cos(pos.theta);
  const y = pos.r * Math.cos(pos.phi);
  const z = pos.r * Math.sin(pos.phi) * Math.sin(pos.theta);

  const proxy = { x, y, z };
  gsap.to(proxy, {
    x: 5, y: 2, z: -4,
    duration: 1.2, ease: 'power2.inOut',
    onUpdate: () => {
      camera.position.set(proxy.x, proxy.y, proxy.z);
      controls.target.set(0, 0, 0);
      controls.update();
    },
    onComplete: () => { controls.enabled = true; },
  });

  gsap.to('.story-text', { autoAlpha: 0, duration: 0.3 });
  gsap.to('#navbar', { autoAlpha: 0, duration: 0.3 });
});

document.getElementById('btn-exit-explore').addEventListener('click', () => {
  isExploreMode = false;
  controls.enabled = false;
  canvas.classList.remove('interactive');
  document.getElementById('explore-overlay').classList.add('hidden');
  document.body.style.overflow = '';

  gsap.to('#navbar', { autoAlpha: 1, duration: 0.5 });
  // Restore explore text
  gsap.to('#explore-text', { autoAlpha: 1, x: 0, duration: 0.5 });
  ScrollTrigger.refresh();
});

// ============================================
// RENDER LOOP — Smooth lerp
// ============================================
const LERP = 0.055;

function lerp(a, b, t) { return a + (b - a) * t; }

function animate() {
  requestAnimationFrame(animate);

  if (isExploreMode) {
    controls.update();
  } else {
    camS.theta = lerp(camS.theta, cam.theta, LERP);
    camS.phi   = lerp(camS.phi,   cam.phi,   LERP);
    camS.r     = lerp(camS.r,     cam.r,     LERP);
    camS.tx    = lerp(camS.tx,    cam.tx,    LERP);
    camS.ty    = lerp(camS.ty,    cam.ty,    LERP);
    applyCamera();
  }

  renderer.render(scene, camera);
}
animate();

// ============================================
// RESIZE
// ============================================
window.addEventListener('resize', () => {
  isMobile = window.innerWidth <= 768;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  ScrollTrigger.refresh();
});

// ============================================
// NAV SMOOTH SCROLL
// ============================================
document.querySelectorAll('a[href^="#"]').forEach(a => {
  a.addEventListener('click', (e) => {
    e.preventDefault();
    const target = document.querySelector(a.getAttribute('href'));
    if (target) gsap.to(window, { scrollTo: target, duration: 1.5, ease: 'power2.inOut' });
  });
});