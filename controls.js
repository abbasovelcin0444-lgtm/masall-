export class Controls{
  constructor(canvas,world){this.canvas=canvas;this.world=world;this.keys=new Set();this.joy={x:0,y:0};this.drag=null;this.run=false;this.reverse=false;this.jumpUntil=0;this.freeMode=false;this.mobile=matchMedia('(max-width: 700px)').matches;this.bind();}
  bind(){window.addEventListener('keydown',e=>{if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();this.keys.add(e.code);});window.addEventListener('keyup',e=>{this.keys.delete(e.code);});window.addEventListener('blur',()=>this.keys.clear());
    this.canvas.addEventListener('pointerdown',e=>{if(e.button===0){this.drag={id:e.pointerId,x:e.clientX,y:e.clientY};this.canvas.setPointerCapture(e.pointerId);}});
    this.canvas.addEventListener('pointermove',e=>{if(this.drag?.id===e.pointerId){const dx=e.clientX-this.drag.x,dy=e.clientY-this.drag.y;this.world.cameraYaw-=dx*.0045;this.world.cameraPitch=Math.max(-.08,Math.min(.76,this.world.cameraPitch+dy*.0027));this.drag.x=e.clientX;this.drag.y=e.clientY;}});
    for(const ev of ['pointerup','pointercancel'])this.canvas.addEventListener(ev,e=>{if(this.drag?.id===e.pointerId)this.drag=null;});
    this.canvas.addEventListener('wheel',e=>{this.world.cameraDistance=Math.max(5,Math.min(17,this.world.cameraDistance+e.deltaY*.009));},{passive:true});
    const joy=document.getElementById('joystick'),stick=document.getElementById('stick');let active=null;const move=e=>{if(active!==e.pointerId)return;const r=joy.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,max=r.width*.34,dx=e.clientX-cx,dy=e.clientY-cy,len=Math.hypot(dx,dy),s=len>max?max/len:1;this.joy={x:dx*s/max,y:dy*s/max};stick.style.transform=`translate(${this.joy.x*max}px,${this.joy.y*max}px)`;};
    joy.addEventListener('pointerdown',e=>{active=e.pointerId;joy.setPointerCapture(e.pointerId);move(e);});joy.addEventListener('pointermove',move);for(const ev of ['pointerup','pointercancel'])joy.addEventListener(ev,()=>{active=null;this.joy={x:0,y:0};stick.style.transform='translate(0,0)';});
    document.getElementById('jump-button').addEventListener('pointerdown',e=>{e.preventDefault();this.jumpUntil=performance.now()+250;});
    for(const b of document.querySelectorAll('[data-drive="reverse"]'))b.addEventListener('click',()=>{this.reverse=!this.reverse;b.textContent=this.reverse?'Forward':'Reverse';});
  }
  toggleFreeMode(){this.freeMode=!this.freeMode;this.world.freeCamera=this.freeMode;if(this.freeMode){this.world.freeCameraTarget=this.world.camera.position.clone().add(this.world.camera.getWorldDirection(new (this.world.camera.position.constructor)()).multiplyScalar(12));}return this.freeMode;}
  read(){if(this.freeMode){const x=(this.keys.has('KeyD')?1:0)-(this.keys.has('KeyA')?1:0),z=(this.keys.has('KeyW')?1:0)-(this.keys.has('KeyS')?1:0);return{x:0,z:0,run:false,jump:false,yaw:this.world.cameraYaw,cameraX:x,cameraZ:z,cameraY:(this.keys.has('KeyR')?1:0)-(this.keys.has('KeyF')?1:0)};}let sx=(this.keys.has('KeyD')?1:0)-(this.keys.has('KeyA')?1:0)+this.joy.x;let fy=(this.keys.has('KeyW')?1:0)-(this.keys.has('KeyS')?1:0)-this.joy.y;if(this.reverse)fy=-fy;
    const mag=Math.hypot(sx,fy);if(mag>1){sx/=mag;fy/=mag;}
    const yaw=this.world.cameraYaw;const x=sx*Math.cos(yaw)+fy*Math.sin(yaw),z=sx*Math.sin(yaw)-fy*Math.cos(yaw);
    return{x,z,run:this.keys.has('ShiftLeft')||this.keys.has('ShiftRight'),jump:this.keys.has('Space')||performance.now()<this.jumpUntil,yaw};
  }
}
