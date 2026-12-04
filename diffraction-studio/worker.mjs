import {frame,parseNpy,validate} from './engine.mjs';
let assets;
self.onmessage=async({data:m})=>{try{
 if(m.type==='init'){
  const [crystals,apertures,field]=await Promise.all([fetch('./assets/crystals.json').then(check).then(r=>r.json()),fetch('./assets/apertures.json').then(check).then(r=>r.json()),fetch('./assets/petal_exx.npy').then(check).then(r=>r.arrayBuffer()).then(parseNpy)]);
  assets={crystals,apertures,field};self.postMessage({id:m.id,assets});
 }else{
  validate(m.config,assets);const result=frame(m.config,assets,m.x,m.y,{pixels:m.type!=='truth'});
  self.postMessage({id:m.id,result},result.data?[result.data.buffer]:[]);
 }
}catch(e){self.postMessage({id:m.id,error:e.message});}};
function check(r){if(!r.ok)throw Error(`Asset load failed (${r.status})`);return r;}
