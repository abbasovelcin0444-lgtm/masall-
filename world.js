import * as THREE from '/vendor/three.module.js';
import {makeAvatar,animateAvatar} from './player.js';
import {makeCar} from './vehicles.js';
const standard=(color,roughness=.9,extra={})=>new THREE.MeshStandardMaterial({color,roughness,...extra});
const HEIGHT=(x,z)=>{
  const hills=[[-92,-74,17,34],[-95,55,12,38],[82,-95,16,42],[105,68,19,35],[-25,110,9,42],[60,118,11,35]];
  let h=.22*Math.sin(x*.035)*Math.cos(z*.028);
  for(const [cx,cz,peak,r] of hills){const d2=(x-cx)**2+(z-cz)**2;h+=peak*Math.exp(-d2/(r*r));}
  return h;
};
function meshBox(scene,geo,material,x,y,z,opts={}){const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);m.castShadow=opts.cast!==false;m.receiveShadow=true;if(opts.rotation)m.rotation.set(...opts.rotation);scene.add(m);return m;}
function roadSegment(scene,a,b,width=6){const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),ang=Math.atan2(dx,dz),midX=(a[0]+b[0])/2,midZ=(a[1]+b[1])/2;meshBox(scene,new THREE.BoxGeometry(width,.14,len),standard('#4e5551'),midX,.22+HEIGHT(midX,midZ),midZ,{cast:false,rotation:[0,ang,0]});return {dx,dz,len,ang};}
function stripe(scene,a,b,offset=0){const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),ang=Math.atan2(dx,dz);meshBox(scene,new THREE.BoxGeometry(.14,.025,len),standard('#e8d9a6'),a[0]+Math.sin(ang)*offset,.305+HEIGHT(a[0],a[1]),a[1]+Math.cos(ang)*offset,{cast:false,rotation:[0,ang,0]});}
function makeHouse(scene,x,z,{scale=1,paint='#d8c8a4',roof='#904c3c',name='House'}={}){
  const y=HEIGHT(x,z),w=7*scale,d=6*scale,h=5.1*scale;
  const wall=standard(paint),roofmat=standard(roof),dark=standard('#76523a'),windowmat=new THREE.MeshStandardMaterial({color:'#9fc9c1',roughness:.35,metalness:.1});
  meshBox(scene,new THREE.BoxGeometry(w,h,d),wall,x,y+h/2,z);
  // pitched roof: two overlapping sloped planes with traditional clay tones
  for(const side of [-1,1])meshBox(scene,new THREE.BoxGeometry(w+.6*scale,.28*scale,d*.62),roofmat,x,y+h+.42*scale,z+side*d*.24,{});
  // rotate roof sections along X so they meet at ridge
  const roofs=scene.children.slice(-2);roofs[roofs.length-2].rotation.x=-.50;roofs[roofs.length-1].rotation.x=.50;
  meshBox(scene,new THREE.BoxGeometry(1.35*scale,2.8*scale,.15),dark,x,y+1.4*scale,z+d/2+.08);
  for(const wx of [-1.9,1.9])meshBox(scene,new THREE.BoxGeometry(1.15*scale,1.15*scale,.16),windowmat,x+wx*scale,y+3.15*scale,z+d/2+.1,{cast:false});
  // chimney and stoop
  meshBox(scene,new THREE.BoxGeometry(.65*scale,1.8*scale,.65*scale),standard('#a86a4a'),x+w*.25,y+h+1.2*scale,z-d*.1);
  meshBox(scene,new THREE.BoxGeometry(2.3*scale,.2,.8*scale),standard('#a99372'),x,y+.1,z+d/2+.35,{cast:false});
  return {x,z,y,name};
}
function addBuildingLabel(scene,text,x,y,z,color='#fff8e9'){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96;const ctx=canvas.getContext('2d');
  ctx.fillStyle='rgba(38,53,43,.78)';ctx.beginPath();ctx.roundRect(8,8,496,80,22);ctx.fill();ctx.font='700 34px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(text,256,49);
  const tex=new THREE.CanvasTexture(canvas);const spr=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));spr.position.set(x,y,z);spr.scale.set(10,1.9,1);scene.add(spr);return spr;
}
function buildTerrain(scene){
  const n=100,size=260,positions=[],indices=[];
  for(let iz=0;iz<=n;iz++)for(let ix=0;ix<=n;ix++){const x=-size/2+size*ix/n,z=-size/2+size*iz/n;positions.push(x,HEIGHT(x,z),z);}
  for(let iz=0;iz<n;iz++)for(let ix=0;ix<n;ix++){const a=iz*(n+1)+ix,b=a+1,c=a+n+1,d=c+1;indices.push(a,c,b,b,c,d);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();
  const terrain=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:'#789769',roughness:1,vertexColors:false}));terrain.receiveShadow=true;scene.add(terrain);
}
function buildRoads(scene){
  const roads=[[[ -110,0],[110,0],8],[[0,-4],[0,-31],6],[[-1,-18],[-35,-18],5],[[0,-18],[36,-18],5],[[0,0],[0,45],6],[[-25,0],[-25,-19],5],[[-25,0],[-48,18],5],[[0,0],[49,20],5],[[49,20],[56,44],4]];
  roads.forEach(([a,b,w])=>{roadSegment(scene,a,b,w);if(w>=6)stripe(scene,a,b);});
  // roadside verge blocks and stone boundary markers
  for(let x=-94;x<100;x+=12){if(Math.abs(x)<40)continue;meshBox(scene,new THREE.BoxGeometry(.18,.22,.5),standard('#ded0a6'),x,.43,4.6,{cast:false});meshBox(scene,new THREE.BoxGeometry(.18,.22,.5),standard('#ded0a6'),x,.43,-4.6,{cast:false});}
}
function buildTrees(scene){
  const rng=()=>Math.random();const places=[];let tries=0;
  while(places.length<470&&tries++<6000){const x=(rng()-.5)*245,z=(rng()-.5)*245;if(Math.abs(x)>125||Math.abs(z)>125)continue;
    const nearRoad=Math.abs(z)<6|| (Math.abs(x)<4&&z>-35&&z<48)||(Math.abs(z+18)<5&&Math.abs(x)<40)||(Math.abs(x+25)<4&&z<0)||(Math.abs(x-z*1.2)<5&&z>0&&z<25);
    const nearSite=[[-28,-18],[3,-22],[27,-14],[-48,18],[49,20],[0,38]].some(([sx,sz])=>Math.hypot(x-sx,z-sz)<13);
    if(nearRoad||nearSite)continue;places.push({x,z,s:.72+rng()*.78});
  }
  const trunkGeo=new THREE.CylinderGeometry(.18,.27,2.3,6),crownGeo=new THREE.ConeGeometry(1.55,3.8,7);
  const trunks=new THREE.InstancedMesh(trunkGeo,standard('#685340'),places.length),crowns=new THREE.InstancedMesh(crownGeo,standard('#3e6844'),places.length);const dummy=new THREE.Object3D();
  places.forEach((p,i)=>{const y=HEIGHT(p.x,p.z);dummy.position.set(p.x,y+1*p.s,p.z);dummy.scale.setScalar(p.s);dummy.rotation.y=rng()*6;dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix);dummy.position.set(p.x,y+3.1*p.s,p.z);dummy.scale.set(p.s,p.s*(.82+rng()*.35),p.s);dummy.updateMatrix();crowns.setMatrixAt(i,dummy.matrix);});
  trunks.castShadow=false;trunks.receiveShadow=true;crowns.castShadow=false;crowns.receiveShadow=true;scene.add(trunks,crowns);
}
function buildMountains(scene){
  const positions=[[-125,-84,32,42],[-126,55,27,40],[125,-110,34,48],[124,70,37,44],[-40,130,25,38],[57,132,30,40]];
  positions.forEach(([x,z,r,h],i)=>{const m=new THREE.Mesh(new THREE.ConeGeometry(r,h,7),standard(i%2?'#547953':'#5d825b'));m.position.set(x,HEIGHT(x,z)+h/2-3,z);m.rotation.y=i*.45;m.receiveShadow=true;scene.add(m);});
}
function buildShop(scene){
  const x=-28,z=-18,y=HEIGHT(x,z);makeHouse(scene,x,z,{scale:1.25,paint:'#e2d8bd',roof:'#914b3e',name:'Village shop'});
  meshBox(scene,new THREE.BoxGeometry(4,.16,1.3),standard('#d9b67a'),x,y+2.4,z+4.2,{cast:false});
  addBuildingLabel(scene,'VILLAGE SHOP',x,y+9,z,'#fff4de');
}
function buildTeaHouse(scene){
  const x=3,z=-22,y=HEIGHT(x,z);makeHouse(scene,x,z,{scale:1.35,paint:'#d4c39d',roof:'#70453b',name:'Tea house'});
  // porch awning, glass, tables and stools
  meshBox(scene,new THREE.BoxGeometry(9,.25,3.2),standard('#9a5941'),x,y+4.8,z+4.5,{cast:false});
  for(const [tx,tz] of [[-1,-1],[6,-1],[2,3]]){
    meshBox(scene,new THREE.CylinderGeometry(.9,.9,.12,12),standard('#775942'),x+tx,y+.95,z+tz,{cast:false});
    for(let i=0;i<3;i++){const a=i*Math.PI*2/3;meshBox(scene,new THREE.BoxGeometry(.7,.8,.7),standard('#5c6e55'),x+tx+Math.cos(a)*1.5,y+.45,z+tz+Math.sin(a)*1.5,{cast:false});}
  }
  addBuildingLabel(scene,'ARMUDU TEA HOUSE',x,y+9.5,z,'#fff3dc');
}
function buildMosque(scene){
  const x=0,z=38,y=HEIGHT(x,z);meshBox(scene,new THREE.BoxGeometry(12,6,10),standard('#e5dfc9'),x,y+3,z);
  meshBox(scene,new THREE.CylinderGeometry(3.5,3.5,1.8,16),standard('#d3b87e'),x,y+6.4,z);
  const dome=new THREE.Mesh(new THREE.SphereGeometry(3.6,16,12,0,Math.PI*2,0,Math.PI/2),standard('#b9a36f'));dome.position.set(x,y+7.2,z);scene.add(dome);
  const min=new THREE.Mesh(new THREE.CylinderGeometry(.5,.8,12,8),standard('#e5dfc9'));min.position.set(x+8,y+6,z);scene.add(min);
  meshBox(scene,new THREE.BoxGeometry(2.4,3.4,.2),standard('#73563c'),x,y+1.7,z+5.1);
  addBuildingLabel(scene,'VILLAGE MOSQUE',x,y+13,z,'#fff4de');
}
function buildGardensAndCemetery(scene){
  const gardenMat=standard('#657b45'),cropMat=standard('#95a955');
  for(let g=0;g<3;g++){const gx=-58+g*11,gz=-12;meshBox(scene,new THREE.BoxGeometry(8,.08,10),gardenMat,gx,.23,gz,{cast:false});for(let r=0;r<4;r++)meshBox(scene,new THREE.BoxGeometry(7,.18,.15),cropMat,gx,.37,gz-3.5+r*2.1,{cast:false});}
  const cemetery=standard('#b9b19b');for(let i=0;i<18;i++){const x=48+(i%6)*2.4,z=46+Math.floor(i/6)*3.4;meshBox(scene,new THREE.BoxGeometry(.55,1.1,.25),cemetery,x,HEIGHT(x,z)+.6,z,{cast:false});meshBox(scene,new THREE.BoxGeometry(.85,.18,.27),cemetery,x,HEIGHT(x,z)+1.1,z,{cast:false});}
  addBuildingLabel(scene,'OLD CEMETERY',54,HEIGHT(54,51)+5,51,'#fff4de');
}
export class VillageWorld{
  constructor(canvas){
    this.canvas=canvas;this.renderer=new THREE.WebGLRenderer({canvas,antialias:!matchMedia('(max-width: 700px)').matches,alpha:false,powerPreference:'high-performance'});
    const mobile=matchMedia('(max-width: 700px)').matches;this.renderer.setPixelRatio(Math.min(devicePixelRatio,mobile?1.35:1.8));this.renderer.setSize(innerWidth,innerHeight,false);this.renderer.shadowMap.enabled=!mobile;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.08;
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#c5e1e7');this.scene.fog=new THREE.Fog('#c5e1e7',110,235);
    this.camera=new THREE.PerspectiveCamera(54,innerWidth/innerHeight,.1,380);this.camera.position.set(0,7,12);
    const hemi=new THREE.HemisphereLight('#edf4df','#687d58',2.05);this.scene.add(hemi);
    const sun=new THREE.DirectionalLight('#fff0d5',2.3);sun.position.set(-52,92,38);sun.castShadow=!mobile;sun.shadow.mapSize.set(mobile?512:1024,mobile?512:1024);sun.shadow.camera.left=-110;sun.shadow.camera.right=110;sun.shadow.camera.top=110;sun.shadow.camera.bottom=-110;sun.shadow.bias=-.0005;this.scene.add(sun);this.scene.add(sun.target);
    buildTerrain(this.scene);buildMountains(this.scene);buildRoads(this.scene);buildTrees(this.scene);buildShop(this.scene);buildTeaHouse(this.scene);buildMosque(this.scene);buildGardensAndCemetery(this.scene);
    this.playerObjects=new Map();this.cars=new Map();this.localId=null;this.clock=new THREE.Clock();this.time=0;this.targetCamera=new THREE.Vector3();this.cameraYaw=0;this.cameraPitch=.22;this.cameraDistance=9;this.weatherTime=0;this.freeCamera=false;this.freeCameraTarget=null;
    this.createSites();window.addEventListener('resize',()=>this.resize());
  }
  createSites(){this.sites=[
    {id:'work',x:-28,z:-18,label:'Village shop',detail:'The shopkeeper needs a hand today.'},
    {id:'food',x:-28,z:-18,label:'Village shop',detail:'Fresh qutab and village snacks.'},
    {id:'tea',x:3,z:-22,label:'Armudu tea house',detail:'Black tea, sweets, and a game of dominoes.'},
    {id:'grill',x:27,z:-14,label:'Garden barbecue',detail:'Gather around the charcoal grill.'},
    {id:'house-1',x:-48,z:18,label:'Garden home',detail:'A small home beside the orchards.'},
    {id:'house-2',x:49,z:20,label:'Hillside home',detail:'A sunlit house near the mountain road.'},
    {id:'mosque',x:0,z:38,label:'Village mosque',detail:'A quiet landmark at the edge of town.'},
    {id:'domino',x:3,z:-22,label:'Domino table',detail:'Sit down for a real multiplayer match.'}
  ];}
  resize(){this.renderer.setSize(innerWidth,innerHeight,false);this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();}
  setLocalId(id){this.localId=id;}
  ensurePlayer(p){let obj=this.playerObjects.get(p.id);if(!obj){obj=makeAvatar(p.name,p.id===this.localId);obj.position.y=0;this.scene.add(obj);this.playerObjects.set(p.id,obj);}obj.userData.name=p.name;obj.visible=!p.vehicleId;if(p.id!==this.localId){obj.position.x+=(p.x-obj.position.x)*.35;obj.position.z+=(p.z-obj.position.z)*.35;}obj.rotation.y=p.yaw||0;obj.userData.action=p.action||'idle';return obj;}
  syncPlayers(players){const ids=new Set();for(const p of players){ids.add(p.id);const obj=this.ensurePlayer(p);if(p.id===this.localId){obj.position.x=p.x;obj.position.z=p.z;obj.rotation.y=p.yaw||0;obj.visible=!p.vehicleId;}}
    for(const [id,obj] of this.playerObjects)if(!ids.has(id)){this.scene.remove(obj);this.playerObjects.delete(id);}
  }
  syncVehicles(vehicles){const ids=new Set();for(const car of vehicles){ids.add(car.id);let mesh=this.cars.get(car.id);if(!mesh){mesh=makeCar(car.id==='lada-2'?'#79906b':'#b55342');this.scene.add(mesh);this.cars.set(car.id,mesh);}mesh.position.set(car.x,HEIGHT(car.x,car.z),car.z);mesh.rotation.y=car.yaw||0;mesh.userData.driver=car.driver;}
    for(const [id,mesh] of this.cars)if(!ids.has(id)){this.scene.remove(mesh);this.cars.delete(id);}
  }
  getNearest(x,z,ignoreVehicles=false){let best=null,d=Infinity;for(const s of this.sites){const dd=Math.hypot(s.x-x,s.z-z);if(dd<d){d=dd;best={...s,d};}}if(!ignoreVehicles)for(const [id,car] of this.cars){const dd=Math.hypot(car.position.x-x,car.position.z-z);if(dd<d){d=dd;best={id:`vehicle:${id}`,x:car.position.x,z:car.position.z,label:'Village car',detail:'Take the wheel and follow the valley road.',d:dd};}}return best;}
  async initAudio(){if(this.audioCtx)return;const AC=window.AudioContext||window.webkitAudioContext;if(AC)this.audioCtx=new AC();}
  sound(freq=540,duration=.08){if(!this.audioCtx)return;const o=this.audioCtx.createOscillator(),g=this.audioCtx.createGain();o.frequency.value=freq;o.type='sine';g.gain.setValueAtTime(.045,this.audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.001,this.audioCtx.currentTime+duration);o.connect(g);g.connect(this.audioCtx.destination);o.start();o.stop(this.audioCtx.currentTime+duration);}
  render(local,controls){const dt=Math.min(.05,this.clock.getDelta());this.time+=dt;this.weatherTime+=dt;
    if(this.freeCamera){const cx=controls?.cameraX||0,cz=controls?.cameraZ||0,cy=controls?.cameraY||0,speed=14*dt;this.camera.position.x+=(cx*Math.cos(this.cameraYaw)+cz*Math.sin(this.cameraYaw))*speed;this.camera.position.z+=(cx*Math.sin(this.cameraYaw)-cz*Math.cos(this.cameraYaw))*speed;this.camera.position.y+=cy*speed;this.camera.rotation.order='YXZ';this.camera.rotation.y=Math.PI+this.cameraYaw;this.camera.rotation.x=-this.cameraPitch;}else if(local){const obj=this.playerObjects.get(local.id);if(obj){obj.position.x+=(local.x-obj.position.x)*.32;obj.position.z+=(local.z-obj.position.z)*.32;obj.rotation.y=local.yaw;obj.visible=!local.vehicleId;animateAvatar(obj,local.action,this.time);}
      if(local.vehicleId){const car=this.cars.get(local.vehicleId);if(car){this.targetCamera.set(car.position.x,car.position.y+3.2,car.position.z);}}
      else this.targetCamera.set(local.x,HEIGHT(local.x,local.z)+1.3,local.z);
      const dist=local.vehicleId?13:9;const cp=Math.max(-.05,Math.min(.8,this.cameraPitch));const offset=new THREE.Vector3(Math.sin(this.cameraYaw)*Math.cos(cp)*dist,Math.sin(cp)*dist+2.7,Math.cos(this.cameraYaw)*Math.cos(cp)*dist);
      const viewYaw=local.vehicleId?((this.cars.get(local.vehicleId)?.rotation.y||0)+Math.PI+this.cameraYaw):this.cameraYaw;offset.set(Math.sin(viewYaw)*Math.cos(cp)*dist,Math.sin(cp)*dist+2.7,Math.cos(viewYaw)*Math.cos(cp)*dist);const desired=this.targetCamera.clone().add(offset);this.camera.position.lerp(desired,1-Math.pow(.001,dt));this.camera.lookAt(this.targetCamera.x,this.targetCamera.y+1.1,this.targetCamera.z);
    }
    for(const [id,obj] of this.playerObjects)if(id!==this.localId)animateAvatar(obj,obj.userData.action||'idle',this.time);
    // slow daylight drift without sharp lighting jumps
    const phase=(Math.sin(this.time*.018)+1)/2;this.scene.background.setRGB(.72+phase*.05,.82+phase*.04,.83+phase*.04);
    this.renderer.render(this.scene,this.camera);return dt;
  }
}
