import {S,N,VERSION,TASK,publicCalibration,candidateStructures,stopperMask,diskRadius,convergenceAngle,samplingMetadata} from './engine.mjs';
import {npy,zip,save} from './pack.mjs';
export function settings(c,caseId){return {case_id:caseId,config:{...c,...(['2.2.0','2.3.0'].includes(c.version)?{convergenceMrad:convergenceAngle(c)}:{})},derived_optics:{convergence_mrad:convergenceAngle(c),disk_radius_px:diskRadius(c)},classification:'evaluator-only design; never give this file to a blind-evaluation model'};}
export function saveSettings(c,id){save(new Blob([JSON.stringify(settings(c,id),null,2)],{type:'application/json'}),'settings.json');}
export async function localKit(c,id,mode='both'){
 const names=['engine.mjs','assets/crystals.json','assets/apertures.json','assets/petal_exx.npy','local/export.py','local/frames.mjs','local/metadata.mjs','local/requirements.txt','local/README.md'];
 const files=await Promise.all(names.map(async name=>{const r=await fetch(name);if(!r.ok)throw Error(`Unable to load ${name}`);return [name,new Uint8Array(await r.arrayBuffer())];}));
 files.push(['settings.json',JSON.stringify(settings(c,id),null,2)],['RUN.txt',`python3 -m venv .venv\nsource .venv/bin/activate\npython -m pip install -r local/requirements.txt\npython local/export.py --settings settings.json --output "$HOME/Downloads/${id}" --mode ${mode} --verify\nRequires Node.js 20+. Output must be a new directory. Share only ai-input.\n`]);
 save(zip(files),`${id}-local-exporter.zip`);
}
async function write(dir,name,data){const h=await dir.getFileHandle(name,{create:true}),w=await h.createWritable();try{await w.write(data);await w.close();}catch(e){await w.abort();throw e;}}
export async function streamExport(mode,c,id,assets,request,progress,signal){
 // Directory picking is invoked synchronously from the user action, before any awaits.
 const cancelled=new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('Export cancelled.','AbortError')),{once:true}));
 const destination=await Promise.race([window.showDirectoryPicker({mode:'readwrite'}),cancelled]);
 const name=id+(mode==='input'?'-ai-input':'-private-answer');
 try{await destination.getDirectoryHandle(name);throw Error('This case folder already exists. Choose a different destination.');}catch(e){if(e.name!=='NotFoundError')throw e;}
 const dir=await destination.getDirectoryHandle(name,{create:true});
 const abortCheck=()=>{if(signal.aborted)throw new DOMException('Export cancelled; partial files are not a complete dataset.','AbortError');};
 await write(dir,'INCOMPLETE.json',JSON.stringify({case_id:id,complete:false}));
 const temporary=mode==='input'?'intensity.npy':'peaks.csv';
 const file=await dir.getFileHandle(temporary,{create:true}),writer=await file.createWritable();
 let closed=false;
 try{
  const config={...c};
  if(mode==='input'){
   const header=npy(new Uint16Array(0),[S,S,N,N],'<u2');await writer.write(header);
  }else await writer.write('scan_y,scan_x,detector_y_px,detector_x_px,h,k,l,visible_fraction\n');
  const validity=new Uint8Array(S*S);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
   abortCheck();const r=await request({type:mode==='input'?'frame':'truth',config,x,y});
   if(mode==='input')await writer.write(r.data);
   else{validity[y*S+x]=r.valid;await writer.write(r.coords.map(p=>[y,x,p.y,p.x,...p.hkl,p.visibleFraction].join(',')).join('\n')+'\n');}
   if(x===S-1)progress((y+1)*S);
  }
  abortCheck();await writer.close();closed=true;
  // The completion manifest is the commit marker for this streamed package.
  if(mode==='input'){
   await write(dir,'calibration.json',JSON.stringify({...publicCalibration(c,id),intensity_file:temporary},null,2));
   await write(dir,'candidates.json',JSON.stringify(candidateStructures(assets,c),null,2));
   await write(dir,'task.txt',TASK.replace('intensity.npy',temporary));
  }else{
   for(const key of ['epsilon_xx','epsilon_yy','epsilon_xy','rotation_rad'])await write(dir,key+'.npy',npy(key==='epsilon_xx'?assets.field:new Float64Array(S*S),[S,S],'<f8'));
   await write(dir,'valid.npy',npy(validity,[S,S],'|u1'));
   await write(dir,'stopper_mask.npy',npy(stopperMask(c),[N,N],'|u1'));
   await write(dir,'truth.json',JSON.stringify({...settings(c,id),sampling:samplingMetadata(c,assets),origin_px:c.origin,visibility:publicCalibration(c,id).visibility,provenance:{version:VERSION,crystals:assets.crystals,apertures:assets.apertures,field_sha256:'e5f4e5b3bd612cdc54d7e4160a5a4f39e3f709df4a8b5aa598debb74fdd74cca'}},null,2));
  }
  await write(dir,'COMPLETE.json',JSON.stringify({case_id:id,complete:true,frames:S*S,payload:temporary}));
  await dir.removeEntry('INCOMPLETE.json');
  return name;
 }catch(e){if(!closed)await writer.abort().catch(()=>{});throw e;}
}
