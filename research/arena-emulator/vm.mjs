// Bounded CHIP-8-style research interpreter, intentionally not a complete compatibility core.
export const WIDTH=64,HEIGHT=32,PROGRAM_START=0x200,MAX_ROM=4096-PROGRAM_START;
export class ArenaVM {
 constructor(rom,{random=()=>Math.floor(Math.random()*256)}={}){
  if(!(rom instanceof Uint8Array)||rom.length<2||rom.length%2!==0||rom.length>MAX_ROM)throw RangeError("Invalid program size");
  this.memory=new Uint8Array(4096);this.memory.set(rom,PROGRAM_START);
  this.v=new Uint8Array(16);this.pixels=new Uint8Array(WIDTH*HEIGHT);this.keys=new Uint8Array(16);
  this.pc=PROGRAM_START;this.i=0;this.stack=[];this.delay=0;this.sound=0;this.random=random;this.halted=false;this.fault=null;
 }
 key(k,pressed){if(!Number.isInteger(k)||k<0||k>15)throw RangeError("Invalid key");this.keys[k]=pressed?1:0;}
 clearKeys(){this.keys.fill(0);}
 tickTimers(){if(this.delay>0)this.delay--;if(this.sound>0)this.sound--;}
 checkAddress(addr,n=1){if(!Number.isInteger(addr)||addr<0||addr+n>this.memory.length)throw Error("Memory boundary");}
 jump(addr){if(addr<PROGRAM_START||addr>4094||addr%2!==0)throw Error("Invalid program address");this.pc=addr;}
 step(){
  if(this.halted)return false;
  try{
   this.checkAddress(this.pc,2);const op=(this.memory[this.pc]<<8)|this.memory[this.pc+1];this.pc+=2;
   const x=(op>>8)&15,y=(op>>4)&15,n=op&15,kk=op&255,nnn=op&4095,v=this.v;
   if(op===0x00e0){this.pixels.fill(0);return true;}
   if(op===0x00ee){if(!this.stack.length)throw Error("Stack underflow");this.jump(this.stack.pop());return true;}
   switch(op>>12){
    case 1:this.jump(nnn);break;
    case 2:if(this.stack.length>=16)throw Error("Stack overflow");this.stack.push(this.pc);this.jump(nnn);break;
    case 3:if(v[x]===kk)this.pc+=2;break;
    case 4:if(v[x]!==kk)this.pc+=2;break;
    case 5:if(n!==0)throw Error("Unsupported opcode");if(v[x]===v[y])this.pc+=2;break;
    case 6:v[x]=kk;break;
    case 7:v[x]+=kk;break;
    case 8:{const a=v[x],b=v[y];switch(n){
     case 0:v[x]=b;break;case 1:v[x]=a|b;break;case 2:v[x]=a&b;break;case 3:v[x]=a^b;break;
     case 4:v[x]=a+b;v[15]=a+b>255?1:0;break;
     case 5:v[x]=a-b;v[15]=a>=b?1:0;break;
     case 6:v[x]=a>>1;v[15]=a&1;break;
     case 7:v[x]=b-a;v[15]=b>=a?1:0;break;
     case 14:v[x]=a<<1;v[15]=a>>7;break;default:throw Error("Unsupported opcode");}break;}
    case 9:if(n!==0)throw Error("Unsupported opcode");if(v[x]!==v[y])this.pc+=2;break;
    case 10:this.i=nnn;break;
    case 11:this.jump(nnn+v[0]);break;
    case 12:v[x]=this.random()&kk;break;
    case 13:{if(n===0)throw Error("Unsupported sprite height");this.checkAddress(this.i,n);
     const px=v[x],py=v[y];let collision=0;
     for(let row=0;row<n;row++)for(let col=0;col<8;col++)if(this.memory[this.i+row]&(0x80>>col)){
       const at=((py+row)%HEIGHT)*WIDTH+((px+col)%WIDTH);if(this.pixels[at])collision=1;this.pixels[at]^=1;
     }v[15]=collision;break;}
    case 14:if(v[x]>15)throw Error("Invalid key register");if(kk===0x9e){if(this.keys[v[x]])this.pc+=2;}else if(kk===0xa1){if(!this.keys[v[x]])this.pc+=2;}else throw Error("Unsupported opcode");break;
    case 15:switch(kk){
     case 0x07:v[x]=this.delay;break;case 0x15:this.delay=v[x];break;case 0x18:this.sound=v[x];break;
     case 0x1e:this.checkAddress(this.i+v[x]);this.i+=v[x];break;
     case 0x33:this.checkAddress(this.i,3);this.memory[this.i]=Math.floor(v[x]/100);this.memory[this.i+1]=Math.floor(v[x]/10)%10;this.memory[this.i+2]=v[x]%10;break;
     case 0x55:this.checkAddress(this.i,x+1);this.memory.set(v.subarray(0,x+1),this.i);break;
     case 0x65:this.checkAddress(this.i,x+1);v.set(this.memory.subarray(this.i,this.i+x+1));break;
     default:throw Error("Unsupported opcode");}break;
    default:throw Error("Unsupported opcode");
   }return true;
  }catch(e){this.halted=true;this.fault=e.message;this.clearKeys();return false;}
 }
 run(cycles){if(!Number.isSafeInteger(cycles)||cycles<1||cycles>1000)throw RangeError("Cycle budget");let executed=0;while(executed<cycles&&this.step())executed++;return executed;}
}
