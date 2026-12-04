import fs from 'node:fs';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {frame,parseNpy,validate,DEFAULTS,VERSION,publicCalibration,candidateStructures,TASK,stopperMask} from '../engine.mjs';
const root=new URL('../',import.meta.url);
const assets={crystals:JSON.parse(fs.readFileSync(new URL('assets/crystals.json',root))),apertures:JSON.parse(fs.readFileSync(new URL('assets/apertures.json',root))),field:null};

const npy=fs.readFileSync(new URL('assets/petal_exx.npy',root));assets.field=parseNpy(npy.buffer.slice(npy.byteOffset,npy.byteOffset+npy.byteLength));
const input=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),c=input.config??input;
validate(c,assets);
const indices=process.argv[3]?JSON.parse(process.argv[3]):Array.from({length:128*128},(_,i)=>i);
for(const index of indices){
 const y=Math.floor(index/128),x=index%128,result=frame(c,assets,x,y);
 const metadata=Buffer.from(JSON.stringify({index,x,y,eps:result.eps,coords:result.coords,valid:result.valid,saturated:result.saturated}));
 const header=Buffer.alloc(4);header.writeUInt32LE(metadata.length);
 for(const b of [header,metadata,Buffer.from(result.data.buffer)])if(!process.stdout.write(b))await once(process.stdout,'drain');
}
