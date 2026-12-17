import * as THREE from 'three';
import { emblem } from './wardrobe.js?v=12-quality';
import { spellShapes } from './art.js?v=5-daxing';
export function makeBolts(glowTex) {
  const Rules = globalThis.MagicCombat;
  const boltShapes = new Map();
  function boltShape(key) {
    if (!key || key === 'card' || !Rules.effects[key]) return spellShapes.cards;
    if (boltShapes.has(key)) return boltShapes.get(key);
    const group = new THREE.Group(),
      color = Rules.effects[key].color;
    if (['white', 'blue', 'red'].includes(key)) {
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.285, 16, 12),
        new THREE.MeshBasicMaterial({ color })
      );
      const spark = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffffff,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
        })
      );
      spark.position.set(-0.04, 0.045, 0.285);
      spark.scale.setScalar(0.48);
      const aura = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color,
          transparent: true,
          opacity: 0.88,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      aura.scale.setScalar(1.65);
      aura.position.z = -0.1;
      group.add(ball, spark, aura);
      boltShapes.set(key, group);
      return group;
    }
    const shape = key === 'mind' ? new THREE.Shape() : emblem(key);
    if (key === 'mind') {
      shape.moveTo(-0.51, 0);
      shape.quadraticCurveTo(0, 0.56, 0.51, 0);
      shape.quadraticCurveTo(0, -0.56, -0.51, 0);
      shape.closePath();
    }
    const geo = new THREE.ShapeGeometry(shape, 16);
    const rim = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    group.add(rim);
    const core = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ color: 0xfff7dd, side: THREE.DoubleSide })
    );
    core.scale.setScalar(key === 'heart' ? 0.66 : 0.72);
    core.position.z = 0.01;
    group.add(core);
    if (key === 'mind') {
      const iris = new THREE.Mesh(
        new THREE.CircleGeometry(0.155, 24),
        new THREE.MeshBasicMaterial({ color: 0x7435cb })
      );
      iris.position.z = 0.02;
      group.add(iris);
    }
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    glow.scale.setScalar(1.7);
    glow.position.z = -0.03;
    group.add(glow);
    boltShapes.set(key, group);
    return group;
  }
  return boltShape;
}
