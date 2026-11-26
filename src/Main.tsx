import React from 'react';
import * as THREE from 'three';
import {
  AbsoluteFill, Audio, Easing, interpolate, spring, staticFile,
  useCurrentFrame, useVideoConfig, delayRender, continueRender,
} from 'remotion';
import cues from './cues.json';

export const FPS = 30;
const W = 1080, H = 1920;
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const lin = (f: number, a: number, b: number, x = 0, y = 1, e = Easing.inOut(Easing.cubic)) =>
  interpolate(f, [a, b], [x, y], {...clamp, easing: e});
const spr = (frame: number, delay = 0, damping = 11, stiffness = 170) =>
  spring({frame: Math.max(0, frame - delay), fps: FPS, config: {damping, stiffness, mass: 0.7}});

const matCache = new Map<string, THREE.MeshLambertMaterial>();
const lam = (c: string) => {
  let m = matCache.get(c);
  if (!m) { m = new THREE.MeshLambertMaterial({color: c}); matCache.set(c, m); }
  return m;
};
const box = (w: number, h: number, d: number, c: string, x = 0, y = 0, z = 0) => {
  const ms = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(c));
  ms.position.set(x, y, z); return ms;
};

// ---------- wajah Roblox klasik (canvas) ----------
type Expr = 'neutral' | 'worried' | 'smile' | 'sleep' | 'blank';
const faceTex = (skin: string, expr: Expr): THREE.CanvasTexture => {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
  const g = cv.getContext('2d')!;
  g.fillStyle = skin; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#14100c'; g.strokeStyle = '#14100c'; g.lineCap = 'round';
  if (expr === 'sleep') { // mata tertutup: garis lengkung
    g.lineWidth = 9;
    for (const cx of [84, 172]) { g.beginPath(); g.arc(cx, 108, 20, Math.PI * 0.15, Math.PI * 0.85); g.stroke(); }
    g.beginPath(); g.arc(128, 176, 12, 0, Math.PI); g.stroke();
    return new THREE.CanvasTexture(cv);
  }
  for (const cx of [84, 172]) { // mata oval klasik
    g.beginPath(); g.ellipse(cx, 106, 13, 24, 0, 0, Math.PI * 2); g.fill();
  }
  g.lineWidth = 8;
  if (expr === 'worried') {
    g.beginPath(); g.moveTo(62, 66); g.lineTo(106, 78); g.stroke();
    g.beginPath(); g.moveTo(194, 66); g.lineTo(150, 78); g.stroke();
    g.beginPath(); g.arc(128, 196, 16, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); // mulut cemas (∩ terbalik kecil)
  } else if (expr === 'smile') { // senyum lebar menyeramkan
    g.beginPath(); g.arc(128, 148, 52, Math.PI * 0.08, Math.PI * 0.92); g.stroke();
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(80, 168); g.lineTo(80, 182); g.stroke();
    g.beginPath(); g.moveTo(176, 168); g.lineTo(176, 182); g.stroke();
  } else if (expr === 'blank') {
    g.lineWidth = 7; g.beginPath(); g.moveTo(104, 178); g.lineTo(152, 178); g.stroke();
  } else {
    g.beginPath(); g.arc(128, 156, 26, Math.PI * 0.15, Math.PI * 0.85); g.stroke();
  }
  return new THREE.CanvasTexture(cv);
};

// ---------- avatar R6 klasik ----------
type Avatar = {
  group: THREE.Group; rig: THREE.Group; head: THREE.Mesh;
  armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group;
  skin: string; curExpr: string;
  setFace: (e: Expr) => void;
};
const makeAvatar = (skin: string, shirt: string, pants: string, hair: string, scale = 1): Avatar => {
  const group = new THREE.Group(); const rig = new THREE.Group(); group.add(rig);
  const mkLimb = (w: number, h: number, d: number, c: string, px: number, py: number) => {
    const pivot = new THREE.Group(); pivot.position.set(px, py, 0);
    const m = box(w, h, d, c, 0, -h / 2, 0); pivot.add(m); rig.add(pivot); return pivot;
  };
  const torso = box(1.24, 1.24, 0.62, shirt, 0, 1.86, 0); rig.add(torso);
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.92, 0.98),
    [lam(skin), lam(skin), lam(skin), lam(skin),
     new THREE.MeshLambertMaterial({map: faceTex(skin, 'neutral')}), lam(skin)]);
  head.position.set(0, 2.94, 0); rig.add(head);
  const hairM = box(1.2, 0.22, 1.04, hair, 0, 3.48, 0); rig.add(hairM);
  const armL = mkLimb(0.56, 1.24, 0.56, skin, -0.92, 2.44);
  const armR = mkLimb(0.56, 1.24, 0.56, skin, 0.92, 2.44);
  const legL = mkLimb(0.58, 1.24, 0.58, pants, -0.32, 1.24);
  const legR = mkLimb(0.58, 1.24, 0.58, pants, 0.32, 1.24);
  group.scale.setScalar(scale);
  const av: Avatar = {group, rig, head, armL, armR, legL, legR, skin, curExpr: 'neutral',
    setFace: (e: Expr) => {
      if (av.curExpr === e) return; av.curExpr = e;
      (head.material as THREE.Material[])[4] = new THREE.MeshLambertMaterial({map: faceTex(av.skin, e)});
    }};
  return av;
};

// ---------- telepon dinding ----------
const buildPhone = () => {
  const g = new THREE.Group();
  const body = box(0.92, 1.3, 0.34, '#8c2f26', 0, 0, 0); g.add(body);
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 24), lam('#e8dcc0'));
  dial.rotation.x = Math.PI / 2; dial.position.set(0, -0.08, 0.2); g.add(dial);
  const recv = new THREE.Group(); recv.position.set(-0.62, 0.1, 0.1);
  const bar = box(0.2, 0.95, 0.24, '#5a5a68'); recv.add(bar);
  recv.add(box(0.3, 0.22, 0.3, '#26262c', 0, 0.5, 0)); recv.add(box(0.3, 0.22, 0.3, '#26262c', 0, -0.5, 0));
  g.add(recv);
  const tape = box(1.0, 0.2, 0.42, '#cfd6da', 0, 0.52, 0.02); tape.visible = false; g.add(tape);
  // kabel utuh (diganti versi putus via visible)
  const cordFull = new THREE.Group();
  for (let i = 0; i <= 10; i++) {
    const yy = -0.65 - i * 0.16, xx = Math.sin(i * 0.9) * 0.09;
    cordFull.add(box(0.055, 0.18, 0.055, '#1c1c20', -0.5 + xx, yy, 0.1));
  }
  g.add(cordFull);
  const cordCut = new THREE.Group();
  for (let i = 0; i <= 3; i++) cordCut.add(box(0.055, 0.18, 0.055, '#1c1c20', -0.5 + Math.sin(i * 0.9) * 0.09, -0.65 - i * 0.16, 0.1));
  const floorPiece = box(0.9, 0.06, 0.08, '#1c1c20', -0.15, -2.28, 0.35); floorPiece.rotation.z = 0.2;
  cordCut.add(floorPiece); cordCut.visible = false; g.add(cordCut);
  return {g, recv, tape, cordFull, cordCut};
};

type Refs = {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera;
  phoneA: ReturnType<typeof buildPhone>; phoneB: ReturnType<typeof buildPhone>;
  narrator: Avatar; brother: Avatar; mom: Avatar; dad: Avatar;
  brotherBed: Avatar; brotherClose: Avatar; moon: THREE.Mesh;
};
const LX = 100, BX = 200; // living room x, bedroom x

const buildScene = (canvas: HTMLCanvasElement): Refs => {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true});
  renderer.setSize(W, H); renderer.setPixelRatio(1);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#05070f');
  scene.fog = new THREE.Fog('#05070f', 26, 60);
  const camera = new THREE.PerspectiveCamera(58, W / H, 0.1, 300);

  scene.add(new THREE.AmbientLight('#5a6c96', 2.1));
  const moonLight = new THREE.DirectionalLight('#aebfe8', 2.0);
  moonLight.position.set(-14, 22, -10); scene.add(moonLight);
  const lampA = new THREE.PointLight('#ffb45e', 120, 24, 1.6); lampA.position.set(LX - 3.4, 3.2, 2.5); scene.add(lampA);
  const lampB = new THREE.PointLight('#8fa5dd', 60, 18, 1.6); lampB.position.set(BX + 2.5, 3.0, 2.0); scene.add(lampB);

  // ===== KOTA (origin) =====
  const town = new THREE.Group(); scene.add(town);
  town.add(box(60, 0.1, 60, '#0d1120', 0, -0.05, 0));
  town.add(box(7, 0.14, 56, '#171c2e', 0, 0.02, 0)); // jalan
  const houseCols = ['#232c47', '#2c2440', '#1f3040', '#33272e', '#26343a'];
  for (let i = 0; i < 5; i++) {
    for (const side of [-1, 1]) {
      const hx = side * 8.2, hz = -16 + i * 8.5;
      const hcol = houseCols[(i + (side > 0 ? 2 : 0)) % houseCols.length];
      town.add(box(5.4, 4.6, 5.6, hcol, hx, 2.3, hz));
      town.add(box(6.0, 0.5, 6.2, '#0c0f1a', hx, 4.85, hz));
      const win = box(0.9, 1.1, 0.1, i % 2 ? '#ffd98a' : '#2a3242', hx - side * 2.72, 2.6, hz + 1.1);
      win.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; win.position.x = hx - side * 2.72;
      town.add(win);
    }
  }
  // papan kota
  const sign = new THREE.Group(); sign.position.set(0, 0, 6.5);
  sign.add(box(0.28, 4.4, 0.28, '#3a2c1c', -2.2, 2.2, 0)); sign.add(box(0.28, 4.4, 0.28, '#3a2c1c', 2.2, 2.2, 0));
  const scv = document.createElement('canvas'); scv.width = 1024; scv.height = 300;
  const sg = scv.getContext('2d')!;
  sg.fillStyle = '#33291d'; sg.fillRect(0, 0, 1024, 300);
  sg.strokeStyle = '#c9a227'; sg.lineWidth = 10; sg.strokeRect(14, 14, 996, 272);
  sg.fillStyle = '#e9c766'; sg.font = '900 104px Georgia, serif'; sg.textAlign = 'center';
  sg.fillText('ORDINANCE', 512, 128);
  sg.font = '900 118px Georgia, serif'; sg.fillText('No. 13', 512, 258);
  const signLight = new THREE.PointLight('#ffca7a', 55, 13, 1.7); signLight.position.set(0, 3.8, 3.2); sign.add(signLight);
  const board = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.65, 0.18),
    [lam('#151312'), lam('#151312'), lam('#151312'), lam('#151312'),
     new THREE.MeshLambertMaterial({map: new THREE.CanvasTexture(scv)}), lam('#151312')]);
  board.position.set(0, 3.6, 0); sign.add(board); town.add(sign);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(2.6, 24, 24),
    new THREE.MeshBasicMaterial({color: '#e8ecf5'}));
  moon.position.set(-9, 13.5, -24); town.add(moon);
  // bintang
  const starGeo = new THREE.BufferGeometry(); const sp: number[] = [];
  for (let i = 0; i < 260; i++) sp.push((Math.sin(i * 37.7) * 0.5) * 70, 9 + ((i * 53) % 20), -18 - ((i * 29) % 22));
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  town.add(new THREE.Points(starGeo, new THREE.PointsMaterial({color: '#cdd8ff', size: 0.14})));

  // ===== RUANG KELUARGA (LX) =====
  const liv = new THREE.Group(); liv.position.set(LX, 0, 0); scene.add(liv);
  liv.add(box(15, 0.12, 11, '#241a14', 0, -0.06, 1));
  liv.add(box(15, 7.5, 0.3, '#453a5c', 0, 3.75, -3.2));           // dinding belakang
  liv.add(box(0.3, 7.5, 11, '#241d30', -6.4, 3.75, 1));            // dinding kiri
  liv.add(box(4.6, 1.15, 1.5, '#4a2e22', -2.6, 0.58, 1.6));        // sofa
  liv.add(box(4.6, 1.5, 0.4, '#553627', -2.6, 1.5, 2.3));
  liv.add(box(0.16, 2.6, 0.16, '#191919', -4.6, 1.3, 2.4));        // lampu lantai
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 0.8, 12, 1, true), lam('#ffb45e'));
  shade.position.set(-4.6, 2.85, 2.4); liv.add(shade);
  liv.add(box(3.4, 2.2, 0.12, '#0e1420', 3.9, 4.4, -3.0));         // jendela gelap
  const phoneA = buildPhone(); phoneA.g.position.set(1.7, 3.1, -2.95); liv.add(phoneA.g);

  // ===== KAMAR TIDUR (BX) =====
  const bed = new THREE.Group(); bed.position.set(BX, 0, 0); scene.add(bed);
  bed.add(box(13, 0.12, 10, '#1a141f', 0, -0.06, 1));
  bed.add(box(13, 7, 0.3, '#3d3355', 0, 3.5, -3.0));
  bed.add(box(3.4, 0.7, 6.4, '#31283f', 0, 0.35, 0.4));            // ranjang
  bed.add(box(3.2, 0.45, 6.1, '#5a6b8c', 0, 0.9, 0.4));            // selimut
  bed.add(box(1.9, 0.3, 1.1, '#d8d4c8', 0, 1.05, -2.2));            // bantal
  bed.add(box(2.6, 1.7, 0.12, '#0d1220', 3.6, 4.2, -2.82));        // jendela

  const SKIN = '#f5cd30';
  const narrator = makeAvatar(SKIN, '#2e5fa3', '#3a3f4a', '#241a12');
  narrator.group.position.set(LX + 3.6, 0, 0.6); narrator.group.rotation.y = -0.5; scene.add(narrator.group);
  const brother = makeAvatar(SKIN, '#a33327', '#2c2c34', '#17110c', 0.8);
  brother.group.position.set(LX + 0.6, 0, -1.1); brother.group.rotation.y = 0.25; scene.add(brother.group);
  const mom = makeAvatar(SKIN, '#7a3d6e', '#33262e', '#0f0b09');
  mom.group.position.set(LX - 0.9, 0, -0.4); mom.group.rotation.y = 0.7; scene.add(mom.group);
  const dad = makeAvatar(SKIN, '#38663a', '#2e2a24', '#100d0a');
  dad.group.position.set(LX - 1.5, 0, -1.7); dad.group.rotation.y = 0.9; scene.add(dad.group);
  const brotherBed = makeAvatar(SKIN, '#a33327', '#2c2c34', '#17110c', 0.8);
  brotherBed.group.position.set(BX, 1.18, 0.4); brotherBed.group.rotation.x = -Math.PI / 2; scene.add(brotherBed.group);
  const phoneB = buildPhone(); phoneB.g.position.set(LX + 1.7, 3.1, -2.95); scene.add(phoneB.g);
  phoneB.g.visible = false; phoneA.g.visible = true;
  const brotherClose = brother; // shot akhir pakai brother yang sama (living room)

  return {renderer, scene, camera, phoneA, phoneB, narrator, brother, mom, dad, brotherBed, brotherClose, moon};
};

const S = (i: number) => cues.segs[i];
const EV = cues.ev;

const updateScene = (r: Refs, frame: number) => {
  const t = frame / FPS;
  const shot = (cues.shots.find((s) => t >= s.from && t < s.to) ?? cues.shots[cues.shots.length - 1]).shot;
  const seg = cues.shots.find((s) => t >= s.from && t < s.to) ?? cues.shots[cues.shots.length - 1];
  const p = Math.min(1, Math.max(0, (t - seg.from) / Math.max(0.01, seg.to - seg.from)));
  const e = Easing.inOut(Easing.cubic)(p);
  const L = (a: number[], b: number[], i: number) => a[i] + (b[i] - a[i]) * e;
  const cam = (pf: number[], pt: number[], lf: number[], lt: number[]) => {
    r.camera.position.set(L(pf, pt, 0), L(pf, pt, 1), L(pf, pt, 2));
    r.camera.lookAt(L(lf, lt, 0), L(lf, lt, 1), L(lf, lt, 2));
  };
  // visibilitas set per shot
  r.phoneA.g.visible = shot !== 5; r.phoneB.g.visible = shot === 5;
  const inLiving = shot === 1 || shot === 2 || shot === 4 || shot === 6;
  for (const av of [r.narrator, r.brother, r.mom, r.dad]) av.group.visible = inLiving;
  r.brotherBed.group.visible = shot === 3;
  if (shot === 4) { r.mom.group.visible = true; r.dad.group.visible = true; r.brother.group.visible = false; r.narrator.group.visible = true; }
  if (shot === 6) { r.brother.group.visible = true; r.narrator.group.visible = false; r.mom.group.visible = false; r.dad.group.visible = false; }

  const breathe = (av: Avatar, ph: number) => { av.rig.position.y = Math.sin(frame * 0.055 + ph) * 0.02; };

  if (shot === 0) {
    cam([0, 2.7, 15.2], [0, 2.6, 11.6], [0, 3.2, 6], [0, 3.1, 6]);
    r.moon.position.y = 13.5 + Math.sin(frame * 0.01) * 0.15;
  } else if (shot === 1) {
    cam([LX + 4.8, 3.4, 6.8], [LX + 3.6, 3.1, 5.2], [LX + 0.8, 2.6, -2.2], [LX + 1.1, 2.7, -2.4]);
    for (const [i, av] of [r.narrator, r.brother, r.mom, r.dad].entries()) breathe(av, i * 1.7);
    r.brother.setFace('neutral');
  } else if (shot === 2) {
    cam([LX + 3.4, 3.2, 3.4], [LX + 2.9, 3.0, 2.4], [LX + 1.2, 2.9, -2.6], [LX + 1.4, 2.95, -2.8]);
    // adik mengangkat gagang: anticipation mundur lalu overshoot ke telinga
    const liftAt = S(2).at + 0.9, liftF = Math.round(liftAt * FPS);
    const lp = spr(frame, liftF, 9, 150);
    r.brother.armR.rotation.x = -2.35 * lp; r.brother.armR.rotation.z = -0.25 * lp;
    r.brother.head.rotation.z = 0.13 * lp; r.brother.head.rotation.x = 0.05 * Math.sin(frame * 0.04);
    r.brother.setFace(t < S(3).at + 0.4 ? 'neutral' : 'worried');
    breathe(r.narrator, 0); breathe(r.mom, 2); breathe(r.dad, 3);
  } else if (shot === 3) {
    cam([BX - 2.9, 3.9, 3.6], [BX - 2.4, 3.6, 2.6], [BX, 1.5, -2.1], [BX + 0.1, 1.5, -2.3]);
    // kepala menoleh ke dinding makin sering (dengar dering mendekat)
    const turn = 0.24 + 0.2 * Math.sin(Math.min(1, p * 1.15) * Math.PI * 2.2);
    r.brotherBed.head.rotation.y = turn * Math.sin(frame * 0.012) > 0 ? turn : turn * 0.4;
    r.brotherBed.head.rotation.y = turn;
    r.brotherBed.setFace('worried');
    r.brotherBed.rig.position.y = Math.sin(frame * 0.07) * 0.008;
  } else if (shot === 4) {
    cam([LX + 3.6, 3.3, 5.4], [LX + 3.1, 3.15, 4.4], [LX + 0.1, 2.7, -2.6], [LX + 0.4, 2.75, -2.7]);
    // ibu menempel lakban (muncul dgn pop di tengah segmen), ayah jongkok gunting kabel
    const tapeAt = S(5).at + 2.2;
    r.phoneA.tape.visible = t >= tapeAt;
    if (t >= tapeAt) { const tp = spr(frame, Math.round(tapeAt * FPS), 10, 200); r.phoneA.tape.scale.setScalar(0.6 + 0.4 * tp); }
    r.mom.armR.rotation.x = t < tapeAt ? -1.9 + Math.sin(frame * 0.06) * 0.05 : -1.55;
    r.mom.group.position.x = LX - 0.9 + 0.55 * lin(frame, Math.round((S(5).at + 0.6) * FPS), Math.round(tapeAt * FPS));
    r.dad.group.position.y = -0.55; r.dad.rig.rotation.x = 0.5;
    r.dad.armR.rotation.x = -0.9 + Math.sin(frame * 0.35) * 0.16; // gerak gunting
    const cutAt = S(5).at + 4.6;
    r.phoneA.cordFull.visible = t < cutAt; r.phoneA.cordCut.visible = t >= cutAt;
    breathe(r.narrator, 1);
  } else if (shot === 5) {
    cam([LX + 2.75, 3.3, 1.5], [LX + 2.6, 3.22, 0.6], [LX + 1.62, 3.05, -2.95], [LX + 1.62, 3.05, -2.95]);
    r.phoneB.cordCut.visible = true; r.phoneB.cordFull.visible = false;
    const rt = t - EV.ring_main;
    if (rt >= 0 && rt <= 1.9) { // getar dering
      const decay = 1 - rt / 1.9;
      r.phoneB.g.position.x = LX + 1.7 + Math.sin(frame * 2.6) * 0.035 * decay;
      r.phoneB.recv.position.y = 0.1 + Math.abs(Math.sin(frame * 2.6)) * 0.05 * decay;
    } else { r.phoneB.g.position.x = LX + 1.7; r.phoneB.recv.position.y = 0.1; }
  } else if (shot === 6) {
    // close-up adik dari depan, push sangat pelan; senyum muncul di sting
    r.brother.group.position.set(LX + 1.55, 0, -1.15); r.brother.group.rotation.y = 0.02;
    cam([LX + 1.55, 2.9, 2.6], [LX + 1.55, 2.85, 1.7], [LX + 1.55, 2.75, -1.15], [LX + 1.55, 2.72, -1.15]);
    const stingF = Math.round(EV.sting * FPS);
    if (t >= EV.sting) {
      r.brother.setFace('smile');
      const pop = 1 + 0.09 * Math.sin(Math.min(1, (frame - stingF) / 12) * Math.PI);
      r.brother.head.scale.setScalar(pop);
    } else { r.brother.setFace('blank'); r.brother.head.scale.setScalar(1); }
    r.brother.head.rotation.y = Math.sin(frame * 0.03) * 0.03;
  }
  r.renderer.render(r.scene, r.camera);
};

const ThreeScene: React.FC = () => {
  const frame = useCurrentFrame();
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const refsRef = React.useRef<Refs | null>(null);
  const [handle] = React.useState(() => delayRender('three-ord-init'));
  React.useLayoutEffect(() => {
    if (!refsRef.current && canvasRef.current) {
      refsRef.current = buildScene(canvasRef.current);
      updateScene(refsRef.current, frame);
      continueRender(handle); return;
    }
    if (refsRef.current) updateScene(refsRef.current, frame);
  });
  return <canvas ref={canvasRef} width={W} height={H} style={{width: W, height: H, display: 'block'}} />;
};

const useFonts = () => {
  const [h] = React.useState(() => delayRender('fonts'));
  React.useEffect(() => {
    Promise.all([
      new FontFace('Pop', `url(${staticFile('pop-900.woff2')})`, {weight: '900'}).load(),
      new FontFace('Pop', `url(${staticFile('pop-600.woff2')})`, {weight: '600'}).load(),
    ]).then((fs) => { fs.forEach((x) => (document as never as {fonts: FontFaceSet}).fonts.add(x)); continueRender(h); })
      .catch(() => continueRender(h));
  }, [h]);
};

const capStyle: React.CSSProperties = {
  fontWeight: 900, fontSize: 57, lineHeight: 1.16, textAlign: 'center', color: '#fff',
  WebkitTextStroke: '2.5px #0a0a0f', paintOrder: 'stroke fill',
  textShadow: '0 4px 0 rgba(5,5,10,0.9), 0 8px 26px rgba(0,0,0,0.8)',
};

export const Main: React.FC = () => {
  useFonts();
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const sub = cues.subtitles.find((x) => t >= x.start && t < x.end);
  const subPop = sub ? spr(frame, Math.round(sub.start * fps), 12, 230) : 0;
  const inShot0 = t < cues.shots[0].to;
  const chip = t >= S(1).at && t < S(1).at + S(1).dur ? '12:01 AM'
    : t >= S(5).at && t < S(5).at + S(5).dur ? '11:59 PM' : null;
  const qAt = EV.question_at, qIn = spr(frame, Math.round(qAt * FPS), 12, 160);
  const fadeOut = lin(frame, cues.frames - 12, cues.frames);

  // kata-kata aturan (shot 0) — kinetic per kata
  const ruleWords = 'IN THIS TOWN, NOBODY ANSWERS THE PHONE AFTER MIDNIGHT'.split(' ');

  return (
    <AbsoluteFill style={{backgroundColor: '#05070f', fontFamily: 'Pop, sans-serif'}}>
      <ThreeScene />
      <Audio src={staticFile('mix.wav')} />

      {/* vignette flashback shot 2 */}
      {t >= cues.shots[2].from && t < cues.shots[2].to && (
        <AbsoluteFill style={{background: 'radial-gradient(ellipse at center, transparent 52%, rgba(46,26,4,0.5) 100%)'}} />
      )}
      {/* gelap umum bawah-atas tipis */}
      <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(3,4,10,0.35) 0%, transparent 22%, transparent 78%, rgba(3,4,10,0.45) 100%)'}} />

      {/* watermark channel */}
      {!inShot0 && (
        <div style={{position: 'absolute', top: 46, right: 44, fontWeight: 900, fontSize: 30, color: '#e9c766', opacity: 0.55, letterSpacing: 1}}>
          ORDINANCE No. 13
        </div>
      )}

      {/* ATURAN full-screen shot 0 */}
      {inShot0 && (
        <div style={{position: 'absolute', left: 56, right: 56, top: 300, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '10px 22px'}}>
          {ruleWords.map((w, i) => {
            const p = spr(frame, 2 + i * 3, 10, 200);
            const hot = ['NOBODY', 'MIDNIGHT'].includes(w.replace(',', ''));
            return (
              <span key={i} style={{overflow: 'hidden', paddingBottom: 10, display: 'inline-block'}}>
                <span style={{
                  display: 'inline-block', fontWeight: 900, fontSize: 84, lineHeight: 1.04,
                  color: hot ? '#e9c766' : '#fff', WebkitTextStroke: '3px #05060a', paintOrder: 'stroke fill',
                  textShadow: '0 5px 0 rgba(0,0,0,0.85), 0 10px 30px rgba(0,0,0,0.8)',
                  transform: `translateY(${(1 - p) * 112}%) rotate(${(1 - p) * 5}deg)`,
                }}>{w}</span>
              </span>
            );
          })}
        </div>
      )}

      {/* chip jam */}
      {chip && (
        <div style={{
          position: 'absolute', top: 150, left: 0, right: 0, display: 'flex', justifyContent: 'center',
          transform: `scale(${0.7 + 0.3 * spr(frame, Math.round((chip === '12:01 AM' ? S(1).at : S(5).at) * FPS), 10, 210)})`,
        }}>
          <div style={{backgroundColor: '#0b0e18', border: '3px solid #e9c766', color: '#ffd94d', fontWeight: 900, fontSize: 54, padding: '10px 30px', borderRadius: 14, letterSpacing: 2}}>
            🕛 {chip}
          </div>
        </div>
      )}

      {/* caption VO — 62-72% tinggi */}
      {sub && !inShot0 && t < qAt && (
        <div style={{
          position: 'absolute', left: 48, right: 48, top: 1210,
          display: 'flex', justifyContent: 'center',
          transform: `scale(${0.86 + 0.14 * subPop}) translateY(${(1 - subPop) * 26}px)`, opacity: subPop,
        }}>
          <div style={capStyle}>{sub.text}</div>
        </div>
      )}

      {/* kartu pertanyaan akhir */}
      {t >= qAt && (
        <>
          <AbsoluteFill style={{backgroundColor: 'rgba(2,3,8,0.55)', opacity: Math.min(1, qIn * 1.4)}} />
          <div style={{
            position: 'absolute', left: 60, right: 60, top: 540, textAlign: 'center',
            transform: `scale(${0.8 + 0.2 * qIn})`, opacity: qIn,
          }}>
            <div style={{fontWeight: 900, fontSize: 96, lineHeight: 1.1, color: '#fff', WebkitTextStroke: '3px #05060a', paintOrder: 'stroke fill', textShadow: '0 6px 0 rgba(0,0,0,0.9), 0 12px 34px rgba(0,0,0,0.85)'}}>
              Would <span style={{color: '#e9c766'}}>YOU</span> pick it up?
            </div>
            <div style={{marginTop: 34, fontWeight: 600, fontSize: 42, color: '#cfd8ff', textShadow: '0 3px 10px rgba(0,0,0,0.9)'}}>
              Tell me in the comments 👇
            </div>
            <div style={{marginTop: 90, fontWeight: 900, fontSize: 34, color: '#e9c766', letterSpacing: 3, opacity: 0.85}}>
              ORDINANCE No. 13
            </div>
          </div>
        </>
      )}

      <AbsoluteFill style={{backgroundColor: '#000', opacity: fadeOut, zIndex: 30}} />
    </AbsoluteFill>
  );
};
