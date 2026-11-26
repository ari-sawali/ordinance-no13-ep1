import React from 'react';
import * as THREE from 'three';
import {AbsoluteFill, delayRender, continueRender} from 'remotion';
import {createR6Avatar, loadR6Assets, R6Avatar} from './r6/R6Avatar';

const W = 1600, H = 900;
const YELLOW = '#f5cd30';

const build = (canvas: HTMLCanvasElement) => {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true});
  renderer.setSize(W, H); renderer.setPixelRatio(1);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2a3350');
  const camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 100);
  camera.position.set(0, 3.1, 5.6); camera.lookAt(0, 2.85, 0);
  scene.add(new THREE.HemisphereLight('#ffffff', '#3a4a6b', 2.4));
  const key = new THREE.DirectionalLight('#ffffff', 2.4); key.position.set(3, 6, 5); scene.add(key);

  loadR6Assets().then((assets) => {
    const base = {skin: YELLOW, torsoColor: '#0d69ac', legColor: YELLOW, pants: true, face: 'smile' as const};
    const momBase = {skin: YELLOW, torsoColor: YELLOW, legColor: YELLOW, shirt: true, pants: true, face: 'smile' as const};
    const variants: [R6Avatar, number][] = [
      [createR6Avatar(assets, {...base, hair: 'pal', hairRotY: Math.PI, hairLift: 0.18}), -2.7],
      [createR6Avatar(assets, {...momBase, hair: 'auburn', hairRotY: Math.PI, hairLift: 0.3, hairScale: 1.08}), -0.9],
      [createR6Avatar(assets, {...momBase, hair: 'auburn', hairRotY: Math.PI, hairLift: 0.42, hairScale: 1.08}), 0.9],
      [createR6Avatar(assets, {...momBase, hair: 'auburn', hairRotY: Math.PI, hairLift: 0.3, hairScale: 1.18}), 2.7],
    ];
    for (const [av, x] of variants) { av.group.position.set(x, 0, 0); scene.add(av.group); }
    renderer.render(scene, camera);
  });
};

export const HairProof: React.FC = () => {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [handle] = React.useState(() => delayRender('hair-proof'));
  React.useLayoutEffect(() => {
    if (canvasRef.current) {
      build(canvasRef.current);
      setTimeout(() => continueRender(handle), 3500);
    }
  }, [handle]);
  return (
    <AbsoluteFill style={{backgroundColor: '#2a3350'}}>
      <canvas ref={canvasRef} width={W} height={H} style={{width: W, height: H, display: 'block'}} />
    </AbsoluteFill>
  );
};
