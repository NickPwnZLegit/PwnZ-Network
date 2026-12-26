// Original PwnZ Beacon Run test program. No external ROMs or third-party assets.
export function beaconRom(){
 const words=[],labels=new Map(),fixups=[];
 const emit=(...ops)=>words.push(...ops);const label=name=>labels.set(name,0x200+words.length*2);
 const jump=name=>{fixups.push([words.length,name]);emit(0);};
 // V0/V1 player; V4/V5 beacon; V6 score; V2 key selector.
 emit(0x6010,0x6110,0x642c,0x650a,0x6600,0x633f,0x671f);
 label("frame");emit(0x00e0,0xa300,0xd451,0xa300,0xd011,0x3f01);jump("wait");
 emit(0x7601,0xc43f,0xc51f);
 label("wait");emit(0x6804,0xf815);
 label("timer");emit(0xf807,0x3800);jump("timer");
 emit(0x6204,0xe2a1,0x70ff,0x6206,0xe2a1,0x7001,0x6202,0xe2a1,0x71ff,0x6208,0xe2a1,0x7101,0x8032,0x8172);jump("frame");
 for(const [at,name] of fixups)words[at]=0x1000|labels.get(name);
 const rom=new Uint8Array(0x102);words.forEach((w,i)=>{rom[i*2]=w>>8;rom[i*2+1]=w&255;});
 rom[0x100]=0x80;return rom;
}
