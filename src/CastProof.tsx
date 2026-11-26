import React from 'react';
import * as THREE from 'three';
import {AbsoluteFill, delayRender, continueRender} from 'remotion';
import {createR6Avatar, loadR6Assets, R6Avatar} from './r6/R6Avatar';

const W = 1600, H = 1000;
const YELLOW = '#f5cd30';

const build = (canvas: HTMLCanvasElement) => {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true});
  renderer.setSize(W, H); renderer.setPixelRatio(1);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#232a3d');
  const camera = new THREE.PerspectiveCamera(36, W / H, 0.1, 100);
  camera.position.set(0, 1.9, 14.6); camera.lookAt(0, 1.6, 0);
  scene.add(new THREE.HemisphereLight('#ffffff', '#3a4a6b', 2.2));
  const key = new THREE.DirectionalLight('#ffffff', 2.4); key.position.set(3, 6, 5); scene.add(key);
  const ground = new THREE.Mesh(new THREE.BoxGeometry(30, 0.1, 12),
    new THREE.MeshLambertMaterial({color: '#39415c'}));
  ground.position.y = -0.05; scene.add(ground);

  loadR6Assets().then((assets) => {
    const cast: [R6Avatar, number][] = [
      [createR6Avatar(assets, {skin: YELLOW, torsoColor: YELLOW, legColor: YELLOW, shirt: true, pants: true, face: 'smile'}), -6.0],
      [createR6Avatar(assets, {skin: YELLOW, torsoColor: '#0d69ac', legColor: YELLOW, pants: true, hair: 'pal', face: 'smile'}), -3.0],
      [createR6Avatar(assets, {skin: YELLOW, torsoColor: '#0d69ac', legColor: YELLOW, pants: true, hair: 'pal', face: 'creepy'}), 0],
      [createR6Avatar(assets, {skin: YELLOW, torsoColor: YELLOW, legColor: YELLOW, shirt: true, pants: true, hair: 'auburn', face: 'smile'}), 3.0],
      [createR6Avatar(assets, {skin: YELLOW, torsoColor: '#4b974b', legColor: YELLOW, pants: true, face: 'smile'}), 6.0],
    ];
    for (const [av, x] of cast) { av.group.position.set(x, 0, 0); scene.add(av.group); }
    renderer.render(scene, camera);
  });
};

export const CastProof: React.FC = () => {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [handle] = React.useState(() => delayRender('cast-proof'));
  React.useLayoutEffect(() => {
    if (canvasRef.current) {
      build(canvasRef.current);
      // beri waktu load aset async sebelum frame diambil
      const iv = setInterval(() => {}, 50);
      setTimeout(() => { clearInterval(iv); continueRender(handle); }, 3500);
    }
  }, [handle]);
  return (
    <AbsoluteFill style={{backgroundColor: '#232a3d'}}>
      <canvas ref={canvasRef} width={W} height={H} style={{width: W, height: H, display: 'block'}} />
    </AbsoluteFill>
  );
};
