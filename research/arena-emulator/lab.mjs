import {ArenaVM,WIDTH,HEIGHT} from "./vm.mjs";import {beaconRom} from "./beacon-rom.mjs";
const canvas=document.querySelector("#screen"),ctx=canvas.getContext("2d"),score=document.querySelector("#score"),status=document.querySelector("#status");
let vm=new ArenaVM(beaconRom()),running=false,last=0,acc=0,frame=0;
const draw=()=>{ctx.fillStyle="#061016";ctx.fillRect(0,0,WIDTH,HEIGHT);ctx.fillStyle="#a6ffb7";for(let i=0;i<vm.pixels.length;i++)if(vm.pixels[i])ctx.fillRect(i%WIDTH,Math.floor(i/WIDTH),1,1);score.textContent=String(vm.v[6]);};
function stop(message){running=false;cancelAnimationFrame(frame);vm.clearKeys();last=0;acc=0;status.textContent=message;}
function loop(now){if(!running)return;if(!last)last=now;acc+=Math.min(100,now-last);last=now;let ticks=0;while(acc>=1000/60&&ticks<6){vm.tickTimers();vm.run(12);acc-=1000/60;ticks++;if(vm.halted){stop("VM stopped: "+vm.fault);break;}}draw();if(running)frame=requestAnimationFrame(loop);}
document.querySelector("#start").addEventListener("click",()=>{stop("Ready");vm=new ArenaVM(beaconRom());running=true;status.textContent="Running";frame=requestAnimationFrame(loop);});
document.querySelector("#pause").addEventListener("click",()=>{if(running){stop("Paused");}else if(!vm.halted){running=true;status.textContent="Running";frame=requestAnimationFrame(loop);}});
const map={ArrowUp:2,ArrowLeft:4,ArrowRight:6,ArrowDown:8};
for(const type of ["keydown","keyup"])window.addEventListener(type,e=>{if(running&&Object.hasOwn(map,e.key)){e.preventDefault();vm.key(map[e.key],type==="keydown");}});
for(const b of document.querySelectorAll("[data-key]")){const k=Number(b.dataset.key);b.addEventListener("pointerdown",e=>{if(running){e.preventDefault();b.setPointerCapture(e.pointerId);vm.key(k,true);}});for(const event of ["pointerup","pointercancel","lostpointercapture"])b.addEventListener(event,()=>vm.key(k,false));}
window.addEventListener("blur",()=>stop("Paused"));document.addEventListener("visibilitychange",()=>{if(document.hidden)stop("Paused");});draw();
