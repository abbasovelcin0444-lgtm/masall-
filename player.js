import * as THREE from '/vendor/three.module.js';
const mat=(color,roughness=.9)=>new THREE.MeshStandardMaterial({color,roughness});
export function makeAvatar(name, local=false) {
  const group=new THREE.Group();group.userData.name=name;
  const shirt=mat(local?'#d69a5b':'#567f6b'), trousers=mat('#37493d'), skin=mat('#d4a27e'), hair=mat('#453a31');
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(.36,.65,4,8),shirt);body.position.y=1.02;body.castShadow=true;group.add(body);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.25,12,10),skin);head.position.y=1.75;head.castShadow=true;group.add(head);
  const cap=new THREE.Mesh(new THREE.SphereGeometry(.25,12,6,0,Math.PI*2,0,Math.PI/2),hair);cap.position.y=1.9;group.add(cap);
  const legs=[];for(const x of [-.14,.14]){const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.115,.48,3,6),trousers);leg.position.set(x,.43,0);leg.castShadow=true;group.add(leg);legs.push(leg);}
  const arms=[];for(const x of [-.43,.43]){const arm=new THREE.Mesh(new THREE.CapsuleGeometry(.09,.43,3,6),shirt);arm.position.set(x,1.12,0);arm.rotation.z=x<0?-.15:.15;group.add(arm);arms.push(arm);}
  group.userData.animationParts={legs,arms};group.userData.label=name;return group;
}
export function animateAvatar(group,action,t){
  const moving=action==='walking'||action==='running'||action==='driving';const speed=action==='running'?11:action==='walking'?7:action==='driving'?2:0;
  const {legs,arms}=group.userData.animationParts||{legs:[],arms:[]};
  legs.forEach((l,i)=>l.rotation.x=moving?Math.sin(t*speed+i*Math.PI)*.48:0);
  arms.forEach((a,i)=>a.rotation.x=moving?Math.sin(t*speed+i*Math.PI+Math.PI)*.38:0);
  group.position.y=action==='jump'?Math.max(0,Math.sin(t*5))*.55:0;
}
