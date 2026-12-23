// Data-only, bounded creator maps. No code, URLs, names, assets, or account data.
export const COLS=16,ROWS=8;
export const defaultMap=()=>({version:1,rows:["................","..S.............",".....####.......","........#.......","........#.......",".....####.......","............G...","................"]});
export function validateMap(map){
 if(!map||typeof map!=="object"||Array.isArray(map)||Object.keys(map).sort().join(",")!=="rows,version"||map.version!==1||!Array.isArray(map.rows)||map.rows.length!==ROWS||!map.rows.every(r=>typeof r==="string"&&/^[.#SG]{16}$/.test(r)))throw Error("Expected eight rows of sixteen tiles: . # S G");
 const cells=map.rows.join("");if(cells.split("S").length!==2||cells.split("G").length!==2)throw Error("Exactly one start and one goal required");
 const start=cells.indexOf("S"),goal=cells.indexOf("G"),seen=new Set([start]),queue=[start];
 for(let i=0;i<queue.length;i++){const p=queue[i],x=p%COLS,y=Math.floor(p/COLS);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=(x+dx+COLS)%COLS,ny=(y+dy+ROWS)%ROWS,q=ny*COLS+nx;if(cells[q]!=="#"&&!seen.has(q)){seen.add(q);queue.push(q);}}}
 if(!seen.has(goal))throw Error("Goal is unreachable");
 return {version:1,rows:map.rows.slice()};
}
export function compileMap(map){
 const {rows}=validateMap(map),cells=rows.join(""),words=[],labels=new Map(),fixups=[];
 const emit=(...v)=>words.push(...v);const label=name=>labels.set(name,0x200+words.length*2);const jump=name=>{fixups.push([words.length,name]);emit(0);};
 const coord=p=>[(p%COLS)*4,Math.floor(p/COLS)*4], [sx,sy]=coord(cells.indexOf("S")),[gx,gy]=coord(cells.indexOf("G"));
 emit(0x6000|sx,0x6100|sy,0x6400|gx,0x6500|gy,0x6600,0x633c,0x6c1c);
 label("frame");emit(0x00e0,0xa800);
 for(let p=0;p<cells.length;p++)if(cells[p]==="#"){const [x,y]=coord(p);emit(0x6a00|x,0x6b00|y,0xdab4);}
 emit(0x8700,0x8810,0x6204,0xe2a1,0x70fc,0x6206,0xe2a1,0x7004,0x6202,0xe2a1,0x71fc,0x6208,0xe2a1,0x7104,0x8032,0x81c2,0xa804,0xd012,0x3f01);jump("goal");
 // XOR again to remove the attempted sprite, then restore previous position.
 emit(0xd012,0x8070,0x8180,0xd012);
 label("goal");emit(0xa806,0xd451,0x3f01);jump("wait");emit(0x6601);label("won");jump("won");
 label("wait");emit(0x6904,0xf915);label("timer");emit(0xf907,0x3900);jump("timer");jump("frame");
 for(const [at,name] of fixups)words[at]=0x1000|labels.get(name);
 if(words.length*2>0x600)throw Error("Map program exceeds budget");
 const rom=new Uint8Array(0x608);words.forEach((w,i)=>{rom[2*i]=w>>8;rom[2*i+1]=w&255;});rom.set([0xf0,0xf0,0xf0,0xf0,0xc0,0xc0,0x80,0],0x600);return rom;
}
