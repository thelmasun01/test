import {frame,parseNpy,validate} from './engine.mjs';
import {parseCif,buildZone} from './cif.mjs';
let assets,symmetryTable;
self.onmessage=async({data:m})=>{try{
 if(m.type==='init'){
  const [crystals,apertures,field]=await Promise.all([fetch('./assets/crystals.json').then(check).then(r=>r.json()),fetch('./assets/apertures.json').then(check).then(r=>r.json()),fetch('./assets/petal_exx.npy').then(check).then(r=>r.arrayBuffer()).then(parseNpy)]);
  assets={crystals,apertures,field};self.postMessage({id:m.id,assets});
 }else if(m.type==='importCif'){
  symmetryTable??=await fetch('./assets/spacegroups.json').then(check).then(r=>r.json());
  const crystal=parseCif(m.text,symmetryTable,{filename:m.filename,hash:m.hash});
  crystal.zones=[buildZone(crystal,m.uvw??[0,0,1])];
  self.postMessage({id:m.id,result:crystal});
 }else if(m.type==='customZone'){
  self.postMessage({id:m.id,result:buildZone(m.crystal,m.uvw)});
 }else{
  validate(m.config,assets);const result=frame(m.config,assets,m.x,m.y,{pixels:m.type!=='truth'});
  self.postMessage({id:m.id,result},result.data?[result.data.buffer]:[]);
 }
}catch(e){self.postMessage({id:m.id,error:e.message});}};
function check(r){if(!r.ok)throw Error(`Asset load failed (${r.status})`);return r;}
