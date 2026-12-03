export class Networking{
  constructor(){this.ws=null;this.listeners=new Set();this.connected=false;this.retries=0;this.closedByUser=false;this.queue=[];this.lastMessage=0;this.token=localStorage.getItem('village_token')||'';this.name=localStorage.getItem('village_name')||'Guest';}
  onMessage(fn){this.listeners.add(fn);return()=>this.listeners.delete(fn);}
  connect(){this.closedByUser=false;const scheme=location.protocol==='https:'?'wss:':'ws:';const url=`${scheme}//${location.host}/ws`;this.ws=new WebSocket(url);
    this.ws.addEventListener('open',()=>{this.connected=true;this.retries=0;this.emit({type:'connection',connected:true});this.send({type:'hello',name:this.name,token:this.token});for(const msg of this.queue.splice(0))this.rawSend(msg);});
    this.ws.addEventListener('message',ev=>{try{const m=JSON.parse(ev.data);if(m.type==='welcome'&&m.token){this.token=m.token;localStorage.setItem('village_token',m.token);localStorage.setItem('village_player_id',m.id);}this.emit(m);}catch{}});
    this.ws.addEventListener('close',()=>{this.connected=false;this.emit({type:'connection',connected:false});if(!this.closedByUser){const wait=Math.min(12000,750*2**this.retries++)+Math.random()*300;setTimeout(()=>this.connect(),wait);}});
    this.ws.addEventListener('error',()=>{try{this.ws.close();}catch{}});
  }
  rawSend(data){if(this.ws?.readyState===WebSocket.OPEN)this.ws.send(JSON.stringify(data));}
  send(data){if(!this.connected){if(['hello','createRoom','joinRoom','matchmake'].includes(data.type))this.queue.push(data);return;}this.rawSend(data);}
  emit(data){for(const fn of this.listeners)fn(data);}
  disconnect(){this.closedByUser=true;this.ws?.close();}
}
