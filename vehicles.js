import * as THREE from '/vendor/three.module.js';
const mat=(color,roughness=.8)=>new THREE.MeshStandardMaterial({color,roughness});
export function makeCar(color='#b55342'){
  const g=new THREE.Group();const body=new THREE.Mesh(new THREE.BoxGeometry(2.2,.72,4.3),mat(color));body.position.y=.75;body.castShadow=true;g.add(body);
  const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.75,.85,2.1),mat('#d7d5bd'));cabin.position.set(0,1.48,-.25);cabin.castShadow=true;g.add(cabin);
  const glass=new THREE.Mesh(new THREE.BoxGeometry(1.55,.58,.08),new THREE.MeshStandardMaterial({color:'#8db8b5',metalness:.1,roughness:.25}));glass.position.set(0,1.51,.82);g.add(glass);
  for(const x of [-1,1])for(const z of [-1.35,1.35]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.22,12),mat('#252a27'));wheel.rotation.z=Math.PI/2;wheel.position.set(x*1.1,.43,z);wheel.castShadow=true;g.add(wheel);}
  const lightmat=new THREE.MeshStandardMaterial({color:'#fff0c0',emissive:'#8b6729'});for(const x of [-.72,.72]){const light=new THREE.Mesh(new THREE.BoxGeometry(.35,.23,.12),lightmat);light.position.set(x,.88,2.17);g.add(light);}
  return g;
}
