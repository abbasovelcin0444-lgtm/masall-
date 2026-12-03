import {VillageWorld} from './js/world.js';
import {Networking} from './js/networking.js';
import {Controls} from './js/controls.js';
import {readSetting,saveSetting} from './js/storage.js';
const $=s=>document.querySelector(s);
const world=new VillageWorld($('#scene')),net=new Networking(),controls=new Controls($('#scene'),world);
const state={id:null,persistence:null,name:localStorage.getItem('village_name')||'Guest',token:localStorage.getItem('village_token')||'',room:null,owner:null,players:new Map(),vehicles:[],local:null,profile:{coins:120,food:2,tea:1},domino:null,selectedTile:null,near:null,lastSend:0,lastUi:0,started:false,roomCapacity:8};
const setVisible=(el,v)=>{el.hidden=!v;};let toastTimer;
function toast(text){const el=$('#toast');el.textContent=text;el.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),2600);}
function updateProfile(profile){state.profile={...state.profile,...profile};$('#coins').textContent=state.profile.coins;$('#food-count').textContent=state.profile.food;$('#tea-count').textContent=state.profile.tea;}
function updateConnection(connected){$('#connection-label').textContent=connected?'Online':'Reconnecting';$('#lobby-status').textContent=connected?'Server connected · ready to play':'Trying to reconnect to the village server…';$('#live-dot').classList.toggle('live',connected);$('#lobby-live-dot').classList.toggle('live',connected);}
function updatePlayerCard(){const n=state.players.size||1;$('#player-count').textContent=`${n}/${state.roomCapacity} residents`;
  const me=state.players.get(state.id);$('#player-name').textContent=me?.name||state.name;const list=$('#player-list');if(list){list.replaceChildren();for(const p of state.players.values()){const row=document.createElement('div');row.className='player-row';const name=document.createElement('span');name.textContent=`${p.name}${p.id===state.id?' · you':''}`;const status=document.createElement('small');status.className=p.connected===false?'offline':'';status.textContent=p.connected===false?'Away':'Here';row.append(name,status);list.append(row);}}}
function saveDomino(table){state.domino=table;state.selectedTile=null;renderDomino();$('#domino-panel').hidden=false;}
function renderDomino(){const t=state.domino;if(!t)return;$('#domino-message').textContent=t.message||'Waiting for another player';$('#domino-turn').textContent=t.status==='playing'?(t.turn===state.id?'Your turn':'Opponent’s turn'):`${Object.values(t.handCounts||{}).length}/2 seated`;
  const chain=$('#domino-chain');chain.replaceChildren();(t.chain||[]).forEach(tile=>chain.append(dominoTile(tile,false)));
  const hand=$('#domino-hand');hand.replaceChildren();(t.hand||[]).forEach((tile,i)=>{const el=dominoTile(tile,true);el.classList.toggle('selected',state.selectedTile===i);el.addEventListener('click',()=>{state.selectedTile=i;renderDomino();});hand.append(el);});
  $('#domino-join').hidden=t.players?.includes(state.id);const ends=$('#domino-ends'),endButtons=[...ends.querySelectorAll('[data-side]')];if(state.selectedTile!==null&&t.status==='playing'&&!t.chain.length){ends.hidden=false;endButtons[0].hidden=true;endButtons[1].textContent='Play opening double';}else{endButtons.forEach(b=>b.hidden=false);endButtons[1].textContent='Place right →';ends.hidden=state.selectedTile===null||!t.chain.length||t.status!=='playing';}const myTurn=t.turn===state.id&&t.status==='playing';$('#domino-tools').hidden=!myTurn||t.canPlay;$('#domino-draw').textContent=`Draw tile (${t.stockCount})`;$('#domino-draw').disabled=!t.stockCount;$('#domino-pass').hidden=t.stockCount>0;
}
function dominoTile(tile,selectable){const el=document.createElement('div');el.className='domino-tile';el.setAttribute('aria-label',`${tile.a} and ${tile.b}`);for(const value of [tile.a,tile.b]){const half=document.createElement('span');half.textContent=value;el.append(half);}if(!selectable)el.style.width='40px';return el;}
function joinDomino(){net.send({type:'dominoJoin',table:'tea-house-table'});}
function activate(){state.started=true;$('#lobby-backdrop').classList.add('closed');setVisible($('#player-card'),true);setVisible($('#wallet'),true);setVisible($('#quick-actions'),true);$('#room-label').textContent=`Room ${state.room||'—'}`;$('#room-label').title=state.room||'';$('#copy-code').textContent=state.room||'—';updatePlayerCard();}
function startRoom(kind){const name=$('#name-input').value.trim()||'Guest';if(name.length>20){toast('Village names are limited to 20 characters.');return;}state.name=name;localStorage.setItem('village_name',name);net.name=name;if(kind==='create')net.send({type:'createRoom',private:$('#private-room').checked});if(kind==='match')net.send({type:'matchmake'});if(kind==='join'){const code=$('#room-input').value.trim().toUpperCase();if(code.length<5){toast('Enter a valid 5–7 character room code.');return;}net.send({type:'joinRoom',code});}}
function doInteract(target){if(!target)return;if(target==='domino'){const closest=state.local?world.getNearest(state.local.x,state.local.z,true):null;if(!closest||closest.d>5){toast('Get closer to the tea house table first.');return;}joinDomino();$('#domino-panel').hidden=false;return;}net.send({type:'interact',target});world.initAudio();world.sound(540,.08);}
function actionFromControls(){const q=controls.read();return q;}
function updateNearby(){if(!state.local)return;const near=world.getNearest(state.local.x,state.local.z,!!state.local.vehicleId);state.near=near&&near.d<4.2?near:null;
  if(state.local.vehicleId){$('#prompt-text').textContent='Exit vehicle';$('#prompt-key').textContent='E';setVisible($('#prompt'),true);setVisible($('#drive-controls'),true);setVisible($('#quick-actions'),false);}
  else{setVisible($('#drive-controls'),false);setVisible($('#quick-actions'),state.started);if(state.near){$('#prompt-text').textContent=`${state.near.label} · ${state.near.id.startsWith('vehicle:')?'Drive':'Interact'}`;$('#prompt-key').textContent=controls.mobile?'TAP':'E';setVisible($('#prompt'),true);}
  else setVisible($('#prompt'),false);}
  if(near&&near.d<26){$('#location-name').textContent=near.label==='Village shop'?'Village square':near.label;$('#location-detail').textContent=near.detail;}else{$('#location-name').textContent='Village square';$('#location-detail').textContent='A quiet morning in the foothills';}
}
function handleSnapshot(m){if(!state.room)return;state.vehicles=m.vehicles||[];world.syncVehicles(state.vehicles);const seen=new Map();for(const p of m.players||[])seen.set(p.id,p);state.players=seen;
  let self=seen.get(state.id);if(self){if(!state.local)state.local={...self};else{state.local.x+=(self.x-state.local.x)*.38;state.local.z+=(self.z-state.local.z)*.38;state.local.yaw=self.yaw;state.local.action=self.action;state.local.vehicleId=self.vehicleId;state.local.connected=self.connected;}}
  world.syncPlayers([...seen.values()]);if(state.local){const localObj=world.playerObjects.get(state.id);if(localObj){localObj.position.x=state.local.x;localObj.position.z=state.local.z;}}
  updatePlayerCard();
}
net.onMessage(m=>{
  if(m.type==='connection'){updateConnection(m.connected);return;}
  if(m.type==='welcome'){state.id=m.id;state.token=m.token;state.persistence=!!m.persistence;state.roomCapacity=m.maxPlayers||8;world.setLocalId(m.id);updateProfile(m.profile||{});if(!m.persistence)$('#lobby-status').textContent='Connected · progress is session-only';return;}
  if(m.type==='profileState'){updateProfile(m.profile||{});if(!m.persistence)$('#lobby-status').textContent='Connected · progress is session-only';return;}
  if(m.type==='lobby'){const status=m.rooms?.length?`Connected · ${m.rooms.length} public ${m.rooms.length===1?'room':'rooms'} available`:'Server connected · ready to play';$('#lobby-status').textContent=status+(state.persistence===false?' · progress is session-only':'');return;}
  if(m.type==='roomJoined'){state.room=m.code;state.owner=m.owner;state.players=new Map((m.players||[]).map(p=>[p.id,p]));state.local=state.players.get(state.id)||null;world.syncPlayers([...state.players.values()]);activate();toast(`You’re in village ${m.code}. Share the code with friends!`);return;}
  if(m.type==='roomLeft'){state.room=null;state.local=null;state.players.clear();state.started=false;$('#lobby-backdrop').classList.remove('closed');setVisible($('#player-card'),false);$('#player-list').hidden=true;setVisible($('#wallet'),false);setVisible($('#quick-actions'),false);$('#room-label').textContent='Solo view';return;}
  if(m.type==='snapshot'){handleSnapshot(m);return;}
  if(m.type==='playerJoined'){state.players.set(m.player.id,m.player);updatePlayerCard();toast(`${m.player.name} arrived in the village.`);return;}
  if(m.type==='playerLeft'){state.players.delete(m.id);updatePlayerCard();toast('A resident left the village.');return;}
  if(m.type==='playerStatus'){const p=state.players.get(m.id);if(p)p.connected=m.connected;updatePlayerCard();return;}
  if(m.type==='interaction'){if(m.message)toast(m.message);world.sound(630,.1);if(m.profile?.coins!==undefined&&m.id===state.id)updateProfile({coins:m.profile.coins});return;}
  if(m.type==='vehicleEnter'){toast('You’re behind the wheel.');return;}
  if(m.type==='vehicleExit'){toast('You stepped out of the car.');return;}
  if(m.type==='dominoState'){saveDomino(m.table);return;}
  if(m.type==='toast'||m.type==='error'){toast(m.message);return;}
});
$('#create-button').addEventListener('click',()=>startRoom('create'));$('#match-button').addEventListener('click',()=>startRoom('match'));$('#join-button').addEventListener('click',()=>startRoom('join'));$('#room-input').addEventListener('input',e=>e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,7));$('#name-input').value=state.name;
$('#copy-code').addEventListener('click',async e=>{e.stopPropagation();try{await navigator.clipboard.writeText(state.room||'');toast(`Room code ${state.room} copied.`);}catch{toast(`Share room code: ${state.room}`);}});
$('#leave-button').addEventListener('click',e=>{e.stopPropagation();net.send({type:'leaveRoom'});});$('#player-list-toggle').addEventListener('click',()=>{const panel=$('#player-list');panel.hidden=!panel.hidden;$('#player-list-toggle').setAttribute('aria-expanded',String(!panel.hidden));});
for(const b of document.querySelectorAll('[data-target]'))b.addEventListener('click',()=>doInteract(b.dataset.target));document.querySelector('[data-action="domino"]').addEventListener('click',()=>doInteract('domino'));
$('#interact-button').addEventListener('click',()=>{if(state.local?.vehicleId)doInteract(`vehicle:${state.local.vehicleId}`);else if(state.near)doInteract(state.near.id);});
$('#domino-join').addEventListener('click',joinDomino);$('#domino-draw').addEventListener('click',()=>net.send({type:'dominoDraw',table:state.domino?.id}));$('#domino-pass').addEventListener('click',()=>net.send({type:'dominoPass',table:state.domino?.id}));$('#close-domino').addEventListener('click',()=>{$('#domino-panel').hidden=true;});$('#domino-ends').addEventListener('click',e=>{const side=e.target.dataset.side;if(side&&state.selectedTile!==null&&state.domino)net.send({type:'dominoMove',table:state.domino.id,tile:state.selectedTile,side});});
$('#help-button').addEventListener('click',()=>{$('#help-panel').hidden=!$('#help-panel').hidden;});$('#sound-button').addEventListener('click',()=>{world.initAudio();world.sound(750,.12);toast('Village sounds enabled');});
window.addEventListener('keydown',e=>{if(e.code==='KeyE'&&!e.repeat){if(state.local?.vehicleId)doInteract(`vehicle:${state.local.vehicleId}`);else if(state.near)doInteract(state.near.id);}if(e.code==='Escape')$('#domino-panel').hidden=true;if(e.code==='KeyV'&&!e.repeat){controls.toggleFreeMode();toast(controls.freeMode?'Free camera on · V to return':'Follow camera on');}});
$('#drive-controls').addEventListener('click',e=>{if(e.target.closest('[data-drive="exit"]')&&state.local?.vehicleId)doInteract(`vehicle:${state.local.vehicleId}`);});
const stored=await readSetting('profile',null);if(stored)updateProfile(stored);const cameraPrefs=await readSetting('camera',null);if(cameraPrefs){if(Number.isFinite(cameraPrefs.distance))world.cameraDistance=Math.max(5,Math.min(17,cameraPrefs.distance));if(Number.isFinite(cameraPrefs.yaw))world.cameraYaw=cameraPrefs.yaw;}
let last=performance.now();function loop(now){const dt=Math.min(.05,(now-last)/1000);last=now;const input=actionFromControls();
  if(state.local&&state.room){const moving=Math.hypot(input.x,input.z)>.04;if(moving){const speed=input.run?7:4.5;state.local.x=Math.max(-110,Math.min(110,state.local.x+input.x*speed*dt));state.local.z=Math.max(-110,Math.min(110,state.local.z+input.z*speed*dt));state.local.yaw=Math.atan2(input.x,input.z);state.local.action=state.local.vehicleId?'driving':input.run?'running':'walking';}else if(!state.local.vehicleId&&['walking','running'].includes(state.local.action))state.local.action='idle';
    if(now-state.lastSend>50){net.send({type:'input',x:input.x,z:input.z,yaw:state.local.yaw||input.yaw,run:input.run,jump:input.jump});state.lastSend=now;}
  }
  world.render(state.local,input);if(now-state.lastUi>160){updateNearby();state.lastUi=now;}requestAnimationFrame(loop);}
requestAnimationFrame(loop);net.connect();
window.addEventListener('beforeunload',()=>{saveSetting('profile',state.profile);saveSetting('camera',{distance:world.cameraDistance,yaw:world.cameraYaw});net.disconnect();});
