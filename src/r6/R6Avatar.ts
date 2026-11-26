// ============================================================
// R6Avatar — REAL Roblox R6 character rig for Three.js/Remotion
// ------------------------------------------------------------
// - Classic R6 proportions & Motor6D joint pivots (in studs):
//   Torso 2x2x1 @ y=3 · Head ~1.25 @ y=4.5 (neck pivot y=4)
//   Shoulder pivots (±1, 3.5) · Hip pivots (±0.5, 2) · total ≈5.125 studs
//   1 stud = 0.34 m → ≈1.74 m. Scaled here: K units per stud so the
//   character is ≈3.38 world units tall (matches Ep1 v1 scene scale).
// - ALL visible surfaces use REAL Roblox assets fetched anonymously
//   via assetdelivery / rbxfetch (see ASSETS.md in this folder):
//   face decals, classic shirt/pants template textures (585x559,
//   official panel layout), Pal Hair + Auburn Hair glTF meshes.
// - Poses are pure functions of frame: callers rotate the pivot
//   groups (head/armL/armR/legL/legR) — exactly like Motor6D
//   Transform = Pose.CFrame in real R6.
// ============================================================
import * as THREE from 'three';
import {staticFile} from 'remotion';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

export type R6FaceName = 'smile' | 'worried' | 'creepy' | 'blank';
export type R6Hair = 'pal' | 'auburn' | null;

export type R6Assets = {
  faces: Record<R6FaceName, THREE.Texture>;
  shirt: THREE.Texture;
  pants: THREE.Texture;
  palHair: THREE.Object3D;
  auburnHair: THREE.Object3D;
};

let cache: Promise<R6Assets> | null = null;
export const loadR6Assets = (): Promise<R6Assets> => {
  if (!cache) {
    cache = (async () => {
      const tl = new THREE.TextureLoader();
      const gl = new GLTFLoader();
      const [smile, worried, creepy, blank, shirt, pants, pal, auburn] = await Promise.all([
        tl.loadAsync(staticFile('r6/face_smile.png')),
        tl.loadAsync(staticFile('r6/face_worried.png')),
        tl.loadAsync(staticFile('r6/face_creepy.png')),
        tl.loadAsync(staticFile('r6/face_blank.png')),
        tl.loadAsync(staticFile('r6/shirt_jacket.png')),
        tl.loadAsync(staticFile('r6/pants_oakley.png')),
        gl.loadAsync(staticFile('r6/palhair/Pal_Hair_83293901.gltf')),
        gl.loadAsync(staticFile('r6/auburn/Auburn_Hair_13332444.gltf')),
      ]);
      for (const t of [smile, worried, creepy, blank, shirt, pants]) {
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      }
      return {
        faces: {smile, worried, creepy, blank},
        shirt, pants,
        palHair: pal.scene, auburnHair: auburn.scene,
      };
    })();
  }
  return cache;
};

// ---- classic clothing template (585x559) panel layout (official) ----
const TW = 585, TH = 559;
type Rect = [number, number, number, number]; // x, y, w, h (top-left origin)
const TORSO = {
  up: [231, 8, 128, 64] as Rect, front: [231, 74, 128, 128] as Rect,
  down: [231, 204, 128, 64] as Rect, right: [165, 74, 64, 128] as Rect,
  left: [361, 74, 64, 128] as Rect, back: [427, 74, 128, 128] as Rect,
};
// limb blocks: right limb block sits left in the image, left limb block right
const LIMB_R = { // panels in block order L / B / R / F
  L: [19, 355, 64, 128] as Rect, B: [85, 355, 64, 128] as Rect,
  R: [151, 355, 64, 128] as Rect, F: [217, 355, 64, 128] as Rect,
  up: [217, 289, 64, 64] as Rect, down: [217, 485, 64, 64] as Rect,
};
const LIMB_L = { // panels in block order F / L / B / R
  F: [308, 355, 64, 128] as Rect, L: [374, 355, 64, 128] as Rect,
  B: [440, 355, 64, 128] as Rect, R: [506, 355, 64, 128] as Rect,
  up: [308, 289, 64, 64] as Rect, down: [308, 485, 64, 64] as Rect,
};

const panel = (base: THREE.Texture, [x, y, w, h]: Rect): THREE.Texture => {
  const t = base.clone();
  t.repeat.set(w / TW, h / TH);
  t.offset.set(x / TW, 1 - (y + h) / TH);
  t.needsUpdate = true;
  return t;
};

const lam = (c: string) => new THREE.MeshLambertMaterial({color: c});
const lamTex = (t: THREE.Texture) => new THREE.MeshLambertMaterial({map: t});

// Box material order in three.js: [+x, -x, +y, -y, +z front, -z back]
// Template semantics: a part's "L" panel always lands on its +x face,
// "R" on -x, "F" on +z, "B" on -z (character faces +z).
const limbMats = (tex: THREE.Texture, block: typeof LIMB_R) => [
  lamTex(panel(tex, block.L)), lamTex(panel(tex, block.R)),
  lamTex(panel(tex, block.up)), lamTex(panel(tex, block.down)),
  lamTex(panel(tex, block.F)), lamTex(panel(tex, block.B)),
];
const torsoMats = (tex: THREE.Texture) => [
  lamTex(panel(tex, TORSO.left)), lamTex(panel(tex, TORSO.right)),
  lamTex(panel(tex, TORSO.up)), lamTex(panel(tex, TORSO.down)),
  lamTex(panel(tex, TORSO.front)), lamTex(panel(tex, TORSO.back)),
];
const solidMats = (c: string) => [lam(c), lam(c), lam(c), lam(c), lam(c), lam(c)];

export type R6Spec = {
  skin: string;        // head color (classic BrickColor hex)
  torsoColor: string;  // used when no shirt texture
  legColor: string;    // used when no pants texture
  shirt?: boolean;     // wear the fetched classic shirt texture
  pants?: boolean;     // wear the fetched classic pants texture
  hair?: R6Hair;
  hairRotY?: number; // tuning: rotation of the hair mesh around Y (rad)
  hairLift?: number; // tuning: extra Y offset for the hair mesh (studs)
  hairScale?: number; // tuning: uniform scale multiplier for the hair mesh
  face?: R6FaceName;
  scale?: number;
};

export type R6Avatar = {
  group: THREE.Group;
  rig: THREE.Group;
  head: THREE.Group;   // neck pivot (0, 4 studs)
  armL: THREE.Group;   // shoulder pivot (-1, 3.5) — character's right arm (Motor6D "Right Shoulder")
  armR: THREE.Group;   // shoulder pivot (+1, 3.5) — "Left Shoulder"
  legL: THREE.Group;   // hip pivot (-0.5, 2)
  legR: THREE.Group;   // hip pivot (+0.5, 2)
  setFace: (f: R6FaceName) => void;
};

const K = 0.66; // world units per stud → height 5.125 * 0.66 ≈ 3.38

export const createR6Avatar = (assets: R6Assets, spec: R6Spec): R6Avatar => {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  group.add(rig);
  const s = (v: number) => v * K;

  // Torso 2x2x1 studs, center y=3
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(s(2), s(2), s(1)),
    spec.shirt ? torsoMats(assets.shirt) : solidMats(spec.torsoColor),
  );
  torso.position.set(0, s(3), 0);
  rig.add(torso);

  // Head: neck pivot at y=4 studs; classic head ≈1.25 studs rounded block, center y=4.5
  const head = new THREE.Group();
  head.position.set(0, s(4), 0);
  const headMesh = new THREE.Mesh(
    new RoundedBoxGeometry(s(1.25), s(1.25), s(1.25), 4, s(0.3)),
    lam(spec.skin),
  );
  headMesh.position.set(0, s(0.5), 0);
  head.add(headMesh);
  // REAL face decal on the front (+z) face
  const faceMat = new THREE.MeshLambertMaterial({
    map: assets.faces[spec.face ?? 'smile'], transparent: true,
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(s(1.14), s(1.14)), faceMat);
  face.position.set(0, s(0.5), s(0.625) + 0.006);
  head.add(face);
  // Hair accessory (real glTF mesh, origin = head center, stud units)
  if (spec.hair) {
    const src = spec.hair === 'pal' ? assets.palHair : assets.auburnHair;
    const hairObj = src.clone(true);
    // rbxfetch glTF space has the character front at -Z; our rig faces +Z,
    // so accessories are rotated 180° by default. Lift/scale tuned per mesh
    // from proof renders (Pal Hair sits low, Auburn bob shell is tight).
    const dflt = spec.hair === 'pal' ? {lift: 0.18, scale: 1} : {lift: 0.35, scale: 1.1};
    hairObj.scale.setScalar(K * (spec.hairScale ?? dflt.scale));
    hairObj.position.set(0, s(0.5) + s(spec.hairLift ?? dflt.lift), 0);
    hairObj.rotation.y = spec.hairRotY ?? Math.PI;
    head.add(hairObj);
  }
  rig.add(head);

  // Arms 1x2x1 studs; shoulder pivot (±1, 3.5); mesh center offset (±0.5, -0.5)
  const mkArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(s(side * 1), s(3.5), 0);
    const block = side < 0 ? LIMB_R : LIMB_L; // -x arm = anatomical right
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(s(1), s(2), s(1)),
      spec.shirt ? limbMats(assets.shirt, block) : solidMats(spec.skin),
    );
    mesh.position.set(s(side * 0.5), s(-0.5), 0);
    pivot.add(mesh);
    rig.add(pivot);
    return pivot;
  };
  // Legs 1x2x1 studs; hip pivot (±0.5, 2); mesh center offset (0, -1)
  const mkLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(s(side * 0.5), s(2), 0);
    const block = side < 0 ? LIMB_R : LIMB_L;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(s(1), s(2), s(1)),
      spec.pants ? limbMats(assets.pants, block) : solidMats(spec.legColor),
    );
    mesh.position.set(0, s(-1), 0);
    pivot.add(mesh);
    rig.add(pivot);
    return pivot;
  };

  const armL = mkArm(-1);
  const armR = mkArm(1);
  const legL = mkLeg(-1);
  const legR = mkLeg(1);

  if (spec.scale) group.scale.setScalar(spec.scale);

  const av: R6Avatar = {
    group, rig, head, armL, armR, legL, legR,
    setFace: (f: R6FaceName) => {
      faceMat.map = assets.faces[f];
      faceMat.needsUpdate = true;
    },
  };
  return av;
};
