'use strict';
const path=require('node:path');
const http=require('node:http');
let express;try{express=require('express');}catch{express=require('./express-fallback');console.warn('Express not installed locally; using development fallback.');}
const {WebSocketServer}=require('ws');
const {GameServer}=require('./game-server');
const {Database}=require('./database');
const PORT=Number(process.env.PORT)||3000;
const app=express();
app.disable('x-powered-by');
app.use((_req,res,next)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');next();});
app.use(express.json({limit:'16kb'}));
app.get('/healthz',(_req,res)=>res.status(200).json({ok:true,service:'village-life',time:new Date().toISOString()}));
app.get('/api/status',(_req,res)=>res.json({online:true,persistence:!!database.ready,capacity:game.rooms.maxSize}));
app.use(['/server','/tests','/node_modules'],(_req,res)=>res.sendStatus(404));
app.get(['/package.json','/package-lock.json','/render.yaml'],(_req,res)=>res.sendStatus(404));
app.use('/vendor',express.static(path.join(__dirname,'..','node_modules','three','build'),{maxAge:'1d',immutable:true}));
app.use(express.static(path.join(__dirname,'..'),{index:'index.html',maxAge:process.env.NODE_ENV==='production'?'1h':0}));
const server=http.createServer(app);
const database=new Database(process.env.DATABASE_URL);
const game=new GameServer({maxSize:Math.max(2,Math.min(32,Number(process.env.MAX_ROOM_SIZE)||8)),database});
const wss=new WebSocketServer({noServer:true,maxPayload:16*1024,perMessageDeflate:false});
const upgradeWindows=new Map();
server.on('upgrade',(request,socket,head)=>{
  if(wss.clients.size>=400){socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');socket.destroy();return;}
  const forwarded=request.headers['x-forwarded-for'];const ip=typeof forwarded==='string'?forwarded.split(',').pop().trim():request.socket.remoteAddress||'unknown';const cutoff=Date.now()-60000;const attempts=(upgradeWindows.get(ip)||[]).filter(t=>t>cutoff);if(attempts.length>=30){socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n');socket.destroy();return;}attempts.push(Date.now());upgradeWindows.set(ip,attempts);
  const origin=request.headers.origin;try{if(origin&&new URL(origin).host!==request.headers.host){socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');socket.destroy();return;}}catch{socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');socket.destroy();return;}
  if(request.url!=='/ws'){socket.write('HTTP/1.1 404 Not Found\r\n\r\n');socket.destroy();return;}
  wss.handleUpgrade(request,socket,head,ws=>wss.emit('connection',ws,request));
});
wss.on('connection',ws=>game.attach(ws));
const heartbeat=setInterval(()=>{for(const ws of wss.clients){if(ws.isAlive===false){ws.terminate();continue;}ws.isAlive=false;ws.ping();}},25000);heartbeat.unref?.();
let shuttingDown=false;
async function shutdown(signal) {
  if(shuttingDown)return;shuttingDown=true;console.log(`${signal}: graceful shutdown`);
  game.shutdown();clearInterval(heartbeat);
  for(const ws of wss.clients)ws.close(1001,'Server restarting');
  const force=setTimeout(()=>{for(const ws of wss.clients)ws.terminate();server.close();},7000);force.unref();
  server.close(async()=>{clearTimeout(force);try{await database.close();}catch(e){console.error('Database close:',e.message);}process.exit(0);});
}
process.on('SIGTERM',()=>shutdown('SIGTERM'));process.on('SIGINT',()=>shutdown('SIGINT'));
(async()=>{
  try{await database.init();if(database.ready)console.log('PostgreSQL persistence enabled');else console.log('DATABASE_URL missing: persistent profiles disabled');}
  catch(e){console.error('PostgreSQL unavailable; profiles are session-only:',e.message);}
  server.listen(PORT,'0.0.0.0',()=>console.log(`Village Life listening on 0.0.0.0:${PORT}`));
})();
