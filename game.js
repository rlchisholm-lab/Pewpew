import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const game = document.getElementById('game');
const startScreen = document.getElementById('startScreen');
const missionScreen = document.getElementById('missionScreen');
const startButton = document.getElementById('startButton');
const assetStatus = document.getElementById('assetStatus');
const assetLabel = document.getElementById('assetLabel');
const assetProgress = document.getElementById('assetProgress');
const touchControls = document.getElementById('touchControls');
const movePad = document.getElementById('movePad');
const moveStick = document.getElementById('moveStick');
const fireTouch = document.getElementById('fireTouch');
const sprintTouch = document.getElementById('sprintTouch');
const reloadTouch = document.getElementById('reloadTouch');
const dialogueScreen = document.getElementById('dialogueScreen');
const speakerName = document.getElementById('speakerName');
const dialogueText = document.getElementById('dialogueText');
const dialogueButton = document.getElementById('dialogueButton');
const continueButton = document.getElementById('continueButton');
const objectiveText = document.getElementById('objectiveText');
const ammoText = document.getElementById('ammoText');
const reserveText = document.getElementById('reserveText');
const healthText = document.getElementById('healthText');
const healthBar = document.getElementById('healthBar');
const damageFlash = document.getElementById('damageFlash');
const cinematicFade = document.getElementById('cinematicFade');
const message = document.getElementById('message');
const minimap = document.getElementById('minimap');
const mapCtx = minimap.getContext('2d');
const touchMode = matchMedia('(pointer: coarse)').matches;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8d927f);
scene.fog = new THREE.FogExp2(0x777b6d, 0.012);

const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 400);
camera.position.set(0, 1.7, 28);
scene.add(camera);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, touchMode ? 1.35 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
game.prepend(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xbfc7af, 0x4a4638, 1.8));
const sun = new THREE.DirectionalLight(0xffe3bd, 2.3);
sun.position.set(-35, 55, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(touchMode ? 1024 : 2048, touchMode ? 1024 : 2048);
sun.shadow.camera.left = -60;
sun.shadow.camera.right = 60;
sun.shadow.camera.top = 60;
sun.shadow.camera.bottom = -60;
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(260, 260),
  new THREE.MeshStandardMaterial({ color: 0x626155, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const campaignProxy = new THREE.Group();
campaignProxy.visible = false;
scene.add(campaignProxy);
for (const [size, position, color] of [
  [[12, 3, .7], [-8, 1.5, 12], 0x58574b],
  [[8, 4, .8], [10, 2, 4], 0x4c4e43],
  [[5, 1.4, 2], [-3, .7, -5], 0x665342],
  [[3.5, 2.2, 2.8], [9, 1.1, -12], 0x555348],
  [[7, .8, 2], [-13, .4, -15], 0x60594a]
]) {
  const obstacle = new THREE.Mesh(
    new THREE.BoxGeometry(...size),
    new THREE.MeshStandardMaterial({ color, roughness: 1 })
  );
  obstacle.position.set(...position);
  obstacle.castShadow = true;
  obstacle.receiveShadow = true;
  campaignProxy.add(obstacle);
}

const loader = new GLTFLoader();
let soldierTemplate = null;
let riggedSoldierTemplate = null;
let soldierBaseHeight = 1;
let soldierBaseMinY = -.5;
let mapRoot = null;
let weaponModel = null;
let soldierReady = false;
let cinematic = 'menu';
let wakeStartedAt = 0;
let dragStartedAt = 0;
let dragProgress = 0;
let dragCompleteRequested = false;
let dialogueIndex = 0;
let soldierPromise = null;
let mapPromise = null;
let weaponPromise = null;
let weaponProxy = null;
let touchLookPointer = null;
let movePointer = null;
let touchMoveX = 0;
let touchMoveY = 0;
let touchSprinting = false;
const assetTasks = new Map();
const introSoldiers = [];

const introWorld = new THREE.Group();
scene.add(introWorld);

function addRoomBox(size, position, color, materialOptions = {}) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(...size),
    new THREE.MeshStandardMaterial({ color, roughness: 0.88, ...materialOptions })
  );
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  introWorld.add(mesh);
  return mesh;
}

function buildWakeRoom() {
  addRoomBox([10, .2, 12], [0, -.12, 29], 0x565044);
  addRoomBox([10, 4.2, .3], [0, 2.1, 35], 0x696657);
  addRoomBox([.3, 4.2, 12], [-5, 2.1, 29], 0x615e52);
  addRoomBox([.3, 4.2, 12], [5, 2.1, 29], 0x615e52);
  addRoomBox([2, 4.2, .3], [-4, 2.1, 23], 0x615e52);
  addRoomBox([2, 4.2, .3], [4, 2.1, 23], 0x615e52);
  addRoomBox([6, .8, .3], [0, 3.8, 23], 0x615e52);
  addRoomBox([.16, 3.4, .36], [-2.15, 1.7, 23], 0x786a50);
  addRoomBox([.16, 3.4, .36], [2.15, 1.7, 23], 0x786a50);
  addRoomBox([10, .2, 12], [0, 4.2, 29], 0x706d5e);

  addRoomBox([2.6, .32, 3.6], [0, .35, 30], 0x382f28);
  addRoomBox([2.5, .28, 3.5], [0, .62, 30], 0x878170);
  addRoomBox([1.2, .22, .72], [0, .84, 31.18], 0xb9ae91);
  addRoomBox([.09, .12, 3.2], [-1.1, .84, 30], 0x555951);
  addRoomBox([.09, .12, 3.2], [1.1, .84, 30], 0x555951);
  addRoomBox([2.2, .1, .12], [0, .84, 28.45], 0x555951);

  addRoomBox([18, .18, 30], [0, -.2, 8], 0x676650);
  addRoomBox([18, 5, .4], [-9, 2.5, 9], 0x57594c);
  addRoomBox([18, 5, .4], [9, 2.5, 9], 0x57594c);
  addRoomBox([.3, 3.5, 9], [-8, 1.75, 18], 0x696b58);
  addRoomBox([.3, 3.5, 9], [8, 1.75, 18], 0x696b58);
}
buildWakeRoom();

function trackAsset(id, label, event, complete = false) {
  if (complete) assetTasks.delete(id);
  else assetTasks.set(id, { label, loaded: event.loaded, total: event.total });

  if (assetTasks.size === 0) {
    assetStatus.classList.add('hidden');
    return;
  }

  assetStatus.classList.remove('hidden');
  assetLabel.textContent = `STREAMING ${label.toUpperCase()}`;
  const tasks = [...assetTasks.values()].filter((task) => task.total > 0);
  const loaded = tasks.reduce((sum, task) => sum + task.loaded, 0);
  const total = tasks.reduce((sum, task) => sum + task.total, 0);
  assetProgress.style.width = total > 0 ? `${Math.round((loaded / total) * 100)}%` : '4%';
}

function showAssetError(label, error) {
  console.error(`Could not load ${label}.`, error);
  assetStatus.classList.remove('hidden');
  assetLabel.textContent = `${label.toUpperCase()} FAILED - USING LOW-DETAIL FALLBACK`;
  assetProgress.style.width = '100%';
}

function createBone(name, parent, position) {
  const bone = new THREE.Bone();
  bone.name = name;
  bone.position.set(...position);
  parent.add(bone);
  return bone;
}

function smoothStep(value, low, high) {
  const t = THREE.MathUtils.clamp((value - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
}

function addHumanoidSkinWeights(geometry) {
  if (geometry.getAttribute('skinIndex')) return;
  const positions = geometry.getAttribute('position');
  const indices = new Uint16Array(positions.count * 4);
  const weights = new Float32Array(positions.count * 4);
  const candidateBones = new Uint16Array(8);
  const candidateWeights = new Float32Array(8);
  for (let vertex = 0; vertex < positions.count; vertex++) {
    const x = positions.getX(vertex);
    const y = positions.getY(vertex);
    const lateral = smoothStep(Math.abs(x), .105, .17);
    const head = smoothStep(y, .30, .43);
    const legs = 1 - smoothStep(y, -.32, -.08);
    const arm = lateral * smoothStep(y, -.18, -.02) * (1 - head) * (1 - legs);
    const center = Math.max(0, 1 - head - legs - arm);
    const side = x < 0;
    const legBone = side ? 10 : 12;
    const shinBone = side ? 11 : 13;
    const upperArmBone = side ? 6 : 8;
    const lowerArmBone = side ? 7 : 9;
    const legBlend = smoothStep(y, -.44, -.28);
    const armBlend = smoothStep(y, .02, .16);
    const spineBlend = smoothStep(y, -.12, .12);
    const chestBlend = smoothStep(y, .08, .24);
    candidateBones[0] = 5;
    candidateBones[1] = legBone;
    candidateBones[2] = shinBone;
    candidateBones[3] = upperArmBone;
    candidateBones[4] = lowerArmBone;
    candidateBones[5] = 1;
    candidateBones[6] = 2;
    candidateBones[7] = 3;
    candidateWeights[0] = head;
    candidateWeights[1] = legs * legBlend;
    candidateWeights[2] = legs * (1 - legBlend);
    candidateWeights[3] = arm * armBlend;
    candidateWeights[4] = arm * (1 - armBlend);
    candidateWeights[5] = center * (1 - spineBlend);
    candidateWeights[6] = center * spineBlend * (1 - chestBlend);
    candidateWeights[7] = center * spineBlend * chestBlend;

    let selectedTotal = 0;
    for (let slot = 0; slot < 4; slot++) {
      let strongest = -1;
      for (let candidate = 0; candidate < candidateWeights.length; candidate++) {
        if (strongest < 0 || candidateWeights[candidate] > candidateWeights[strongest]) strongest = candidate;
      }
      const selectedWeight = Math.max(0, candidateWeights[strongest]);
      indices[vertex * 4 + slot] = candidateBones[strongest];
      weights[vertex * 4 + slot] = selectedWeight;
      selectedTotal += selectedWeight;
      candidateWeights[strongest] = -1;
    }
    if (selectedTotal > 0) {
      for (let slot = 0; slot < 4; slot++) {
        weights[vertex * 4 + slot] /= selectedTotal;
      }
    }
  }
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
}

function rigSoldier(source) {
  const rootBone = new THREE.Bone();
  rootBone.name = 'rootBone';
  const pelvis = createBone('pelvis', rootBone, [0, -.16, 0]);
  const spine = createBone('spine', pelvis, [0, .17, 0]);
  const chest = createBone('chest', spine, [0, .17, 0]);
  const neck = createBone('neck', chest, [0, .09, 0]);
  createBone('head', neck, [0, .06, 0]);
  const leftUpperArm = createBone('leftUpperArm', chest, [-.13, .04, 0]);
  createBone('leftForearm', leftUpperArm, [-.08, -.14, 0]);
  const rightUpperArm = createBone('rightUpperArm', chest, [.13, .04, 0]);
  createBone('rightForearm', rightUpperArm, [.08, -.14, 0]);
  const leftThigh = createBone('leftThigh', pelvis, [-.09, -.07, 0]);
  createBone('leftShin', leftThigh, [0, -.2, 0]);
  const rightThigh = createBone('rightThigh', pelvis, [.09, -.07, 0]);
  createBone('rightShin', rightThigh, [0, -.2, 0]);
  source.add(rootBone);
  source.updateMatrixWorld(true);

  const bones = [];
  rootBone.traverse((bone) => { if (bone.isBone) bones.push(bone); });
  const skeleton = new THREE.Skeleton(bones);
  skeleton.calculateInverses();
  const meshes = [];
  source.traverse((child) => { if (child.isMesh) meshes.push(child); });
  for (const mesh of meshes) {
    addHumanoidSkinWeights(mesh.geometry);
    const skinned = new THREE.SkinnedMesh(mesh.geometry, mesh.material);
    skinned.name = mesh.name;
    skinned.position.copy(mesh.position);
    skinned.quaternion.copy(mesh.quaternion);
    skinned.scale.copy(mesh.scale);
    skinned.castShadow = mesh.castShadow;
    skinned.receiveShadow = mesh.receiveShadow;
    mesh.parent.add(skinned);
    mesh.parent.remove(mesh);
    skinned.bind(skeleton);
  }
  source.updateMatrixWorld(true);
  return source;
}

function createRiggedSoldier() {
  const model = SkeletonUtils.clone(riggedSoldierTemplate);
  const bones = {};
  model.traverse((child) => {
    if (child.isBone) bones[child.name] = child;
  });
  return { model, bones };
}

function fitSoldierModel(model, height = 1.8) {
  const scale = height / Math.max(soldierBaseHeight, .01);
  model.scale.setScalar(scale);
  model.position.y -= soldierBaseMinY * scale;
}

function createWeaponProxy() {
  const proxy = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x292c29, metalness: .45, roughness: .55 });
  const polymer = new THREE.MeshStandardMaterial({ color: 0x414139, roughness: .85 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(.14, .16, .56), polymer);
  body.position.set(0, 0, -.2);
  proxy.add(body);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.025, .03, .55, 8), darkMetal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, .03, -.7);
  proxy.add(barrel);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(.12, .13, .32), polymer);
  stock.position.set(0, -.015, .18);
  proxy.add(stock);
  const magazine = new THREE.Mesh(new THREE.BoxGeometry(.1, .24, .12), darkMetal);
  magazine.position.set(0, -.17, -.22);
  magazine.rotation.x = -.12;
  proxy.add(magazine);
  proxy.position.set(.35, -.34, -.62);
  proxy.rotation.set(-.04, -.12, -.02);
  proxy.visible = false;
  camera.add(proxy);
  return proxy;
}

weaponProxy = createWeaponProxy();

function streamSoldier() {
  if (soldierPromise) return soldierPromise;
  soldierPromise = new Promise((resolve, reject) => {
    loader.load('./modern_tactical_soldier.glb', (gltf) => {
      soldierTemplate = gltf.scene;
      const bounds = new THREE.Box3().setFromObject(soldierTemplate);
      soldierBaseHeight = bounds.max.y - bounds.min.y;
      soldierBaseMinY = bounds.min.y;
      riggedSoldierTemplate = rigSoldier(gltf.scene);
      soldierReady = true;
      upgradeIntroSoldiers();
      trackAsset('soldier', 'SQUAD MODEL', null, true);
      resolve(riggedSoldierTemplate);
    }, (event) => trackAsset('soldier', 'SQUAD MODEL', event), (error) => {
      trackAsset('soldier', 'SQUAD MODEL', null, true);
      showAssetError('Squad model', error);
      reject(error);
    });
  });
  return soldierPromise;
}

function streamMap() {
  if (mapRoot) return Promise.resolve(mapRoot);
  if (mapPromise) return mapPromise;
  mapPromise = new Promise((resolve, reject) => {
    loader.load('./map-/source/Industrial_Ruins_SKETCHFAB_FIXED.glb', (gltf) => {
      const map = gltf.scene;
      map.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      mapRoot = map;
      map.visible = cinematic === 'playing';
      scene.add(mapRoot);
      if (map.visible) campaignProxy.visible = false;
      trackAsset('map', 'RUINS MAP', null, true);
      resolve(mapRoot);
    }, (event) => trackAsset('map', 'RUINS MAP', event), (error) => {
      mapPromise = null;
      trackAsset('map', 'RUINS MAP', null, true);
      showAssetError('Ruins map', error);
      reject(error);
    });
  });
  return mapPromise;
}

function streamWeapon() {
  if (weaponModel) return Promise.resolve(weaponModel);
  if (weaponPromise) return weaponPromise;
  weaponPromise = new Promise((resolve, reject) => {
    loader.load('./m4_-_fps_weapon_animations_pack_v.1.glb', (gltf) => {
      const weapon = gltf.scene;
      const box = new THREE.Box3().setFromObject(weapon);
      const size = box.getSize(new THREE.Vector3());
      const maxAxis = Math.max(size.x, size.y, size.z);
      weapon.scale.setScalar(0.75 / maxAxis);
      weapon.position.set(0.36, -0.34, -0.72);
      weapon.rotation.set(0, -Math.PI / 2, 0);
      weapon.visible = cinematic === 'playing';
      weaponModel = weapon;
      camera.add(weapon);
      if (weaponProxy) weaponProxy.visible = false;
      trackAsset('weapon', 'M4 WEAPON', null, true);
      resolve(weaponModel);
    }, (event) => trackAsset('weapon', 'M4 WEAPON', event), (error) => {
      weaponPromise = null;
      trackAsset('weapon', 'M4 WEAPON', null, true);
      showAssetError('M4 weapon', error);
      reject(error);
    });
  });
  return weaponPromise;
}

void streamSoldier().catch(() => {});

const keys = {};
const raycaster = new THREE.Raycaster();
const clock = new THREE.Clock();
const enemies = [];
const tracers = [];
const hitParticles = [];
let playerYaw = 0;
let playerPitch = 0;
let health = 100;
let ammo = 30;
let reserve = 180;
let reloading = false;
let firing = false;
let lastShot = 0;
let missionIndex = 0;
let started = false;
let dead = false;

const recruitmentDialogue = [
  { speaker: 'SGT. REYES', text: 'Easy. You are safe for now. We found you in the old barracks.' },
  { speaker: 'YOU', text: 'The outpost... what happened?' },
  { speaker: 'SGT. REYES', text: 'The house is compromised. My squad is getting you out. We need another rifle.' },
  { speaker: 'SGT. REYES', text: 'We have you. Stay with us and we will get everyone out. Ready?' }
];

const missions = [
  { name: 'Secure the compound', count: 6, title: 'COMPOUND SECURED', kicker: 'PHASE ONE COMPLETE' },
  { name: 'Clear the central ruins', count: 8, title: 'RUINS CLEARED', kicker: 'PHASE TWO COMPLETE' },
  { name: 'Eliminate the final squad', count: 10, title: 'EXTRACTION AVAILABLE', kicker: 'MISSION COMPLETE' }
];

function spawnEnemy(index) {
  const ring = 18 + missionIndex * 4;
  const angle = (index / Math.max(1, missions[missionIndex].count)) * Math.PI * 2 + Math.random() * 0.8;
  const radius = ring + Math.random() * 12;
  const position = new THREE.Vector3(
    Math.cos(angle) * radius,
    0,
    Math.sin(angle) * radius - 8
  );
  position.x = THREE.MathUtils.clamp(position.x, -65, 65);
  position.z = THREE.MathUtils.clamp(position.z, -65, 65);

  let root;
  let bones = null;
  let hitMeshes = [];
  if (riggedSoldierTemplate) {
    root = new THREE.Group();
    const soldier = createRiggedSoldier();
    fitSoldierModel(soldier.model);
    bones = soldier.bones;
    root.add(soldier.model);
    root.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        hitMeshes.push(child);
      }
    });
  } else {
    root = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.38, 1.15, 4, 8),
      new THREE.MeshStandardMaterial({ color: 0x4b5042, roughness: 0.8 })
    );
    body.position.y = 1;
    body.castShadow = true;
    root.add(body);
    hitMeshes = [body];
  }

  root.position.copy(position);
  scene.add(root);
  enemies.push({
    root,
    bones,
    hitMeshes,
    health: 65,
    speed: 2.3 + Math.random() * 0.7,
    nextShot: 1 + Math.random() * 1.5,
    strafe: Math.random() > 0.5 ? 1 : -1,
    alive: true
  });
}

function beginMission(index) {
  missionIndex = index;
  const mission = missions[index];
  objectiveText.textContent = mission.name;
  for (let i = 0; i < mission.count; i++) spawnEnemy(i);
  if (touchMode) touchControls.classList.add('visible');
}

function showMissionComplete() {
  touchControls.classList.remove('visible');
  if (missionIndex >= missions.length - 1) {
    missionScreen.classList.remove('hidden');
    document.exitPointerLock();
    document.getElementById('missionKicker').textContent = 'MISSION COMPLETE';
    document.getElementById('missionTitle').textContent = 'EXFILTRATION SUCCESS';
    continueButton.textContent = 'PLAY AGAIN';
  } else {
    missionScreen.classList.remove('hidden');
    document.exitPointerLock();
    document.getElementById('missionKicker').textContent = missions[missionIndex].kicker;
    document.getElementById('missionTitle').textContent = missions[missionIndex].title;
    continueButton.textContent = 'CONTINUE';
  }
}

function clearEnemies() {
  for (const enemy of enemies) scene.remove(enemy.root);
  enemies.length = 0;
}

continueButton.addEventListener('click', () => {
  missionScreen.classList.add('hidden');
  if (missionIndex >= missions.length - 1) {
    clearEnemies();
    camera.position.set(0, 1.7, 28);
    health = 100;
    ammo = 30;
    reserve = 180;
    dead = false;
    updateVitals();
    beginMission(0);
  } else {
    clearEnemies();
    camera.position.set(0, 1.7, 28);
    beginMission(missionIndex + 1);
  }
  if (touchMode) touchControls.classList.add('visible');
  else game.requestPointerLock();
});

function createIntroSoldiers() {
  if (introSoldiers.length) return;
  const placements = [
    { x: -1.2, z: 22.2, phase: 0.2 },
    { x: 0, z: 21.8, phase: 1.7 },
    { x: 1.2, z: 22.3, phase: 2.8 }
  ];
  for (const placement of placements) {
    const root = new THREE.Group();
    root.position.set(placement.x, 0, placement.z);
    root.rotation.y = Math.PI;
    introWorld.add(root);
    const placeholder = createPlaceholderSoldier();
    root.add(placeholder);
    introSoldiers.push({
      root,
      phase: placement.phase,
      baseY: 0,
      startX: placement.x,
      startZ: placement.z,
      placeholder,
      bones: null
    });
  }
  upgradeIntroSoldiers();
}

function createPlaceholderSoldier() {
  const actor = new THREE.Group();
  const uniform = new THREE.MeshStandardMaterial({ color: 0x4b5042, roughness: .8 });
  const skin = new THREE.MeshStandardMaterial({ color: 0x9a8066, roughness: .9 });
  const parts = [
    [new THREE.CapsuleGeometry(.29, .72, 4, 7), uniform, [0, 1.02, 0]],
    [new THREE.SphereGeometry(.21, 8, 6), skin, [0, 1.68, 0]],
    [new THREE.SphereGeometry(.24, 8, 5), uniform, [0, 1.82, 0]],
    [new THREE.CapsuleGeometry(.11, .38, 3, 5), uniform, [-.37, 1.05, 0]],
    [new THREE.CapsuleGeometry(.11, .38, 3, 5), uniform, [.37, 1.05, 0]],
    [new THREE.CapsuleGeometry(.13, .52, 3, 5), uniform, [-.14, .42, 0]],
    [new THREE.CapsuleGeometry(.13, .52, 3, 5), uniform, [.14, .42, 0]]
  ];
  for (const [geometry, material, position] of parts) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.castShadow = true;
    actor.add(mesh);
  }
  return actor;
}

function upgradeIntroSoldiers() {
  if (!riggedSoldierTemplate) return;
  for (const soldier of introSoldiers) {
    if (!soldier.placeholder) continue;
    soldier.root.remove(soldier.placeholder);
    const character = createRiggedSoldier();
    fitSoldierModel(character.model);
    soldier.root.add(character.model);
    soldier.placeholder = null;
    soldier.bones = character.bones;
  }
}

function showDialogue() {
  const line = recruitmentDialogue[dialogueIndex];
  speakerName.textContent = line.speaker;
  dialogueText.textContent = line.text;
  dialogueButton.textContent = dialogueIndex === recruitmentDialogue.length - 1 ? "LET'S MOVE" : 'NEXT';
  dialogueScreen.classList.remove('hidden');
}

function beginWakeUp() {
  startScreen.classList.add('hidden');
  game.classList.add('intro-active');
  cinematic = 'wake';
  wakeStartedAt = performance.now();
  camera.position.set(0, .78, 30.55);
  camera.rotation.set(.48, 0, .035, 'YXZ');
  createIntroSoldiers();
  void streamMap().catch(() => {});
}

function beginDrag() {
  dialogueScreen.classList.add('hidden');
  cinematic = 'drag';
  dragStartedAt = performance.now();
  dragCompleteRequested = false;
  for (const [index, soldier] of introSoldiers.entries()) {
    soldier.startX = [-1.15, 0, 1.15][index];
    soldier.startZ = 24.7 + index * .15;
    soldier.root.position.set(soldier.startX, soldier.baseY, soldier.startZ);
  }
  void streamWeapon().catch(() => {});
}

function finishDrag() {
  cinematic = 'loading';
  assetStatus.classList.remove('hidden');
  assetLabel.textContent = 'ENTERING THE RUINS — STREAMING IN THE BACKGROUND';
  joinSquad();
}

function joinSquad() {
  dialogueScreen.classList.add('hidden');
  cinematic = 'playing';
  started = true;
  game.classList.remove('intro-active');
  introWorld.visible = false;
  if (mapRoot) mapRoot.visible = true;
  if (weaponModel) weaponModel.visible = true;
  campaignProxy.visible = !mapRoot;
  if (weaponProxy) weaponProxy.visible = !weaponModel;
  camera.position.set(0, 1.7, 28);
  playerYaw = 0;
  playerPitch = 0;
  camera.rotation.set(0, 0, 0);
  cinematicFade.style.opacity = '0';
  if (touchMode) touchControls.classList.add('visible');
  beginMission(0);
  if (!touchMode) game.requestPointerLock();
}

function updateIntro() {
  if (cinematic === 'wake') {
    const progress = THREE.MathUtils.clamp((performance.now() - wakeStartedAt) / 4200, 0, 1);
    const ease = progress * progress * (3 - 2 * progress);
    camera.position.set(0, THREE.MathUtils.lerp(.78, 1.7, ease), THREE.MathUtils.lerp(30.55, 27.8, ease));
    camera.rotation.set(THREE.MathUtils.lerp(.48, 0, ease), 0, THREE.MathUtils.lerp(.035, 0, ease), 'YXZ');
    if (progress === 1) {
      cinematic = 'dialogue';
      showDialogue();
    }
  } else if (cinematic === 'drag') {
    dragProgress = THREE.MathUtils.clamp((performance.now() - dragStartedAt) / 5800, 0, 1);
    const pull = dragProgress * dragProgress * (3 - 2 * dragProgress);
    const tug = Math.sin(dragProgress * Math.PI * 10) * (1 - dragProgress) * .045;
    camera.position.set(tug, THREE.MathUtils.lerp(1.7, .82, Math.min(1, pull * 2.5)), THREE.MathUtils.lerp(27.8, 19.8, pull));
    camera.rotation.set(-.08 + Math.sin(dragProgress * 38) * .025, 0, tug * .4, 'YXZ');
    cinematicFade.style.opacity = `${smoothStep(dragProgress, .77, 1)}`;
    if (dragProgress === 1 && !dragCompleteRequested) {
      dragCompleteRequested = true;
      void finishDrag();
    }
  }
}

function updateIntroSoldiers(elapsed) {
  if (!introWorld.visible) return;
  for (const soldier of introSoldiers) {
    const walking = cinematic === 'drag';
    if (walking) {
      const progress = THREE.MathUtils.clamp((performance.now() - dragStartedAt) / 5800, 0, 1);
      soldier.root.position.x = soldier.startX + Math.sin(progress * Math.PI * 1.7 + soldier.phase) * .08;
      soldier.root.position.z = THREE.MathUtils.lerp(soldier.startZ, 16.8, progress);
    }
    const stride = walking ? elapsed : elapsed * .65;
    soldier.root.position.y = soldier.baseY + Math.abs(Math.sin(stride * 8 + soldier.phase)) * (walking ? .035 : .012);
    soldier.root.rotation.z = Math.sin(elapsed * (walking ? 8 : 1.1) + soldier.phase) * (walking ? .018 : .01);
    animateSoldierRig(soldier.bones, stride, soldier.phase, walking, walking);
  }
}

function animateSoldierRig(bones, elapsed, phase, walking, pulling = false) {
  if (!bones) return;
  const stride = walking ? Math.sin(elapsed * 8 + phase) : Math.sin(elapsed * 1.6 + phase) * .025;
  bones.leftThigh.rotation.x = stride * .48;
  bones.rightThigh.rotation.x = -stride * .48;
  bones.leftUpperArm.rotation.x = -stride * .34;
  bones.rightUpperArm.rotation.x = stride * .34;
  bones.leftForearm.rotation.x = pulling ? -.55 : -.12;
  bones.rightForearm.rotation.x = pulling ? -.55 : -.12;
  bones.chest.rotation.z = Math.sin(elapsed * 1.2 + phase) * (walking ? .025 : .01);
  bones.head.rotation.x = pulling ? -.08 : 0;
  if (pulling) {
    bones.leftUpperArm.rotation.z = -.45;
    bones.rightUpperArm.rotation.z = .45;
  } else {
    bones.leftUpperArm.rotation.z = 0;
    bones.rightUpperArm.rotation.z = 0;
  }
}

startButton.addEventListener('click', () => {
  beginWakeUp();
});

dialogueButton.addEventListener('click', () => {
  if (cinematic !== 'dialogue') return;
  if (dialogueIndex === recruitmentDialogue.length - 1) {
    beginDrag();
    return;
  }
  dialogueIndex++;
  showDialogue();
});

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== game && started && !missionScreen.classList.contains('hidden')) return;
});

document.addEventListener('mousemove', (event) => {
  if (document.pointerLockElement !== game) return;
  playerYaw -= event.movementX * 0.0022;
  playerPitch -= event.movementY * 0.0022;
  playerPitch = THREE.MathUtils.clamp(playerPitch, -1.45, 1.45);
});

function updateMovePad(event) {
  const bounds = movePad.getBoundingClientRect();
  const centerX = bounds.left + bounds.width / 2;
  const centerY = bounds.top + bounds.height / 2;
  const radius = bounds.width / 2 - 30;
  const dx = event.clientX - centerX;
  const dy = event.clientY - centerY;
  const length = Math.hypot(dx, dy);
  const scale = length > radius ? radius / length : 1;
  const x = dx * scale;
  const y = dy * scale;
  touchMoveX = x / radius;
  touchMoveY = y / radius;
  moveStick.style.transform = `translate(${x}px, ${y}px)`;
}

movePad.addEventListener('pointerdown', (event) => {
  if (!touchMode || !started) return;
  event.preventDefault();
  event.stopPropagation();
  movePointer = event.pointerId;
  movePad.setPointerCapture(event.pointerId);
  updateMovePad(event);
});
movePad.addEventListener('pointermove', (event) => {
  if (event.pointerId === movePointer) updateMovePad(event);
});
function releaseMovePad(event) {
  if (event.pointerId !== movePointer) return;
  movePointer = null;
  touchMoveX = 0;
  touchMoveY = 0;
  moveStick.style.transform = 'translate(0, 0)';
}
movePad.addEventListener('pointerup', releaseMovePad);
movePad.addEventListener('pointercancel', releaseMovePad);

const lookArea = document.getElementById('touchLookArea');
let lastLookX = 0;
let lastLookY = 0;
lookArea.addEventListener('pointerdown', (event) => {
  if (!touchMode || !started) return;
  event.preventDefault();
  touchLookPointer = event.pointerId;
  lastLookX = event.clientX;
  lastLookY = event.clientY;
  lookArea.setPointerCapture(event.pointerId);
});
lookArea.addEventListener('pointermove', (event) => {
  if (event.pointerId !== touchLookPointer) return;
  const dx = event.clientX - lastLookX;
  const dy = event.clientY - lastLookY;
  lastLookX = event.clientX;
  lastLookY = event.clientY;
  playerYaw -= dx * .004;
  playerPitch = THREE.MathUtils.clamp(playerPitch - dy * .004, -1.35, 1.35);
});
function releaseLook(event) {
  if (event.pointerId === touchLookPointer) touchLookPointer = null;
}
lookArea.addEventListener('pointerup', releaseLook);
lookArea.addEventListener('pointercancel', releaseLook);

fireTouch.addEventListener('pointerdown', (event) => {
  if (!touchMode || !started) return;
  event.preventDefault();
  event.stopPropagation();
  fireTouch.setPointerCapture(event.pointerId);
  firing = true;
  fireTouch.classList.add('active');
  shoot();
});
function stopTouchFire() {
  firing = false;
  fireTouch.classList.remove('active');
}
fireTouch.addEventListener('pointerup', stopTouchFire);
fireTouch.addEventListener('pointercancel', stopTouchFire);

sprintTouch.addEventListener('pointerdown', (event) => {
  if (!touchMode || !started) return;
  event.preventDefault();
  event.stopPropagation();
  sprintTouch.setPointerCapture(event.pointerId);
  touchSprinting = true;
  sprintTouch.classList.add('active');
});
function stopTouchSprint() {
  touchSprinting = false;
  sprintTouch.classList.remove('active');
}
sprintTouch.addEventListener('pointerup', stopTouchSprint);
sprintTouch.addEventListener('pointercancel', stopTouchSprint);
reloadTouch.addEventListener('pointerdown', (event) => {
  if (!touchMode || !started) return;
  event.preventDefault();
  event.stopPropagation();
  reload();
});

document.addEventListener('keydown', (event) => {
  keys[event.code] = true;
  if (event.code === 'KeyR') reload();
});
document.addEventListener('keyup', (event) => { keys[event.code] = false; });
document.addEventListener('mousedown', (event) => {
  if (!touchMode && event.button === 0) {
    firing = true;
    shoot();
  }
});
document.addEventListener('mouseup', (event) => {
  if (!touchMode && event.button === 0) firing = false;
});

function reload() {
  if (reloading || ammo === 30 || reserve <= 0) return;
  reloading = true;
  showMessage('RELOADING');
  setTimeout(() => {
    const needed = 30 - ammo;
    const taken = Math.min(needed, reserve);
    ammo += taken;
    reserve -= taken;
    reloading = false;
    updateAmmo();
  }, 1450);
}

function shoot() {
  if (!started || (!touchMode && document.pointerLockElement !== game) || reloading || dead) return;
  const now = performance.now();
  if (now - lastShot < 90) return;
  lastShot = now;
  if (ammo <= 0) {
    reload();
    return;
  }
  ammo--;
  updateAmmo();

  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  raycaster.far = 120;
  const targets = [];
  for (const enemy of enemies) {
    if (enemy.alive) targets.push(...enemy.hitMeshes);
  }
  const hits = raycaster.intersectObjects(targets, false);
  if (hits.length) {
    let enemy = enemies.find((item) => item.hitMeshes.includes(hits[0].object));
    if (enemy) {
      enemy.health -= 34;
      spawnHit(hits[0].point);
      if (enemy.health <= 0) killEnemy(enemy);
    }
  }

  const muzzle = new THREE.Vector3(0.33, -0.28, -0.9);
  camera.localToWorld(muzzle);
  const end = raycaster.ray.at(hits.length ? hits[0].distance : 100, new THREE.Vector3());
  addTracer(muzzle, end);
}

function killEnemy(enemy) {
  if (!enemy.alive) return;
  enemy.alive = false;
  scene.remove(enemy.root);
  enemies.splice(enemies.indexOf(enemy), 1);
  if (enemies.length === 0) showMissionComplete();
}

function spawnHit(point) {
  for (let i = 0; i < 5; i++) {
    const p = new THREE.Mesh(
      new THREE.SphereGeometry(0.025, 4, 4),
      new THREE.MeshBasicMaterial({ color: 0x8f1d12 })
    );
    p.position.copy(point);
    p.userData.velocity = new THREE.Vector3(
      (Math.random() - .5) * 2,
      Math.random() * 2,
      (Math.random() - .5) * 2
    );
    p.userData.life = 0.5;
    scene.add(p);
    hitParticles.push(p);
  }
}

function addTracer(from, to) {
  const geometry = new THREE.BufferGeometry().setFromPoints([from, to]);
  const line = new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({ color: 0xffc56b, transparent: true, opacity: 0.85 })
  );
  line.userData.life = 0.07;
  scene.add(line);
  tracers.push(line);
}

function showMessage(text) {
  message.textContent = text;
  message.style.opacity = '1';
  clearTimeout(showMessage.timer);
  showMessage.timer = setTimeout(() => { message.style.opacity = '0'; }, 1100);
}

function takeDamage(amount) {
  if (dead) return;
  health = Math.max(0, health - amount);
  updateVitals();
  damageFlash.style.opacity = '1';
  setTimeout(() => { damageFlash.style.opacity = '0'; }, 100);
  if (health <= 0) {
    dead = true;
    touchControls.classList.remove('visible');
    document.exitPointerLock();
    missionScreen.classList.remove('hidden');
    document.getElementById('missionKicker').textContent = 'K.I.A.';
    document.getElementById('missionTitle').textContent = 'OPERATIVE DOWN';
    continueButton.textContent = 'TRY AGAIN';
  }
}

function updateVitals() {
  healthText.textContent = health;
  healthBar.style.width = `${health}%`;
  healthBar.style.background = health > 35 ? '#f0a74b' : '#cf4a35';
}

function updateAmmo() {
  ammoText.textContent = ammo;
  reserveText.textContent = reserve;
}

function updatePlayer(delta) {
  if (!started || dead || (!touchMode && document.pointerLockElement !== game)) return;
  camera.rotation.set(playerPitch, playerYaw, 0, 'YXZ');

  const forward = new THREE.Vector3(-Math.sin(playerYaw), 0, -Math.cos(playerYaw));
  const right = new THREE.Vector3(Math.cos(playerYaw), 0, -Math.sin(playerYaw));
  const movement = new THREE.Vector3();
  if (keys.KeyW) movement.add(forward);
  if (keys.KeyS) movement.sub(forward);
  if (keys.KeyD) movement.add(right);
  if (keys.KeyA) movement.sub(right);
  movement.addScaledVector(right, touchMoveX);
  movement.addScaledVector(forward, -touchMoveY);
  if (movement.lengthSq()) {
    movement.normalize();
    const speed = keys.ShiftLeft || touchSprinting ? 9 : 5.5;
    camera.position.addScaledVector(movement, speed * delta);
  }
  camera.position.x = THREE.MathUtils.clamp(camera.position.x, -72, 72);
  camera.position.z = THREE.MathUtils.clamp(camera.position.z, -72, 72);
  camera.position.y = 1.7;
}

function updateEnemies(delta, elapsed) {
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    const toPlayer = camera.position.clone().sub(enemy.root.position);
    toPlayer.y = 0;
    const distance = toPlayer.length();
    const direction = toPlayer.normalize();
    if (distance > 13) {
      enemy.root.position.addScaledVector(direction, enemy.speed * delta);
    } else if (distance < 7) {
      enemy.root.position.addScaledVector(direction, -enemy.speed * .45 * delta);
    } else {
      const side = new THREE.Vector3(-direction.z, 0, direction.x).multiplyScalar(enemy.strafe);
      enemy.root.position.addScaledVector(side, enemy.speed * .25 * delta);
    }
    enemy.root.position.x = THREE.MathUtils.clamp(enemy.root.position.x, -75, 75);
    enemy.root.position.z = THREE.MathUtils.clamp(enemy.root.position.z, -75, 75);
    enemy.root.lookAt(camera.position.x, enemy.root.position.y, camera.position.z);
    animateSoldierRig(enemy.bones, elapsed, enemy.root.id, true);

    enemy.nextShot -= delta;
    if (enemy.nextShot <= 0 && distance < 38) {
      enemy.nextShot = 1.1 + Math.random() * 1.5;
      const accuracy = THREE.MathUtils.clamp(distance / 45, 0.15, 0.65);
      if (Math.random() > accuracy) {
        takeDamage(4 + Math.floor(Math.random() * 6));
      }
      const origin = enemy.root.position.clone().add(new THREE.Vector3(0, 1.35, 0));
      addTracer(origin, camera.position.clone());
    }
  }
}

function updateEffects(delta) {
  for (let i = tracers.length - 1; i >= 0; i--) {
    tracers[i].userData.life -= delta;
    if (tracers[i].userData.life <= 0) {
      scene.remove(tracers[i]);
      tracers.splice(i, 1);
    }
  }
  for (let i = hitParticles.length - 1; i >= 0; i--) {
    const p = hitParticles[i];
    p.userData.life -= delta;
    p.userData.velocity.y -= 5 * delta;
    p.position.addScaledVector(p.userData.velocity, delta);
    if (p.userData.life <= 0) {
      scene.remove(p);
      hitParticles.splice(i, 1);
    }
  }
}

function drawMinimap() {
  const w = minimap.width;
  const h = minimap.height;
  mapCtx.clearRect(0, 0, w, h);
  mapCtx.fillStyle = 'rgba(10,12,10,.9)';
  mapCtx.fillRect(0, 0, w, h);

  mapCtx.save();
  mapCtx.translate(w / 2, h / 2);
  mapCtx.strokeStyle = 'rgba(220,220,190,.12)';
  mapCtx.lineWidth = 1;
  for (let r = 30; r < 100; r += 30) {
    mapCtx.beginPath();
    mapCtx.arc(0, 0, r, 0, Math.PI * 2);
    mapCtx.stroke();
  }

  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    const dx = enemy.root.position.x - camera.position.x;
    const dz = enemy.root.position.z - camera.position.z;
    mapCtx.fillStyle = '#cf4a35';
    mapCtx.beginPath();
    mapCtx.arc(dx, dz, 3, 0, Math.PI * 2);
    mapCtx.fill();
  }

  mapCtx.rotate(-playerYaw);
  mapCtx.fillStyle = '#f0a74b';
  mapCtx.beginPath();
  mapCtx.moveTo(0, -7);
  mapCtx.lineTo(5, 6);
  mapCtx.lineTo(-5, 6);
  mapCtx.closePath();
  mapCtx.fill();
  mapCtx.restore();
}

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  updateIntro();
  updateIntroSoldiers(elapsed);
  updatePlayer(delta);
  updateEnemies(delta, elapsed);
  updateEffects(delta);
  if (firing) shoot();
  drawMinimap();
  renderer.render(scene, camera);
}

updateAmmo();
updateVitals();
animate();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
