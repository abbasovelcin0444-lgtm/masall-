'use strict';
const crypto = require('node:crypto');
function shuffle(a) { for (let i=a.length-1;i>0;i--) { const j=crypto.randomInt(i+1); [a[i],a[j]]=[a[j],a[i]]; } return a; }
function createTable(id) {
  return { id, players: [], hands: new Map(), chain: [], turn: null, status: 'waiting', scores: new Map(), message: 'Waiting for another player', stock: [], startingTile: null };
}
function start(table) {
  if (table.players.length < 2) return;
  const tiles=[]; for(let a=0;a<=6;a++) for(let b=a;b<=6;b++) tiles.push({id:`${a}${b}`,a,b}); shuffle(tiles);
  table.hands.clear(); table.players.forEach((id,i)=>table.hands.set(id,tiles.slice(i*7,(i+1)*7)));
  table.stock=tiles.slice(14);table.chain=[];table.startingTile=null;
  for(let pip=6;pip>=0&&!table.startingTile;pip--) for(const id of table.players) if(table.hands.get(id).some(t=>t.a===pip&&t.b===pip)){table.turn=id;table.startingTile=`${pip}${pip}`;break;}
  table.status='playing'; table.message='Highest double starts';
}
function publicState(t, viewer) {
  return { id:t.id, players:t.players, status:t.status, chain:t.chain, turn:t.turn, message:t.message, hand:t.hands.get(viewer)||[], handCounts:Object.fromEntries(t.players.map(id=>[id,(t.hands.get(id)||[]).length])), scores:Object.fromEntries(t.scores), stockCount:t.stock.length, canPlay:(t.hands.get(viewer)||[]).some(tile=>!t.chain.length||tile.a===t.chain[0].a||tile.b===t.chain[0].a||tile.a===t.chain.at(-1).b||tile.b===t.chain.at(-1).b) };
}
function advance(table, playerId) { const idx=table.players.indexOf(playerId);table.turn=table.players[(idx+1)%table.players.length]; }
function draw(table,playerId) {
  if(table.status!=='playing'||table.turn!==playerId)return {ok:false,error:'Wait for your turn.'};
  const hand=table.hands.get(playerId)||[],left=table.chain[0],right=table.chain.at(-1);
  const playable=tile=>!table.chain.length||tile.a===left.a||tile.b===left.a||tile.a===right.b||tile.b===right.b;
  if(hand.some(playable))return {ok:false,error:'You already have a playable tile.'};
  if(!table.stock.length){advance(table,playerId);table.message='No tiles left to draw — turn passed.';return {ok:true,passed:true};}
  hand.push(table.stock.pop());table.message=playable(hand.at(-1))?'You drew a playable tile.':'No match yet — draw again.';return {ok:true};
}
function pass(table,playerId) { if(table.status!=='playing'||table.turn!==playerId)return {ok:false,error:'Wait for your turn.'};if(table.stock.length)return {ok:false,error:'Draw from the boneyard first.'};const hand=table.hands.get(playerId)||[],left=table.chain[0],right=table.chain.at(-1);if(hand.some(t=>t.a===left.a||t.b===left.a||t.a===right.b||t.b===right.b))return {ok:false,error:'You have a playable tile.'};advance(table,playerId);table.message='Turn passed.';return {ok:true,passed:true}; }
function play(table, playerId, tileIndex, side) {
  if (table.status !== 'playing' || table.turn !== playerId) return { ok:false, error:'Wait for your turn.' };
  const hand=table.hands.get(playerId); if (!hand || !hand[tileIndex]) return { ok:false, error:'That tile is not in your hand.' };
  const tile=hand[tileIndex];
  if (!table.chain.length) { if(tile.id!==table.startingTile)return {ok:false,error:'The highest double starts the round.'};table.chain.push({...tile});table.startingTile=null; }
  else {
    const left=table.chain[0], right=table.chain[table.chain.length-1];
    if (side==='left') {
      if (tile.b===left.a) table.chain.unshift({...tile}); else if (tile.a===left.a) table.chain.unshift({a:tile.b,b:tile.a,id:tile.id}); else return {ok:false,error:'Tile does not match the left end.'};
    } else {
      if (tile.a===right.b) table.chain.push({...tile}); else if (tile.b===right.b) table.chain.push({a:tile.b,b:tile.a,id:tile.id}); else return {ok:false,error:'Tile does not match the right end.'};
    }
  }
  hand.splice(tileIndex,1);
  if (!hand.length) { table.status='finished'; table.message='Round won'; table.scores.set(playerId,(table.scores.get(playerId)||0)+1); return {ok:true, ended:true}; }
  advance(table,playerId); table.message='Tile played';
  return {ok:true};
}
module.exports={createTable,start,publicState,play,draw,pass};
