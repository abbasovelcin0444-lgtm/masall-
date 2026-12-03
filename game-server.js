'use strict';
const crypto = require('node:crypto');
const { RoomManager } = require('./room-manager');
const { validateMessage, cleanName, clamp } = require('./validation');
const domino = require('./domino');
const SITES = {
  work: {x:-28,z:-18}, food: {x:-28,z:-18}, tea: {x:3,z:-22}, domino: {x:3,z:-22}, grill: {x:27,z:-14}, eat: {x:27,z:-14}, drink: {x:3,z:-22},
  'house-1': {x:-48,z:18}, 'house-2': {x:49,z:20}, mosque: {x:0,z:38}
};
const dist2 = (a,b) => (a.x-b.x)**2 + (a.z-b.z)**2;
const safeSend = (ws, data) => { if (ws?.readyState === 1) ws.send(JSON.stringify(data)); };
class GameServer {
  constructor({ maxSize=8, database, logger=console }={}) {
    this.rooms = new RoomManager({maxSize}); this.database=database; this.logger=logger;
    this.sessions=new Map(); this.wsSessions=new Map(); this.lastSnapshot=0;
    this.pruneTimer=setInterval(()=>this.pruneDisconnected(),5000); this.pruneTimer.unref?.();
    this.tickTimer=setInterval(()=>this.tick(),50); this.tickTimer.unref?.();
  }
  attach(ws) {
    ws.isAlive=true; ws.on('pong',()=>{ws.isAlive=true;});
    ws.on('message',(buf)=>this.onMessage(ws,buf));
    ws.on('close',()=>this.onClose(ws)); ws.on('error',e=>this.logger.warn('WebSocket client error:',e.message));
  }
  onMessage(ws, buf) {
    if (!ws.rate) ws.rate={start:Date.now(),count:0};
    const now=Date.now(); if(now-ws.rate.start>1000) ws.rate={start:now,count:0};
    if(++ws.rate.count>50 || buf.length>16000){ ws.close(1008,'Rate or payload limit'); return; }
    let m; try { m=JSON.parse(buf.toString()); } catch { safeSend(ws,{type:'error',message:'Invalid JSON.'}); return; }
    if (!validateMessage(m)) { safeSend(ws,{type:'error',message:'Invalid message.'}); return; }
    if(m.type==='hello') return this.hello(ws,m);
    const p=this.wsSessions.get(ws); if(!p){ safeSend(ws,{type:'error',message:'Send hello first.'}); return; }
    switch(m.type) {
      case 'createRoom': this.createRoom(p,m.private); break;
      case 'joinRoom': this.joinRoom(p,m.code.toUpperCase()); break;
      case 'matchmake': this.matchmake(p); break;
      case 'leaveRoom': this.leaveRoom(p); break;
      case 'input': this.input(p,m); break;
      case 'interact': this.interact(p,m.target).catch(e=>{this.logger.error('Interaction failed:',e.message);this.send(p.ws,{type:'error',message:'Could not complete that interaction.'});}); break;
      case 'dominoJoin': this.dominoJoin(p,m.table); break;
      case 'dominoMove': this.dominoMove(p,m); break;
      case 'dominoDraw': this.dominoAction(p,m,'draw'); break;
      case 'dominoPass': this.dominoAction(p,m,'pass'); break;
      case 'profile': p.name=cleanName(m.name)||p.name; this.broadcastRoom(p,'profile',{id:p.id,name:p.name}); this.send(p.ws,{type:'profile',name:p.name}); break;
      default: break;
    }
  }
  hello(ws,m) {
    if(this.wsSessions.has(ws)) return;
    let p=null,wasDisconnected=false;
    if(m.token) for(const session of this.sessions.values()) if(session.token===m.token){ p=session; break; }
    if(p){
      if(p.ws && p.ws!==ws && p.ws.readyState===1) { this.send(ws,{type:'error',message:'This player is already connected.'});ws.close(4001,'Player already connected');return; }
      wasDisconnected=!!p.disconnectedAt;p.ws=ws; p.name=cleanName(m.name)||p.name; p.disconnectedAt=null;
      if(p.room) { const old=p.room.players.get(p.id); if(old) old.ws=ws; }
    } else {
      p={id:crypto.randomUUID(),token:crypto.randomBytes(24).toString('hex'),name:cleanName(m.name),ws,room:null,x:0,z:0,yaw:0,action:'idle',vehicleId:null,coins:120,food:2,tea:1,ownedHouses:[],lastInput:Date.now(),lastWork:0,lastInteract:0,disconnectedAt:null,seq:0};
      this.sessions.set(p.id,p);
    }
    this.wsSessions.set(ws,p); p.ws=ws;
    this.send(ws,{type:'welcome',id:p.id,token:p.token,name:p.name,maxPlayers:this.rooms.maxSize,persistence:!!this.database?.ready,profile:{coins:p.coins,food:p.food,tea:p.tea}});
    if(p.room&&wasDisconnected)this.broadcastRoom(p.room,'playerStatus',{id:p.id,connected:true});
    if(p.room) { this.sendSnapshot(p.room,p); for(const table of p.room.tables.values())if(table.players.includes(p.id))this.send(p.ws,{type:'dominoState',table:domino.publicState(table,p.id)}); }
    this.sendLobby(p);
    if(this.database?.ready) this.database.load(p.id,p.name).then(profile=>{if(profile&&p.ws===ws){p.coins=Number(profile.coins);p.food=Number(profile.food);p.tea=Number(profile.tea);p.ownedHouses=profile.owned_houses||[];this.send(ws,{type:'profileState',profile:{coins:p.coins,food:p.food,tea:p.tea},persistence:true});}}).catch(e=>this.logger.error('Profile load failed:',e.message));
  }
  createRoom(p,isPrivate) {
    if(p.room) this.leaveRoom(p);
    if(Date.now()-(p.lastRoomAction||0)<700)return this.send(p.ws,{type:'toast',message:'Please wait a moment before changing rooms.'});p.lastRoomAction=Date.now();
    const room=this.rooms.create(p.id,isPrivate); this.addToRoom(room,p);
  }
  joinRoom(p,code) {
    if(p.room) this.leaveRoom(p);
    if(Date.now()-(p.lastRoomAction||0)<700)return this.send(p.ws,{type:'toast',message:'Please wait a moment before changing rooms.'});p.lastRoomAction=Date.now();
    const room=this.rooms.rooms.get(code);
    if(!room) return this.send(p.ws,{type:'error',message:'Room not found.'});
    if(room.players.size>=this.rooms.maxSize) return this.send(p.ws,{type:'error',message:'Room is full.'});
    this.addToRoom(room,p);
  }
  matchmake(p) {
    if(Date.now()-(p.lastRoomAction||0)<700)return this.send(p.ws,{type:'toast',message:'Please wait a moment before changing rooms.'});p.lastRoomAction=Date.now();
    if(p.room)this.leaveRoom(p);
    const room=this.rooms.publicRooms().map(r=>this.rooms.rooms.get(r.code)).find(Boolean);
    if(room)this.addToRoom(room,p);else this.addToRoom(this.rooms.create(p.id,false),p);
  }
  addToRoom(room,p) {
    if(room.players.size>=this.rooms.maxSize) return this.send(p.ws,{type:'error',message:'Room is full.'});
    if(room.players.has(p.id)){ room.players.get(p.id).ws=p.ws; p.room=room; }
    else { p.room=room; room.players.set(p.id,p); }
    p.disconnectedAt=null; p.x=0; p.z=0; p.yaw=0; p.action='idle'; p.vehicleId=null;
    this.send(p.ws,{type:'roomJoined',code:room.code,owner:room.owner,private:room.private,capacity:this.rooms.maxSize,players:[...room.players.values()].map(x=>this.playerPublic(x))});
    this.broadcastRoom(room,'playerJoined',{player:this.playerPublic(p)},p.id);
    this.sendLobby(p); this.broadcastSnapshot(room);
  }
  detachDomino(room,p) { for(const [id,table] of room.tables) if(table.players.includes(p.id)){table.players=table.players.filter(x=>x!==p.id);table.hands.delete(p.id);table.status='waiting';table.turn=table.players[0]||null;table.message='Player left; waiting for another player';if(!table.players.length)room.tables.delete(id);else this.broadcastDomino(room,table);} }
  leaveRoom(p) {
    const room=p.room; if(!room) return;
    this.detachDomino(room,p)
    this.rooms.removePlayer(room,p.id); p.room=null;
    this.send(p.ws,{type:'roomLeft'});
    if(this.rooms.rooms.has(room.code)) { this.broadcastRoom(room,'playerLeft',{id:p.id}); this.broadcastSnapshot(room); }
    this.sendLobby(p);
  }
  input(p,m) {
    const now=Date.now(); if(now-p.lastInput<18) return;
    p.lastInput=now; p.seq++;
    let x=clamp(m.x,-1,1), z=clamp(m.z,-1,1); const mag=Math.hypot(x,z); if(mag>1){x/=mag;z/=mag;}
    p.inputX=x; p.inputZ=z; p.inputRun=m.run; p.inputJump=m.jump; p.inputYaw=clamp(m.yaw,-Math.PI*8,Math.PI*8);
  }
  tick() {
    const now=Date.now(), dt=Math.min(.1,(now-(this.lastTick||now))/1000); this.lastTick=now;
    for(const room of this.rooms.rooms.values()) {
      for(const p of room.players.values()) {
        if(!p.ws || p.disconnectedAt) continue;
        if(now-p.lastInput>300){p.inputX=0;p.inputZ=0;p.inputRun=false;p.inputJump=false;}
        const x=p.inputX||0,z=p.inputZ||0, moving=Math.hypot(x,z)>.05;
        if(p.vehicleId){
          const car=room.vehicles.get(p.vehicleId); if(!car||car.driver!==p.id) {p.vehicleId=null;p.action='idle';continue;}
          if(moving){ const speed=13; car.x=clamp(car.x+x*speed*dt,-110,110); car.z=clamp(car.z+z*speed*dt,-110,110); car.yaw=Math.atan2(x,z); p.x=car.x;p.z=car.z;p.yaw=car.yaw;p.action='driving'; }
          else p.action='driving';
        } else if(moving) {
          const speed=p.inputRun?7:4.5; p.x=clamp(p.x+x*speed*dt,-110,110); p.z=clamp(p.z+z*speed*dt,-110,110); p.yaw=Math.atan2(x,z); p.action=p.inputRun?'running':'walking';
        } else if(p.action==='walking'||p.action==='running') p.action='idle';
        if(p.inputJump&& !p.vehicleId && p.jumpUntil<now) { p.jumpUntil=now+700; p.action='jump'; }
        else if(p.jumpUntil>now&&!p.vehicleId) p.action='jump';
        else if(p.action==='jump')p.action=moving?(p.inputRun?'running':'walking'):'idle';
      }
      if(room.grill.lit&&room.grill.cookAt&&now>=room.grill.cookAt&&!room.grill.cooked){room.grill.cooked=true;room.grill.cookAt=0;room.grill.skewers=1;this.broadcastRoom(room,'interaction',{id:'world',target:'grill',message:'Kebabs are ready at the garden grill.'});}
      if(now-this.lastSnapshot>=66) this.broadcastSnapshot(room);
    }
    if(now-this.lastSnapshot>=66) this.lastSnapshot=now;
  }
  async interact(p,target) {
    const room=p.room; if(!room) return this.send(p.ws,{type:'error',message:'Join a room first.'});
    const now=Date.now(); if(now-p.lastInteract<350) return; p.lastInteract=now;
    if(target.startsWith('vehicle:')) {
      const id=target.slice(8), car=room.vehicles.get(id); if(!car) return this.send(p.ws,{type:'toast',message:'That vehicle is unavailable.'});
      if(p.vehicleId){ const old=room.vehicles.get(p.vehicleId); if(old?.driver===p.id) old.driver=null; p.vehicleId=null;p.action='idle';p.x=car.x+2;p.z=car.z; this.broadcastRoom(room,'vehicleExit',{id:p.id,vehicle:car.id}); }
      else if(dist2(p,car)>25) return this.send(p.ws,{type:'toast',message:'Move closer to the car.'});
      else if(car.driver&&car.driver!==p.id) return this.send(p.ws,{type:'toast',message:'Someone is driving this car.'});
      else { car.driver=p.id;p.vehicleId=car.id;p.x=car.x;p.z=car.z;p.action='driving'; this.broadcastRoom(room,'vehicleEnter',{id:p.id,vehicle:car.id}); }
      this.broadcastSnapshot(room); return;
    }
    const site=SITES[target]; if(!site || dist2(p,site)>36) return this.send(p.ws,{type:'toast',message:'Get closer to the place to interact.'});
    let message='';
    if(target==='work') { if(now-p.lastWork<20000)return this.send(p.ws,{type:'toast',message:'You need a short break before your next shift.'});p.lastWork=now;p.coins+=35;message=`Shift complete · +₼35`;
    } else if(target==='food') { if(p.coins<8) return this.send(p.ws,{type:'toast',message:'You need ₼8 for qutab.'}); p.coins-=8;p.food++;message='Qutab bought · −₼8';
    } else if(target==='tea') { if(p.coins<4)return this.send(p.ws,{type:'toast',message:'You need ₼4 for tea.'});p.coins-=4;p.tea++;message='Armudu tea ordered · −₼4';
    } else if(target==='grill') { if(room.grill.cooked){p.food++;room.grill.cooked=false;room.grill.lit=false;room.grill.skewers=0;message='You shared a freshly grilled kebab.';}else{room.grill.lit=!room.grill.lit;room.grill.cookAt=room.grill.lit?now+8000:0;room.grill.skewers=room.grill.lit?1:0;message=room.grill.lit?'The charcoal is lit. Kebabs will be ready in a little while.':'The barbecue is off.';}
    } else if(target==='eat') {if(!p.food)return this.send(p.ws,{type:'toast',message:'You have no food. Visit the village shop.'});p.food--;message='You enjoyed your qutab.';
    } else if(target==='drink') {if(!p.tea)return this.send(p.ws,{type:'toast',message:'You have no tea. Order a pot at the tea house.'});p.tea--;message='You had a glass of armudu tea.';
    } else if(target==='house-1'||target==='house-2') { let owner=room.props.get(target);if(this.database?.ready){owner=await this.database.getPropertyOwner(target);if(owner)room.props.set(target,owner);}if(owner===p.id)message='This is your home.';else if(owner)return this.send(p.ws,{type:'toast',message:'This home belongs to another resident.'});else if(p.coins<80)return this.send(p.ws,{type:'toast',message:'A house costs ₼80.'});else{if(this.database?.ready){const claim=await this.database.claimProperty(target,p.id);if(!claim.ok)return this.send(p.ws,{type:'toast',message:'Another resident just claimed this home.'});}p.coins-=80;p.ownedHouses=[...(p.ownedHouses||[]),target];room.props.set(target,p.id);message='House keys are yours · −₼80';}
    } else if(target==='mosque') { message='A peaceful place in the village. Please be respectful.'; }
    p.action=target==='grill'?'cooking':'interacting';
    this.send(p.ws,{type:'profileState',profile:{coins:p.coins,food:p.food,tea:p.tea},persistence:!!this.database?.ready});
    this.broadcastRoom(room,'interaction',{id:p.id,target,message,profile:{coins:p.coins}});
    if(this.database?.ready)this.database.save(p).catch(e=>this.logger.error('Profile save failed:',e.message));
    setTimeout(()=>{if(p.action==='interacting'||p.action==='cooking')p.action='idle';},2200).unref?.();
    this.broadcastSnapshot(room);
  }
  dominoJoin(p,tableId) {
    const room=p.room; if(!room)return this.send(p.ws,{type:'error',message:'Join a room first.'});
    if(dist2(p,SITES.domino)>36)return this.send(p.ws,{type:'toast',message:'Walk to the tea house table first.'});
    let table=room.tables.get(tableId); if(!table){table=domino.createTable(tableId);room.tables.set(tableId,table);}
    if(!table.players.includes(p.id)) { if(table.players.length>=2)return this.send(p.ws,{type:'toast',message:'This domino table is full.'});table.players.push(p.id);table.scores.set(p.id,table.scores.get(p.id)||0); }
    if(table.players.length===2&&table.status!=='playing')domino.start(table);
    this.broadcastDomino(room,table);
  }
  dominoMove(p,m) {
    const room=p.room, table=room?.tables.get(m.table); if(!table||!table.players.includes(p.id))return this.send(p.ws,{type:'toast',message:'Join a domino table first.'});
    const result=domino.play(table,p.id,m.tile,m.side); if(!result.ok)return this.send(p.ws,{type:'toast',message:result.error});
    this.broadcastDomino(room,table);
  }
  dominoAction(p,m,action) {const room=p.room,table=room?.tables.get(m.table);if(!table||!table.players.includes(p.id))return this.send(p.ws,{type:'toast',message:'Join a domino table first.'});const result=action==='draw'?domino.draw(table,p.id):domino.pass(table,p.id);if(!result.ok)return this.send(p.ws,{type:'toast',message:result.error});this.broadcastDomino(room,table);}
  broadcastDomino(room,table) { for(const id of table.players){const p=room.players.get(id);if(p)this.send(p.ws,{type:'dominoState',table:domino.publicState(table,id)});} }
  broadcastRoom(room,type,data,exceptId) { for(const p of room.players.values())if(p.id!==exceptId&&p.ws)this.send(p.ws,{type,...data}); }
  sendLobby(p) { this.send(p.ws,{type:'lobby',rooms:this.rooms.publicRooms()}); }
  sendSnapshot(room,p) { this.send(p.ws,{type:'snapshot',room:room.code,players:[...room.players.values()].map(x=>this.playerPublic(x)),vehicles:[...room.vehicles.values()].map(({id,x,z,yaw,driver})=>({id,x,z,yaw,driver})),props:Object.fromEntries(room.props),grill:room.grill}); }
  broadcastSnapshot(room) { for(const p of room.players.values())if(p.ws)this.sendSnapshot(room,p); }
  playerPublic(p) { return {id:p.id,name:p.name,x:p.x,z:p.z,yaw:p.yaw,action:p.action,vehicleId:p.vehicleId,connected:!!p.ws&&!p.disconnectedAt}; }
  onClose(ws) {
    const p=this.wsSessions.get(ws); if(!p)return;
    this.wsSessions.delete(ws); if(p.ws!==ws)return;
    p.ws=null;p.disconnectedAt=Date.now();p.action='idle';
    if(p.room){this.broadcastRoom(p.room,'playerStatus',{id:p.id,connected:false});this.broadcastSnapshot(p.room);}
  }
  pruneDisconnected() {
    const now=Date.now(); for(const p of this.sessions.values()) if(p.disconnectedAt&&now-p.disconnectedAt>60000){
      const room=p.room;if(room){this.leaveDisconnected(room,p);}
      this.sessions.delete(p.id);
    }
  }
  leaveDisconnected(room,p) { this.detachDomino(room,p);this.rooms.removePlayer(room,p.id);p.room=null;if(this.rooms.rooms.has(room.code)){this.broadcastRoom(room,'playerLeft',{id:p.id});this.broadcastSnapshot(room);} }
  send(ws,data) { safeSend(ws,data); }
  shutdown() { clearInterval(this.tickTimer);clearInterval(this.pruneTimer); }
}
module.exports={GameServer};
