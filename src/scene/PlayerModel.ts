import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Model space is 48 pixels tall. Bake a small palette of face shades into
// each joint so the details stay readable in the town's bright lighting.
const ink = 0x15131c, fleece = 0x302d39, silver = 0xbdb8c9, white = 0xfff9f3;
const surface = new THREE.MeshBasicMaterial({ vertexColors: true });
const edge = new THREE.MeshBasicMaterial({ color: 0x100e18, side: THREE.BackSide });

function joint() {
  const pieces: THREE.BufferGeometry[] = [];
  const borders: THREE.BufferGeometry[] = [];
  function box(color: number, x: number, y: number, z: number,
    w: number, h: number, d: number, radius = 0, angle = 0) {
    const shape = (pad: number) => {
      const geometry = radius
        ? new RoundedBoxGeometry(w+pad, h+pad, d+pad, 2, radius+pad/2)
        : new THREE.BoxGeometry(w,h,d).toNonIndexed();
      return geometry.rotateZ(angle).translate(x,y,z);
    };
    const g = shape(0);
    const normals = g.getAttribute('normal');
    const palette = new Float32Array(normals.count * 3);
    const base = new THREE.Color(color);
    for (let i=0; i<normals.count; i++) {
      const light = normals.getY(i)*0.52 - normals.getX(i)*0.24 + normals.getZ(i)*0.16;
      const shade = Math.round((0.73 + light)*5)/5;
      base.clone().multiplyScalar(shade).toArray(palette,i*3);
    }
    g.setAttribute('color',new THREE.BufferAttribute(palette,3));
    pieces.push(g);
    if (radius >= 1.5) borders.push(shape(0.85));
  }
  function finish() {
    const mesh = new THREE.Mesh(mergeGeometries(pieces),surface);
    if (borders.length) mesh.add(new THREE.Mesh(mergeGeometries(borders),edge));
    return mesh;
  }
  return {box,finish};
}

function mask() {
  const {box,finish} = joint();
  box(0x39363e,0,9,0,19,19,17,6.6);
  // Recessed, dark-edged eye opening with individual brows and pupils.
  box(ink,0,9,8.1,15,5.8,1.5,0.7);
  box(0x955639,0,9,8.6,14,4.5,1,0.45);
  for (const side of [-1,1]) {
    box(0x29191b,side*4,10.4,9.2,4.8,0.95,0.5,0,-side*0.1);
    box(white,side*4,8.8,9.2,4,1.5,0.48);
    box(ink,side*3.6,8.9,9.55,1.75,1.85,0.45);
  }
  box(0x302e36,0,5.4,8.1,7,4,2,1);
  return finish();
}

function hoodie() {
  const {box,finish} = joint();
  box(fleece,0,7,0,15,15,11,3);
  box(0x24222c,0,0.8,0,14,2,10,0.8);
  box(0x252330,0,12,-4.4,16,7,7,3);
  box(ink,0,14,-1,17,3,12,1.5);
  for (const side of [-1,1]) {
    box(silver,side*6.1,13.4,4.2,4.4,4.7,4,1.8);
    box(ink,side*6.1,13.4,5.5,4,4.4,3,1.7);
    box(0x676274,side*6.1,13.4,6.9,2.5,2.7,0.6,0.3);
    box(0x544c54,0,7.1,side*5.95,2.2,17,0.9,0, -0.62);
    box(silver,2.8,11,side*6.5,2.5,1.3,0.5,0,-0.62);
  }
  // Album graphic, audio pouch and orange zipper.
  [0xf2ad54,0xe57575,0x8e9dce,0xf6c094].forEach((color,i)=>{
    box(color,i*1.6-3.8,7.7,5.7,1.6,3+i%2,0.55);
    box(0xffcfad,i*1.6-3.8,9.7+i%2,5.7,1,1,0.55);
  });
  box(ink,-5,2.8,6.4,6.4,6.2,3,1.1);
  box(0x48424e,-5,2.8,7.9,5.4,4.6,0.8,0.4);
  box(0xff8926,-2.1,3,8,0.8,2,0.6);
  for (let i=-1;i<=1;i++) box(white,-5+i,3,8.4,0.5,3-Math.abs(i)*1.5,0.4);
  return finish();
}

function sleeve(side: number) {
  const {box,finish}=joint();
  box(fleece,0,-5,0,5.7,13.4,7.5,2.6);
  box(0x211f29,0,-10,1,5,3.8,6,1.6);
  box(0x935a40,0,-11,2,3.4,3.2,3.8,1.3);
  for (let i=-1;i<=1;i++) box(silver,side*2.85,-3,i,0.3,3-Math.abs(i)*1.6,0.5);
  return finish();
}

function leg(side: number) {
  const {box,finish}=joint();
  box(0x99bed9,0,-5,0,6.4,11.6,7,1.7);
  box(0x799bb9,0,-9.5,0,6.7,2.3,7.2,0.9);
  for (const y of [-2.7+side,-6.7]) {
    box(0xd8ecf7,0,y,3.5,3.6,1.5,0.4);
    box(0x916754,0,y,3.8,2,0.7,0.3);
  }
  box(white,0,-11.8,1.5,6.8,4,10.4,1.9);
  box(silver,0,-13.2,1.5,6.9,1.6,10.5,0.7);
  box(0xc4c0cf,0,-10,3,4.5,0.6,1.4);
  return finish();
}

export function createPlayerModel(height:number) {
  const root=new THREE.Group();
  root.scale.setScalar(height/48);
  const torso=hoodie();
  torso.position.y=14;
  const head=mask();
  head.position.y=15.5;
  torso.add(head);
  root.add(torso);
  const limbs=[-1,1].map(side=>{
    const arm=sleeve(side), foot=leg(side);
    arm.position.set(side*8.85,11.5,0);
    foot.position.set(side*3.95,14,0);
    torso.add(arm);
    root.add(foot);
    return {side,arm,foot};
  });
  function animate(yaw:number,phase:number,walking:boolean,riding:boolean) {
    root.rotation.y=yaw;
    const stride=walking ? Math.sin(phase) : 0;
    torso.rotation.y=stride*0.1;
    torso.position.y=14+(walking ? 0.7*stride*stride : Math.sin(phase)*0.12);
    head.rotation.x=-0.16;
    head.rotation.y=walking ? -stride*0.07 : 0.08*Math.sin(phase*0.35);
    for (const {side,arm,foot} of limbs) {
      arm.rotation.x=side*stride*0.42-0.32;
      arm.rotation.z=side*(riding ? 0.6 : 0.02);
      foot.rotation.y=side*0.12;
      foot.rotation.x=-side*stride*0.5;
      foot.position.y=14+Math.max(0,side*Math.cos(phase))*(walking?1.3:0);
    }
  }
  return {root,animate};
}
