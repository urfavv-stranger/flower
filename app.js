(function () {
  'use strict';

  const container = document.getElementById('canvas-container');
  const hintPill = document.getElementById('hint-pill');
  const openLetterBtn = document.getElementById('open-letter-btn');
  const closeLetterBtn = document.getElementById('close-letter-btn');
  const backToRoseBtn = document.getElementById('back-to-rose-btn');
  const letterModal = document.getElementById('letter-modal');
  const letterBackdrop = document.getElementById('letter-backdrop');

  // --- Scene, Camera, Renderer ---
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x180810, 0.045);

  const camera = new THREE.PerspectiveCamera(
    42,
    window.innerWidth / window.innerHeight,
    0.1,
    100
  );

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  container.appendChild(renderer.domElement);

  // --- OrbitControls (Touch & Mobile Friendly) ---
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 2.9;
  controls.maxDistance = 8.2;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = Math.PI * 0.72;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.75;
  controls.rotateSpeed = 0.75;
  controls.zoomSpeed = 0.8;

  // Hide hint after first interaction
  let hintHidden = false;
  function hideHintOnce() {
    if (!hintHidden && hintPill) {
      hintHidden = true;
      hintPill.classList.add('is-hidden');
    }
  }
  controls.addEventListener('start', hideHintOnce);

  // --- Responsive Camera Framing ---
  function updateCameraForViewport() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / h;

    camera.aspect = w / h;

    if (aspect < 0.72) {
      // Portrait mobile: ensure horizontal half-width >= 1.75 units so outer petals never clip
      camera.fov = 48;
      const tanHalfV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      const z = Math.max(6.4, 1.75 / (aspect * tanHalfV));
      controls.maxDistance = Math.max(9.5, z + 2.0);
      camera.position.set(0.35, 1.55, z);
      controls.target.set(0, -0.05, 0);
    } else if (aspect < 1.2 || h < 660) {
      // Tablet / compact landscape
      camera.fov = 45;
      controls.maxDistance = 8.5;
      camera.position.set(0.4, 1.35, 5.4);
      controls.target.set(0, 0.02, 0);
    } else {
      // Desktop / wide landscape
      camera.fov = 40;
      controls.maxDistance = 8.2;
      camera.position.set(0.45, 1.15, 4.45);
      controls.target.set(0, 0.08, 0);
    }

    camera.updateProjectionMatrix();
    controls.update();
  }
  updateCameraForViewport();

  // --- Lighting ---
  const hemiLight = new THREE.HemisphereLight(0xffe0ec, 0x260a16, 0.95);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff4f8, 1.35);
  keyLight.position.set(3.5, 5.5, 4.2);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xff5c9a, 1.15);
  rimLight.position.set(-3.8, 2.2, -3.5);
  scene.add(rimLight);

  const fillLight = new THREE.PointLight(0xff8cb8, 0.85, 10);
  fillLight.position.set(0, 1.2, 2.6);
  scene.add(fillLight);

  // --- Rose Root Group ---
  const roseGroup = new THREE.Group();
  roseGroup.position.y = 0.15;
  scene.add(roseGroup);

  // --- Procedural Petal Geometry Builder ---
  function createPetalGeometry(options) {
    const {
      width,
      height,
      cupDepth,
      outwardCurl,
      tipLip,
      waveAmp,
      baseColorHex,
      midColorHex,
      tipColorHex
    } = options;

    const segU = 18;
    const segV = 20;
    const positions = [];
    const colors = [];
    const uvs = [];
    const indices = [];

    const cBase = new THREE.Color(baseColorHex);
    const cMid = new THREE.Color(midColorHex);
    const cTip = new THREE.Color(tipColorHex);
    const tempColor = new THREE.Color();

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0 = base, 1 = top edge
      // Rose petal width envelope: narrow base, lush rounded upper body
      const envelope = Math.sin(Math.pow(v, 0.72) * Math.PI * 0.92);
      const currentWidth = width * (0.14 + 0.86 * envelope);

      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU; // 0..1 across width
        const uCentered = (u - 0.5) * 2; // -1..1

        // Slight heart-shaped dip at the very top center of the petal
        const topDip = Math.pow(v, 4) * (1 - Math.abs(uCentered)) * 0.045 * height;

        const x = uCentered * currentWidth * 0.5;
        const y = v * height - topDip;

        // Cupping inward around center + outward curl along height + delicate edge lip
        const cup = -cupDepth * (uCentered * uCentered) * Math.sin(v * Math.PI * 0.85);
        const arch = outwardCurl * Math.pow(v, 2.1);
        const lip = tipLip * Math.pow(Math.max(0, v - 0.65) / 0.35, 2) * (1 - 0.35 * uCentered * uCentered);
        const wave = waveAmp * Math.sin(u * Math.PI * 3.0) * Math.pow(v, 2.5);

        const z = cup + arch + lip + wave;

        positions.push(x, y, z);
        uvs.push(u, v);

        // Vertex color gradient: deep rose base -> luminous pink -> blush rim
        if (v < 0.55) {
          tempColor.copy(cBase).lerp(cMid, v / 0.55);
        } else {
          tempColor.copy(cMid).lerp(cTip, (v - 0.55) / 0.45);
        }
        // Subtle darkening near side edges for velvet depth
        const edgeShade = 1.0 - 0.07 * Math.pow(Math.abs(uCentered), 2);
        tempColor.multiplyScalar(edgeShade);

        colors.push(tempColor.r, tempColor.g, tempColor.b);
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = a + (segU + 1);
        const d = c + 1;
        indices.push(a, b, d);
        indices.push(a, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  const petalMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.46,
    metalness: 0.04,
    side: THREE.DoubleSide
  });

  // --- Build Layered Pink Rose Bloom ---
  const bloomGroup = new THREE.Group();
  bloomGroup.position.y = 0.55;
  roseGroup.add(bloomGroup);

  // Tight inner bud core
  const coreGeo = createPetalGeometry({
    width: 0.42,
    height: 0.62,
    cupDepth: 0.16,
    outwardCurl: -0.08,
    tipLip: 0.02,
    waveAmp: 0.008,
    baseColorHex: 0x9e1b4f,
    midColorHex: 0xd93873,
    tipColorHex: 0xff8ab6
  });

  for (let i = 0; i < 4; i++) {
    const corePetal = new THREE.Mesh(coreGeo, petalMaterial);
    const angle = (i / 4) * Math.PI * 2 + 0.3;
    corePetal.rotation.y = angle;
    corePetal.rotation.x = 0.12;
    corePetal.position.set(Math.sin(angle) * 0.045, 0.04, Math.cos(angle) * 0.045);
    bloomGroup.add(corePetal);
  }

  // Phyllotaxis spiral petals (40 petals from inner bud to lush outer bloom)
  const totalPetals = 40;
  const goldenAngle = 2.399963229728653; // ~137.508 deg in radians

  for (let i = 0; i < totalPetals; i++) {
    const t = i / (totalPetals - 1); // 0 = inner, 1 = outermost

    const width = 0.48 + t * 0.66;
    const height = 0.66 + t * 0.46;
    const cupDepth = 0.16 + (1 - t) * 0.06;
    const outwardCurl = -0.05 + t * 0.34;
    const tipLip = t * 0.14;
    const waveAmp = 0.012 + t * 0.022;

    // Color shifts from deeper rose-pink inside to softer luminous blush-pink outside
    const baseColor = new THREE.Color(0xa61e53).lerp(new THREE.Color(0xd6457b), t);
    const midColor = new THREE.Color(0xe64d86).lerp(new THREE.Color(0xff8eb9), t);
    const tipColor = new THREE.Color(0xff9ac0).lerp(new THREE.Color(0xffd8e8), t);

    const petalGeo = createPetalGeometry({
      width,
      height,
      cupDepth,
      outwardCurl,
      tipLip,
      waveAmp,
      baseColorHex: baseColor.getHex(),
      midColorHex: midColor.getHex(),
      tipColorHex: tipColor.getHex()
    });

    const petal = new THREE.Mesh(petalGeo, petalMaterial);
    const angle = i * goldenAngle;
    const radius = 0.06 + Math.pow(t, 0.85) * 0.34;
    const tiltOut = 0.18 + Math.pow(t, 0.92) * 0.92;

    const holder = new THREE.Group();
    holder.rotation.y = angle;
    holder.position.y = -t * 0.14;

    petal.position.set(0, 0, radius);
    petal.rotation.x = tiltOut;
    // Slight organic roll
    petal.rotation.z = Math.sin(i * 1.7) * 0.05;

    holder.add(petal);
    bloomGroup.add(holder);
  }

  // --- Receptacle & Calyx (Sepals) ---
  const greenMat = new THREE.MeshStandardMaterial({
    color: 0x356e43,
    roughness: 0.62,
    metalness: 0.04,
    side: THREE.DoubleSide
  });

  const receptacleGeo = new THREE.SphereGeometry(0.19, 18, 14);
  receptacleGeo.scale(1, 0.78, 1);
  const receptacle = new THREE.Mesh(receptacleGeo, greenMat);
  receptacle.position.y = 0.42;
  roseGroup.add(receptacle);

  const sepalGeo = createPetalGeometry({
    width: 0.18,
    height: 0.54,
    cupDepth: 0.04,
    outwardCurl: 0.24,
    tipLip: 0.05,
    waveAmp: 0.008,
    baseColorHex: 0x265432,
    midColorHex: 0x356e43,
    tipColorHex: 0x4c8c58
  });
  const sepalMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.6,
    metalness: 0.03,
    side: THREE.DoubleSide
  });

  for (let i = 0; i < 5; i++) {
    const sepalHolder = new THREE.Group();
    sepalHolder.rotation.y = (i / 5) * Math.PI * 2 + 0.2;
    sepalHolder.position.y = 0.44;

    const sepal = new THREE.Mesh(sepalGeo, sepalMat);
    sepal.position.set(0, 0, 0.15);
    sepal.rotation.x = 1.65 + (i % 2) * 0.12;
    sepalHolder.add(sepal);
    roseGroup.add(sepalHolder);
  }

  // --- Curved Stem ---
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.42, 0),
    new THREE.Vector3(0.03, -0.25, 0.02),
    new THREE.Vector3(-0.04, -1.05, -0.02),
    new THREE.Vector3(0.02, -1.95, 0.03)
  ]);

  const stemGeo = new THREE.TubeGeometry(stemCurve, 32, 0.052, 12, false);
  const stemMesh = new THREE.Mesh(stemGeo, greenMat);
  roseGroup.add(stemMesh);

  // Subtle thorns
  const thornGeo = new THREE.ConeGeometry(0.028, 0.11, 8);
  const thornPositions = [
    { y: -0.35, rotY: 0.6 },
    { y: -0.82, rotY: 2.7 },
    { y: -1.35, rotY: 4.5 }
  ];
  thornPositions.forEach((tp) => {
    const tGroup = new THREE.Group();
    tGroup.position.y = tp.y;
    tGroup.rotation.y = tp.rotY;
    const thorn = new THREE.Mesh(thornGeo, greenMat);
    thorn.position.set(0, 0, 0.065);
    thorn.rotation.x = Math.PI * 0.42;
    tGroup.add(thorn);
    roseGroup.add(tGroup);
  });

  // --- Leaves ---
  function createLeafCluster(scale) {
    const cluster = new THREE.Group();

    const leafGeo = createPetalGeometry({
      width: 0.42,
      height: 0.72,
      cupDepth: 0.05,
      outwardCurl: 0.12,
      tipLip: 0.02,
      waveAmp: 0.015,
      baseColorHex: 0x255331,
      midColorHex: 0x356e43,
      tipColorHex: 0x4f915a
    });

    // Main terminal leaflet
    const mainLeaf = new THREE.Mesh(leafGeo, sepalMat);
    mainLeaf.rotation.x = 1.25;
    mainLeaf.position.set(0, 0, 0.22);
    cluster.add(mainLeaf);

    // Side leaflets
    [-1, 1].forEach((dir) => {
      const sideLeaf = new THREE.Mesh(leafGeo, sepalMat);
      sideLeaf.scale.set(0.68, 0.68, 0.68);
      sideLeaf.rotation.x = 1.32;
      sideLeaf.rotation.z = dir * 0.55;
      sideLeaf.rotation.y = dir * 0.5;
      sideLeaf.position.set(dir * 0.16, -0.02, 0.12);
      cluster.add(sideLeaf);
    });

    cluster.scale.setScalar(scale);
    return cluster;
  }

  const leaf1 = createLeafCluster(0.85);
  leaf1.position.set(0.01, -0.52, 0.02);
  leaf1.rotation.y = 0.8;
  roseGroup.add(leaf1);

  const leaf2 = createLeafCluster(0.95);
  leaf2.position.set(-0.02, -1.08, -0.01);
  leaf2.rotation.y = -2.1;
  roseGroup.add(leaf2);

  // --- Soft Glowing Bokeh Particles ---
  function createGlowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 230, 240, 1)');
    grad.addColorStop(0.35, 'rgba(255, 145, 190, 0.65)');
    grad.addColorStop(1, 'rgba(255, 120, 175, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  }

  const particleCount = 95;
  const pPositions = new Float32Array(particleCount * 3);
  const pSpeeds = new Float32Array(particleCount);

  for (let i = 0; i < particleCount; i++) {
    pPositions[i * 3] = (Math.random() - 0.5) * 6.5;
    pPositions[i * 3 + 1] = (Math.random() - 0.5) * 5.5;
    pPositions[i * 3 + 2] = (Math.random() - 0.5) * 5.5;
    pSpeeds[i] = 0.12 + Math.random() * 0.25;
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));

  const particleMat = new THREE.PointsMaterial({
    size: 0.14,
    map: createGlowTexture(),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const particles = new THREE.Points(particleGeo, particleMat);
  scene.add(particles);

  // --- Animation Loop ---
  const clock = new THREE.Clock();
  let sparkleBoost = 0;

  function animate() {
    requestAnimationFrame(animate);

    const delta = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();

    // Gentle organic breeze sway on the rose
    roseGroup.rotation.z = Math.sin(elapsed * 0.85) * 0.032;
    roseGroup.rotation.x = Math.cos(elapsed * 0.65) * 0.022;
    roseGroup.position.y = 0.15 + Math.sin(elapsed * 1.1) * 0.025;

    // Drift bokeh particles upward
    const posAttr = particleGeo.getAttribute('position');
    const boostMult = 1 + sparkleBoost * 3.0;
    sparkleBoost = Math.max(0, sparkleBoost - delta * 0.8);

    for (let i = 0; i < particleCount; i++) {
      let y = posAttr.getY(i) + pSpeeds[i] * delta * boostMult;
      let x = posAttr.getX(i) + Math.sin(elapsed * 0.6 + i) * 0.0018;
      if (y > 2.8) {
        y = -2.6;
        x = (Math.random() - 0.5) * 6.5;
      }
      posAttr.setY(i, y);
      posAttr.setX(i, x);
    }
    posAttr.needsUpdate = true;

    controls.update();
    renderer.render(scene, camera);
  }
  animate();

  // --- Resize Handling ---
  window.addEventListener('resize', () => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    updateCameraForViewport();
  });

  // --- Letter Modal Interaction ---
  function openLetter() {
    hideHintOnce();
    sparkleBoost = 1.0;
    letterModal.hidden = false;
    openLetterBtn.setAttribute('aria-expanded', 'true');
    // Trigger CSS transition on next frame
    requestAnimationFrame(() => {
      letterModal.classList.add('is-open');
    });
    closeLetterBtn.focus();
  }

  function closeLetter() {
    letterModal.classList.remove('is-open');
    openLetterBtn.setAttribute('aria-expanded', 'false');
    setTimeout(() => {
      if (!letterModal.classList.contains('is-open')) {
        letterModal.hidden = true;
        openLetterBtn.focus();
      }
    }, 340);
  }

  openLetterBtn.addEventListener('click', openLetter);
  closeLetterBtn.addEventListener('click', closeLetter);
  backToRoseBtn.addEventListener('click', closeLetter);
  letterBackdrop.addEventListener('click', closeLetter);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!letterModal.hidden) closeLetter();
      if (photoModal && !photoModal.hidden) closePhotoModal();
    }
  });

  // --- Floating Photo Card & Lightbox ---
  const photoCardBtn = document.getElementById('photo-card-btn');
  const artiPhoto = document.getElementById('arti-photo');
  const artiPhotoLarge = document.getElementById('arti-photo-large');
  const photoPlaceholder = document.getElementById('photo-placeholder');
  const photoInput = document.getElementById('photo-input');
  const photoModal = document.getElementById('photo-modal');
  const photoBackdrop = document.getElementById('photo-backdrop');
  const closePhotoBtn = document.getElementById('close-photo-btn');
  const changePhotoBtn = document.getElementById('change-photo-btn');

  let hasCustomOrLoadedPhoto = false;
  const SAVED_PHOTO_KEY = 'arti_photo_data';

  function showPhotoSrc(src) {
    hasCustomOrLoadedPhoto = true;
    artiPhoto.src = src;
    artiPhotoLarge.src = src;
    artiPhoto.hidden = false;
    photoPlaceholder.hidden = true;
  }

  function showPhotoPlaceholder() {
    hasCustomOrLoadedPhoto = false;
    artiPhoto.hidden = true;
    photoPlaceholder.hidden = false;
  }

  // Restore saved preview photo if user picked one in browser
  try {
    const savedPhoto = localStorage.getItem(SAVED_PHOTO_KEY);
    if (savedPhoto) {
      showPhotoSrc(savedPhoto);
    }
  } catch (_) {
    // Ignore storage access errors
  }

  artiPhoto.addEventListener('load', () => {
    if (artiPhoto.getAttribute('src')) {
      hasCustomOrLoadedPhoto = true;
      artiPhoto.hidden = false;
      photoPlaceholder.hidden = true;
      artiPhotoLarge.src = artiPhoto.src;
    }
  });

  artiPhoto.addEventListener('error', () => {
    showPhotoPlaceholder();
  });

  if (artiPhoto.complete && artiPhoto.naturalWidth === 0) {
    showPhotoPlaceholder();
  }

  function openPhotoModal() {
    photoModal.hidden = false;
    requestAnimationFrame(() => {
      photoModal.classList.add('is-open');
    });
    closePhotoBtn.focus();
  }

  function closePhotoModal() {
    photoModal.classList.remove('is-open');
    setTimeout(() => {
      if (!photoModal.classList.contains('is-open')) {
        photoModal.hidden = true;
        photoCardBtn.focus();
      }
    }, 340);
  }

  photoCardBtn.addEventListener('click', () => {
    if (hasCustomOrLoadedPhoto) {
      openPhotoModal();
    } else {
      photoInput.click();
    }
  });

  changePhotoBtn.addEventListener('click', () => {
    photoInput.click();
  });

  photoInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target && ev.target.result;
      if (typeof dataUrl === 'string') {
        showPhotoSrc(dataUrl);
        try {
          localStorage.setItem(SAVED_PHOTO_KEY, dataUrl);
        } catch (_) {
          // Ignore quota exceeded for very large images
        }
      }
    };
    reader.readAsDataURL(file);
  });

  closePhotoBtn.addEventListener('click', closePhotoModal);
  photoBackdrop.addEventListener('click', closePhotoModal);

  // --- Romantic Music Player (MP3 + Gentle Web Audio Fallback) ---
  const musicToggleBtn = document.getElementById('music-toggle-btn');
  const musicLabel = document.getElementById('music-label');
  const bgMusic = document.getElementById('bg-music');

  let isMusicPlaying = false;
  let audioCtx = null;
  let synthTimer = null;
  let useSynthFallback = false;

  function setMusicUI(playing) {
    isMusicPlaying = playing;
    musicToggleBtn.classList.toggle('is-playing', playing);
    musicToggleBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    musicToggleBtn.setAttribute('aria-label', playing ? 'Pause romantic music' : 'Play romantic music');
    musicLabel.textContent = playing ? 'Playing' : 'Music';
  }

  // Soft romantic ambient piano/music-box progression (Fmaj7 - Dm7 - Bbmaj7 - Csus4)
  const chordProgression = [
    [349.23, 440.0, 523.25, 659.25], // Fmaj7
    [293.66, 349.23, 440.0, 523.25], // Dm7
    [233.08, 293.66, 349.23, 440.0], // Bbmaj7
    [261.63, 349.23, 392.0, 523.25]  // Csus4
  ];
  let chordStep = 0;
  let noteStep = 0;

  function playSoftNote(freq, durationSec) {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;

    const osc = audioCtx.createOscillator();
    const subOsc = audioCtx.createOscillator();
    const filter = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(freq * 2, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    const subGain = audioCtx.createGain();
    subGain.gain.setValueAtTime(0.18, now);

    osc.connect(filter);
    subOsc.connect(subGain);
    subGain.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(now);
    subOsc.start(now);
    osc.stop(now + durationSec + 0.05);
    subOsc.stop(now + durationSec + 0.05);
  }

  function startSynthMusic() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    if (synthTimer) clearInterval(synthTimer);

    const tick = () => {
      const chord = chordProgression[chordStep % chordProgression.length];
      const freq = chord[noteStep % chord.length];
      playSoftNote(freq, 2.2);
      noteStep++;
      if (noteStep >= chord.length) {
        noteStep = 0;
        chordStep++;
      }
    };
    tick();
    synthTimer = setInterval(tick, 720);
  }

  function stopSynthMusic() {
    if (synthTimer) {
      clearInterval(synthTimer);
      synthTimer = null;
    }
  }

  bgMusic.addEventListener('error', () => {
    useSynthFallback = true;
  });

  async function toggleMusic() {
    if (isMusicPlaying) {
      bgMusic.pause();
      stopSynthMusic();
      setMusicUI(false);
      return;
    }

    if (!useSynthFallback) {
      try {
        bgMusic.volume = 0.65;
        await bgMusic.play();
        setMusicUI(true);
        return;
      } catch (_) {
        // Fallback to built-in romantic melody if assets/music.mp3 is not present
        useSynthFallback = true;
      }
    }

    startSynthMusic();
    setMusicUI(true);
  }

  musicToggleBtn.addEventListener('click', toggleMusic);
})();
