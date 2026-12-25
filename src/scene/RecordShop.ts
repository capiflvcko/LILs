import * as THREE from 'three';

type Collider = (x:number,y:number,z:number,w:number,h:number,d:number) => void;

function paint(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void) {
  const canvas = document.createElement('canvas');
  canvas.width=w;
  canvas.height=h;
  draw(canvas.getContext('2d')!);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.magFilter=THREE.NearestFilter;
  return texture;
}

export function addRecordShop(shop:THREE.Group, scene:THREE.Scene, collide:Collider) {
  const ink=0x292639, slate=0x504b65, brass=0xe4a061;
  const block=new THREE.BoxGeometry();
  const street=new THREE.Group();
  street.position.copy(shop.position);
  scene.add(street);
  const box=(parent:THREE.Group,x:number,y:number,z:number,w:number,h:number,d:number,color:number|THREE.Texture)=>{
    const material=new THREE.MeshBasicMaterial(typeof color==='number'?{color}:{map:color});
    const mesh=new THREE.Mesh(block,material);
    mesh.scale.set(w,h,d);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  };
  const brick=paint(176,96,c=>{
    c.fillStyle='#8c5458';
    c.fillRect(0,0,176,96);
    for(let j=0;j<12;j++) for(let i=-1;i<11;i++){
      const x=16*i+8*(j%2);
      c.fillStyle=['#c87b68','#d48770','#bd7265','#cf806c'][Math.abs(3*i+j*j)%4];
      c.fillRect(x,j*8,15,7);
      c.fillStyle='#e59c82';
      c.fillRect(x,j*8,15,1);
    }
  });
  const paving=paint(320,160,c=>{
    c.fillStyle='#a99aaa';
    c.fillRect(0,0,320,160);
    for(let j=0;j<8;j++) for(let i=0;i<16;i++){
      c.fillStyle='#e1d1d2';
      c.fillRect(i*20,j*20,19,19);
      c.fillStyle=['#d0bec6','#cbbac4','#cdbec9'][(i*i+7*j)%3];
      c.fillRect(i*20+1,j*20+1,18,18);
    }
    c.fillStyle='#f2dbcb';
    c.fillRect(0,154,320,6);
    c.fillStyle='#948496';
    c.fillRect(0,152,320,2);
  });
  box(street,0,0.015,7,20,0.04,10,paving);
  box(shop,0,3,0,11,6,8,brick);
  box(shop,0,0.38,0,11.15,0.76,8.12,0x847489);
  box(shop,0,6,0,11.4,0.4,8.45,ink);
  box(shop,0,6.3,0,11.25,0.32,8.3,slate);
  box(shop,0,6.52,0,11,0.16,8,0x77708b);
  const display=paint(90,65,c=>{
    const g=c.createLinearGradient(0,0,0,65);
    g.addColorStop(0,'#422e42');
    g.addColorStop(1,'#eaa55d');
    c.fillStyle=g;
    c.fillRect(0,0,90,65);
    for(const x of [18,66]){
      c.fillStyle='#32273a';c.fillRect(x,0,2,13);
      c.fillStyle='#ffdb86';c.fillRect(x-6,13,14,4);
      c.fillStyle='#fff2bc';c.fillRect(x-3,17,8,3);
      c.fillStyle='#272537';c.fillRect(x-12,32,23,29);
      for(const r of [8,4,2]){
        c.fillStyle=r===4?'#ffbc58':'#494052';
        c.beginPath();c.arc(x,49,r,0,7);c.fill();
      }
      c.fillStyle='#b29585';c.fillRect(x-3,35,6,3);
    }
    for(let i=0;i<8;i++){
      c.fillStyle=['#664962','#faab72','#da695d','#ffe0ae'][i%4];
      c.fillRect(32+i*3,42+i%3,2,20);
    }
    c.fillStyle='#573e44';c.fillRect(0,61,90,4);
  });
  for(const x of [-3.37,2.92]){
    box(shop,x,2.75,4.1,3.85,3.42,0.23,ink);
    box(shop,x,2.75,4.24,3.48,3.02,0.07,display);
    box(shop,x,1.02,4.24,4,0.18,0.54,0xffbea0);
    for(let i=-4;i<=4;i++){
      const color=i%2?0xc6b0b0:slate;
      box(shop,x+i*0.47,4.85,4.65,0.47,0.16,1.6,color).rotation.x=0.36;
      box(shop,x+i*0.47,4.42,5.38,0.47,0.34,0.12,color);
    }
  }
  box(shop,-0.26,2.16,4.1,2.12,4.32,0.26,ink);
  box(shop,-0.26,3.69,4.27,1.72,0.82,0.1,0xe8af71);
  box(shop,-0.26,1.58,4.27,1.72,3.05,0.1,slate);
  box(shop,-0.26,1.95,4.35,1.4,1.82,0.07,0xa66850);
  box(shop,0.31,1.2,4.44,0.1,0.7,0.12,brass);
  const logo=paint(128,18,c=>{
    c.fillStyle='#302b3d';c.fillRect(0,0,128,18);
    c.fillStyle='#ffd59a';c.font='bold 13px monospace';c.textAlign='center';
    c.fillText('LILs RECORDS',64,14);
  });
  box(shop,1.26,5.61,4.15,5.75,0.88,0.18,logo);
  // Street furniture stays visible when the camera fades the building.
  const solid=(x:number,z:number,w:number,d:number)=>collide(x-20,0.6,z+14,w/2,0.6,d/2);
  const sign=new THREE.Group();
  street.add(sign);
  sign.position.set(-1.7,0,6.1);
  sign.rotation.x=-0.18;
  box(sign,0,1.02,0,1.38,1.72,0.19,brass);
  box(sign,0,1.02,0.1,1.14,1.46,0.09,ink);
  for(const i of [-1,1])box(sign,i*0.61,0.28,0,0.14,0.52,0.17,brass);
  for(let i=-2;i<=2;i++)box(sign,i*0.18,1,0.16,0.08,0.81-Math.abs(i)*0.26,0.03,0xffeecc);
  solid(-1.7,6,1.35,0.42);
  for(const [x,z] of [[4.6,6],[-5,5.8],[-2,11.2],[5.4,11.2]]){
    box(street,x,0.45,z,2.28,0.9,1.44,0x887e95);
    box(street,x,0.91,z,2.4,0.16,1.52,0xe5ced0);
    box(street,x,1.2,z,2.12,0.64,1.31,0x345344);
    for(let i=0;i<7;i++)for(let j=0;j<4;j++){
      const y=1.46+0.19*Math.sin(i*17+j*31+x)-0.03*(i-3)**2;
      box(street,x+(i-3)*0.31,y,z+(j-1.5)*0.32,0.36,0.51,0.39,
        y>1.55?0xa9ba4d:y>1.28?0x799941:0x4e7641);
    }
    solid(x,z,2.3,1.5);
  }
  const lampX=3.7,lampZ=9;
  for(const [y,w,h,color] of [[0.51,0.45,1,ink],[2.36,0.23,3.1,slate],[3.89,0.72,0.21,ink],[4.43,0.63,0.94,0xffde87],[4.95,0.94,0.18,ink],[5.13,0.62,0.2,slate],[5.31,0.28,0.2,ink]]){
    box(street,lampX,y,lampZ,w,h,w,color);
  }
  for(const dx of [-0.32,0.32])for(const dz of [-0.32,0.32])
    box(street,lampX+dx,4.43,lampZ+dz,0.09,1,0.09,ink);
  solid(lampX,lampZ,0.48,0.48);
}
