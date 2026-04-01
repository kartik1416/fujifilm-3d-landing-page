import './style.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ScrollToPlugin } from 'gsap/ScrollToPlugin';

gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);

// ============================================
// THREE.JS SCENE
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
// LIGHTING — Bright studio (like reference)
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

const fillLight = new THREE.DirectionalLight(0xd4e4ff, 0.8);
fillLight.position.set(-5, 4, -5);
scene.add(fillLight);

const warmLight = new THREE.DirectionalLight(0xfff5e6, 0.5);
warmLight.position.set(0, -3, 5);
scene.add(warmLight);

const topLight = new THREE.DirectionalLight(0xffffff, 0.6);
topLight.position.set(0, 12, 0);
scene.add(topLight);

// Ground plane for shadow
const groundGeo = new THREE.PlaneGeometry(40, 40);
const groundMat = new THREE.ShadowMaterial({ opacity: 0.15 });
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -1.8;
ground.receiveShadow = true;
scene.add(ground);

// Environment for reflections
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(
  new THREE.SphereGeometry(20, 32, 32),
  new THREE.MeshBasicMaterial({ color: 0xcccccc, side: THREE.BackSide })
));
[
  { pos: [6, 6, -4], color: 0xffffff },
  { pos: [-6, 4, 6], color: 0xffffff },
  { pos: [0, 8, 0], color: 0xffffff },
].forEach(({ pos, color }) => {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
  );
  m.position.set(...pos);
  m.lookAt(0, 0, 0);
  envScene.add(m);
});
scene.environment = pmrem.fromScene(envScene, 0.04).texture;
pmrem.dispose();

// ============================================
// ORBIT CONTROLS (explore mode)
// ============================================
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 2;
controls.maxDistance = 12;
controls.enabled = false;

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

    // Initial camera (far away, will sweep in)
    camera.position.set(8, 3, 8);
    camera.lookAt(0, 0, 0);
    controls.target.set(0, 0, 0);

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
// CAMERA STATE — Spherical coordinates
// theta = horizontal angle, phi = vertical, r = distance
// ============================================
const cam = {
  theta: 0.7,    // ~40deg
  phi: 1.25,     // slightly above horizontal
  r: 8,
  tx: 0, ty: 0, tz: 0,  // look-at offsets
};
const camSmooth = { ...cam };

function camToCartesian(state) {
  return {
    x: state.r * Math.sin(state.phi) * Math.cos(state.theta),
    y: state.r * Math.cos(state.phi),
    z: state.r * Math.sin(state.phi) * Math.sin(state.theta),
  };
}

// ============================================
// INTRO ANIMATION
// ============================================
function runIntro() {
  cam.theta = 1.2;
  cam.phi = 1.1;
  cam.r = 14;
  Object.assign(camSmooth, cam);

  const tl = gsap.timeline({ onComplete: setupScrollStory });

  // Hero: text LEFT → model RIGHT → look left of model
  tl.to(cam, {
    theta: 0.7, phi: 1.25, r: 9, tx: -3.5, ty: -0.3,
    duration: 3, ease: 'power3.inOut',
  });

  // Nav fades in
  tl.to('#navbar', { opacity: 1, y: 0, duration: 0.7 }, '-=1.5');

  // Hero text slides in from left
  tl.fromTo('#hero-text', { x: -120, opacity: 0 }, {
    x: 0, opacity: 1, visibility: 'visible', duration: 1, ease: 'power3.out',
  }, '-=1.2');

  // Scroll prompt
  tl.to('#scroll-prompt', { opacity: 1, duration: 0.6 }, '-=0.3');
}

// ============================================
// SCROLL STORY — The heart of the experience
//
// Each "beat" has:
// 1. EXIT previous text (slide out)
// 2. CAMERA transition (rotate/zoom — no text visible = breathing room)
// 3. ENTER new text (slide in)
//
// This creates the storytelling flow like the reference site.
// ============================================
function setupScrollStory() {
  // ──────────────────────────────────────────
  // BEAT 1→2: Hero exits, Camera rotates, Performance enters
  // ──────────────────────────────────────────
  const beat2 = document.getElementById('performance');

  // Hero text slides out to the left
  gsap.to('#hero-text', {
    x: -200, autoAlpha: 0,
    ease: 'power2.in',
    scrollTrigger: {
      trigger: beat2,
      start: 'top bottom',
      end: 'top 60%',
      scrub: 2,
    },
  });

  // Scroll prompt fades
  gsap.to('#scroll-prompt', {
    opacity: 0,
    scrollTrigger: {
      trigger: beat2,
      start: 'top bottom',
      end: 'top 85%',
      scrub: true,
    },
  });

  // Perf: text RIGHT → model LEFT → look right of model
  gsap.to(cam, {
    theta: 1.6, phi: 1.15, r: 8, tx: 3.5, ty: -0.2,
    ease: 'none',
    scrollTrigger: {
      trigger: beat2,
      start: 'top bottom',
      end: 'top 20%',
      scrub: 3,
    },
  });

  // Performance text enters from the right (after camera moves)
  gsap.fromTo('#perf-text',
    { x: 200, autoAlpha: 0 },
    {
      x: 0, autoAlpha: 1,
      ease: 'power2.out',
      scrollTrigger: {
        trigger: beat2,
        start: 'top 40%',
        end: 'top 0%',
        scrub: 2,
      },
    }
  );

  // ──────────────────────────────────────────
  // BEAT 2→3: Perf exits, Camera to top-down, Power enters
  // ──────────────────────────────────────────
  const beat3 = document.getElementById('sensor');

  // Perf text exits right
  gsap.to('#perf-text', {
    x: 200, autoAlpha: 0,
    ease: 'power2.in',
    scrollTrigger: {
      trigger: beat3,
      start: 'top bottom',
      end: 'top 65%',
      scrub: 2,
    },
  });

  // Power: text LEFT → model RIGHT → look left of model
  gsap.to(cam, {
    theta: 2.4, phi: 0.7, r: 7, tx: -3.5, ty: 0,
    ease: 'none',
    scrollTrigger: {
      trigger: beat3,
      start: 'top bottom',
      end: 'top 20%',
      scrub: 3,
    },
  });

  // Power text enters from left
  gsap.fromTo('#power-text',
    { x: -150, opacity: 0, visibility: 'hidden' },
    {
      x: 0, opacity: 1, visibility: 'visible',
      ease: 'power2.out',
      scrollTrigger: {
        trigger: beat3,
        start: 'top 35%',
        end: 'top 0%',
        scrub: 2,
      },
    }
  );

  // Spec badges enter from right with stagger
  gsap.fromTo('#power-specs',
    { x: 100, opacity: 0, visibility: 'hidden' },
    {
      x: 0, opacity: 1, visibility: 'visible',
      ease: 'power2.out',
      scrollTrigger: {
        trigger: beat3,
        start: 'top 30%',
        end: 'top -5%',
        scrub: 2,
      },
    }
  );

  // ──────────────────────────────────────────
  // BEAT 3→4: Power exits, Camera to rear view, AF text centered top
  // ──────────────────────────────────────────
  const beat4 = document.getElementById('video');

  // Power exits left
  gsap.to('#power-text', {
    x: -150, opacity: 0,
    scrollTrigger: { trigger: beat4, start: 'top bottom', end: 'top 65%', scrub: 2 },
  });
  gsap.to('#power-specs', {
    x: 100, opacity: 0,
    scrollTrigger: { trigger: beat4, start: 'top bottom', end: 'top 65%', scrub: 2 },
  });

  // AF: text CENTER TOP → model BOTTOM → look above model
  gsap.to(cam, {
    theta: 3.6, phi: 1.3, r: 7.5, tx: 0, ty: 2.5,
    ease: 'none',
    scrollTrigger: { trigger: beat4, start: 'top bottom', end: 'top 20%', scrub: 3 },
  });

  // AF text enters from bottom (centered above camera)
  gsap.fromTo('#af-text',
    { y: 80, opacity: 0, visibility: 'hidden' },
    {
      y: 0, opacity: 1, visibility: 'visible',
      ease: 'power2.out',
      scrollTrigger: { trigger: beat4, start: 'top 35%', end: 'top 0%', scrub: 2 },
    }
  );

  // ──────────────────────────────────────────
  // BEAT 4→5: AF exits, Camera zooms to side, Cinema text enters left
  // ──────────────────────────────────────────
  const beat5 = document.getElementById('ibis');

  gsap.to('#af-text', {
    y: -60, opacity: 0,
    scrollTrigger: { trigger: beat5, start: 'top bottom', end: 'top 65%', scrub: 2 },
  });

  // 8K: text LEFT → model RIGHT → look left of model, pull back more
  gsap.to(cam, {
    theta: 4.8, phi: 1.2, r: 8, tx: -4.0, ty: -0.2,
    ease: 'none',
    scrollTrigger: { trigger: beat5, start: 'top bottom', end: 'top 20%', scrub: 3 },
  });

  // Cinema/8K text enters from left
  gsap.fromTo('#cinema-text',
    { x: -120, opacity: 0, visibility: 'hidden' },
    {
      x: 0, opacity: 1, visibility: 'visible',
      ease: 'power2.out',
      scrollTrigger: { trigger: beat5, start: 'top 35%', end: 'top 0%', scrub: 2 },
    }
  );

  // ──────────────────────────────────────────
  // BEAT 5→6: Cinema exits, Camera returns to front, Explore enters right
  // ──────────────────────────────────────────
  const beat6 = document.getElementById('explore');

  gsap.to('#cinema-text', {
    x: -120, opacity: 0,
    scrollTrigger: { trigger: beat6, start: 'top bottom', end: 'top 65%', scrub: 2 },
  });

  // Explore: text RIGHT → model LEFT → look right of model, pull back more
  gsap.to(cam, {
    theta: 6.0, phi: 1.2, r: 9, tx: 4.0, ty: -0.2,
    ease: 'none',
    scrollTrigger: { trigger: beat6, start: 'top bottom', end: 'top 25%', scrub: 3 },
  });

  // Explore text enters from right
  gsap.fromTo('#explore-text',
    { x: 150, opacity: 0, visibility: 'hidden' },
    {
      x: 0, opacity: 1, visibility: 'visible',
      ease: 'power2.out',
      scrollTrigger: { trigger: beat6, start: 'top 35%', end: 'top 5%', scrub: 2 },
    }
  );
}

// ============================================
// EXPLORE MODE
// ============================================
document.getElementById('btn-explore').addEventListener('click', () => {
  isExploreMode = true;
  canvas.classList.add('interactive');
  document.getElementById('explore-overlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';

  const pos = camToCartesian(camSmooth);
  const proxy = { x: pos.x, y: pos.y, z: pos.z };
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

  // Hide all text
  gsap.to('.beat-content', { opacity: 0, duration: 0.4 });
  gsap.to('#navbar', { opacity: 0, duration: 0.3 });
});

document.getElementById('btn-exit-explore').addEventListener('click', () => {
  isExploreMode = false;
  controls.enabled = false;
  canvas.classList.remove('interactive');
  document.getElementById('explore-overlay').classList.add('hidden');
  document.body.style.overflow = '';

  gsap.to('#navbar', { opacity: 1, duration: 0.5 });
  ScrollTrigger.refresh();
});

// ============================================
// RENDER LOOP
// ============================================
const LERP = 0.06;

function animate() {
  requestAnimationFrame(animate);

  if (isExploreMode) {
    controls.update();
  } else {
    // Smooth lerp camera state for ultra-smooth movement
    camSmooth.theta += (cam.theta - camSmooth.theta) * LERP;
    camSmooth.phi += (cam.phi - camSmooth.phi) * LERP;
    camSmooth.r += (cam.r - camSmooth.r) * LERP;
    camSmooth.tx += (cam.tx - camSmooth.tx) * LERP;
    camSmooth.ty += (cam.ty - camSmooth.ty) * LERP;
    camSmooth.tz += (cam.tz - camSmooth.tz) * LERP;

    const pos = camToCartesian(camSmooth);
    camera.position.set(pos.x, pos.y, pos.z);
    camera.lookAt(camSmooth.tx, camSmooth.ty, camSmooth.tz);
  }

  renderer.render(scene, camera);
}
animate();

// ============================================
// RESIZE
// ============================================
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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
