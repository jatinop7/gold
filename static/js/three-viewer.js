const canvas = document.querySelector('[data-model-type]');
const loading = document.querySelector('[data-model-loading]');
const modelTab = document.querySelector('[data-show-3d]');

function disableViewer() {
  if (loading) loading.hidden = true;
  if (modelTab) {
    modelTab.disabled = true;
    modelTab.textContent = '3D preview unavailable';
    modelTab.title = 'The realistic product photo is still available.';
  }
}

async function startViewer() {
  if (!canvas) return;

  let THREE;
  try {
    THREE = await import('https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js');
  } catch (error) {
    disableViewer();
    return;
  }

  const host = canvas.parentElement;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 0.12, 4.15);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch (error) {
    disableViewer();
    return;
  }
  if (loading) loading.hidden = true;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // A small softbox studio creates the broad, recognizable reflections that polished gold needs.
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x53483e);
  const addSoftbox = (position, dimensions, color) => {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false }),
    );
    panel.position.set(...position);
    panel.scale.set(...dimensions, 1);
    panel.lookAt(0, 0, 0);
    studio.add(panel);
  };
  addSoftbox([-2.6, 2.1, 2.7], [2.5, 1.2], 0xfff5de);
  addSoftbox([2.8, 0.5, 2.3], [0.7, 3.0], 0xffedc9);
  addSoftbox([0.2, 3.1, -1.8], [3.0, 0.65], 0xffffff);
  addSoftbox([-3.1, -0.6, -1.0], [0.75, 2.5], 0x30261f);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const studioEnvironment = pmrem.fromScene(studio, 0.035);
  const studioTexture = studioEnvironment.texture;
  scene.environment = studioTexture;
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight(0xfff8e8, 0x5b493a, 2.2));
  const key = new THREE.DirectionalLight(0xfff2cc, 4.0);
  key.position.set(-3, 4, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 12;
  key.shadow.bias = -0.00015;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 2.3);
  fill.position.set(3, 0, 4);
  scene.add(fill);
  const rim = new THREE.PointLight(0xd89f37, 45, 10);
  rim.position.set(0, -2.5, 2.5);
  scene.add(rim);

  const gold = new THREE.MeshPhysicalMaterial({ color: 0xc48a2c, metalness: 0.86, roughness: 0.2, clearcoat: 0.62, clearcoatRoughness: 0.12, envMapIntensity: 1.65 });
  const paleGold = new THREE.MeshPhysicalMaterial({ color: 0xf1d08a, metalness: 0.82, roughness: 0.18, clearcoat: 0.7, clearcoatRoughness: 0.1, envMapIntensity: 1.75 });
  const gem = new THREE.MeshPhysicalMaterial({ color: 0xeaf7f5, metalness: 0.06, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.025, transmission: 0.2, ior: 2.2, thickness: 0.5, flatShading: true, envMapIntensity: 1.7 });
  const group = new THREE.Group();
  scene.add(group);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ color: 0x604c33, opacity: 0.17 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.17;
  floor.receiveShadow = true;
  scene.add(floor);

  const addMesh = (geometry, material, position, scale) => {
    const mesh = new THREE.Mesh(geometry, material);
    if (position) mesh.position.set(...position);
    if (scale) mesh.scale.set(...scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const bead = (position, radius = 0.06, material = paleGold) => addMesh(new THREE.SphereGeometry(radius, 20, 14), material, position);
  const line = (points, radius, material = gold) => {
    const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
    return addMesh(new THREE.TubeGeometry(curve, 72, radius, 10, false), material);
  };
  const makeFlower = (x, y, z, scale = 1) => {
    for (let petal = 0; petal < 5; petal += 1) {
      const angle = (petal / 5) * Math.PI * 2;
      const bloom = bead([x + Math.cos(angle) * 0.12 * scale, y + Math.sin(angle) * 0.12 * scale, z], 0.075 * scale, paleGold);
      bloom.scale.set(0.72, 1.14, 0.48);
    }
    bead([x, y, z + 0.055], 0.059 * scale, gem);
  };
  const torus = (radius, tube, position, material = gold) => addMesh(new THREE.TorusGeometry(radius, tube, 32, 160), material, position);

  const type = canvas.dataset.modelType;
  if (type === 'ring') {
    const shank = torus(0.89, 0.105, [0, -0.11, 0]);
    shank.rotation.x = 0.16;
    line([[-0.59, -0.08, 0.02], [-0.4, 0.32, 0.02], [-0.16, 0.67, 0.02]], 0.065, paleGold);
    line([[0.59, -0.08, 0.02], [0.4, 0.32, 0.02], [0.16, 0.67, 0.02]], 0.065, paleGold);
    const setting = torus(0.19, 0.034, [0, 0.76, 0.035], paleGold);
    const stone = addMesh(new THREE.IcosahedronGeometry(0.19, 1), gem, [0, 0.87, 0.05]);
    stone.rotation.y = 0.4;
    [[-0.145, 0.9, 0.05], [0.145, 0.9, 0.05], [-0.11, 0.75, 0.05], [0.11, 0.75, 0.05]].forEach(point => {
      const claw = addMesh(new THREE.ConeGeometry(0.025, 0.12, 12), paleGold, point);
      claw.rotation.z = point[0] * 1.8;
    });
    setting.rotation.z = 0.04;
  } else if (type === 'bracelet') {
    const cuff = torus(0.87, 0.105, [0, 0, 0]);
    cuff.rotation.x = 0.16;
    for (let index = 0; index < 14; index += 1) {
      const angle = (index / 14) * Math.PI * 2;
      bead([Math.cos(angle) * 0.87, Math.sin(angle) * 0.87, 0.08], index % 2 === 0 ? 0.075 : 0.045, index % 2 === 0 ? paleGold : gold);
    }
  } else if (type === 'hoops') {
    [-0.47, 0.47].forEach(x => {
      const hoop = torus(0.39, 0.09, [x, 0, 0]);
      hoop.rotation.x = 0.12;
      bead([x, 0.43, 0.02], 0.07, paleGold);
    });
  } else if (type === 'studs') {
    [-0.48, 0.48].forEach(x => {
      makeFlower(x, 0.05, 0, 1.17);
      bead([x, -0.13, -0.1], 0.055, paleGold);
    });
  } else if (type === 'jhumkas') {
    [-0.48, 0.48].forEach(x => {
      bead([x, 0.52, 0], 0.075, paleGold);
      const cap = addMesh(new THREE.ConeGeometry(0.22, 0.19, 32), paleGold, [x, 0.3, 0]);
      cap.rotation.x = Math.PI;
      const domeProfile = [new THREE.Vector2(0, -0.18), new THREE.Vector2(0.12, -0.17), new THREE.Vector2(0.2, -0.11), new THREE.Vector2(0.25, -0.01), new THREE.Vector2(0.24, 0.09), new THREE.Vector2(0.18, 0.18), new THREE.Vector2(0.08, 0.23), new THREE.Vector2(0, 0.24)];
      const bell = addMesh(new THREE.LatheGeometry(domeProfile, 72), gold, [x, -0.01, 0]);
      const rim = torus(0.22, 0.045, [x, -0.21, 0], paleGold);
      rim.scale.set(1, 0.58, 1);
      for (let detail = 0; detail < 12; detail += 1) {
        const angle = (detail / 12) * Math.PI * 2;
        const cord = line([[x + Math.cos(angle) * 0.04, 0.19, Math.sin(angle) * 0.035], [x + Math.cos(angle) * 0.19, 0.05, Math.sin(angle) * 0.16], [x + Math.cos(angle) * 0.235, -0.11, Math.sin(angle) * 0.19]], 0.008, paleGold);
        bead([x + Math.cos(angle) * 0.235, -0.27, Math.sin(angle) * 0.19], 0.025, paleGold);
      }
    });
  } else {
    line([[-0.77, 0.77, 0], [-0.66, 0.15, 0], [-0.36, -0.32, 0], [0, -0.57, 0], [0.36, -0.32, 0], [0.66, 0.15, 0], [0.77, 0.77, 0]], 0.033, paleGold);
    line([[0, -0.54, 0], [0, -0.68, 0], [0, -0.77, 0]], 0.045, gold);
    if (type === 'pendant') {
      torus(0.25, 0.07, [0, -0.91, 0]);
      makeFlower(0, -0.91, 0.06, 0.82);
    } else {
      makeFlower(0, -0.93, 0.06, 1.18);
    }
  }

  const resize = () => {
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host);
  resize();

  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let zoom = 4.15;
  let moved = false;
  canvas.addEventListener('pointerdown', event => {
    dragging = true;
    moved = true;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('is-dragging');
  });
  canvas.addEventListener('pointermove', event => {
    if (!dragging) return;
    group.rotation.y += (event.clientX - lastX) * 0.012;
    group.rotation.x = THREE.MathUtils.clamp(group.rotation.x + (event.clientY - lastY) * 0.009, -0.7, 0.7);
    lastX = event.clientX;
    lastY = event.clientY;
  });
  const endDrag = () => { dragging = false; canvas.classList.remove('is-dragging'); };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    zoom = THREE.MathUtils.clamp(zoom + Math.sign(event.deltaY) * 0.25, 3.0, 5.7);
    camera.position.z = zoom;
  }, { passive: false });

  host.querySelector('[data-zoom-in]')?.addEventListener('click', () => {
    zoom = Math.max(3.0, zoom - 0.35);
    camera.position.z = zoom;
  });
  host.querySelector('[data-zoom-out]')?.addEventListener('click', () => {
    zoom = Math.min(5.7, zoom + 0.35);
    camera.position.z = zoom;
  });
  host.querySelector('[data-reset-view]')?.addEventListener('click', () => {
    group.rotation.set(0, 0, 0);
    zoom = 4.15;
    camera.position.set(0, 0.12, zoom);
  });

  const clock = new THREE.Clock();
  function render() {
    const elapsed = clock.getElapsedTime();
    if (!dragging && !moved) group.rotation.y = Math.sin(elapsed * 0.35) * 0.18;
    renderer.render(scene, camera);
    requestAnimationFrame(render);
  }
  render();
}

startViewer();
