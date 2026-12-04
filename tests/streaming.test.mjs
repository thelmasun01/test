import test from 'node:test';import assert from 'node:assert/strict';
import {streamExport,settings} from '../diffraction-studio/export.mjs';import {DEFAULTS,convergenceAngle,publicCalibration} from '../diffraction-studio/engine.mjs';
class Directory{
 constructor(){this.dirs=new Map();this.files=new Map();}
 async getDirectoryHandle(name,opts={}){if(!this.dirs.has(name)){if(!opts.create)throw new DOMException('Missing','NotFoundError');this.dirs.set(name,new Directory());}return this.dirs.get(name);}
 async getFileHandle(name){const f={bytes:0,text:'',closed:false,aborted:false};this.files.set(name,f);return {createWritable:async()=>({write:async v=>{f.bytes+=typeof v==='string'?new TextEncoder().encode(v).length:v.byteLength;if(typeof v==='string'&&v.length<10000)f.text+=v;},close:async()=>{f.closed=true;},abort:async()=>{f.aborted=true;}})};}
 async removeEntry(name){this.files.delete(name);}
}
const assets={crystals:{crystals:[{id:'Al',zones:[{id:'001',reflections:[]}]}]},apertures:{presets:{circular:{rings:[[0,1]],support_width:0}}},field:new Float64Array(16384)},data=new Uint16Array(65536);
test('calibrated design round-trips its measurement and resolved angle without exposing it in AI metadata',async()=>{
 const c={...DEFAULTS,convergenceMode:'c2',plateDiameter:40,c2Calibration:{referenceDiameterUm:20,referenceConvergenceMrad:1,voltageKV:200}};
 const saved=JSON.parse(JSON.stringify(settings(c,'case-calibrated')));
 assert.equal(saved.config.convergenceMrad,2);assert.equal(convergenceAngle(saved.config),2);
 assert.deepEqual(saved.config.c2Calibration,c.c2Calibration);
 assert.equal(saved.derived_optics.convergence_mrad,2);
 const dir=new Directory();globalThis.window={showDirectoryPicker:async()=>dir};
 await streamExport('truth',c,'case-calibrated',assets,async()=>({coords:[],valid:true}),()=>{},new AbortController().signal);
 const truth=JSON.parse(dir.dirs.get('case-calibrated-private-answer').files.get('truth.json').text);
 assert.deepEqual(truth.config.c2Calibration,c.c2Calibration);assert.equal(truth.sampling.convergenceMrad,2);
 const ai=publicCalibration(c,'case-calibrated');for(const key of ['c2Calibration','plateDiameter','convergenceMode','convergenceMrad'])assert.equal(ai[key],undefined);
});
test('browser input streams exactly 2 GiB plus NPY header and no truth',async()=>{const dir=new Directory();globalThis.window={showDirectoryPicker:async()=>dir};let calls=0,progress=0;const id='case-stream';await streamExport('input',DEFAULTS,id,assets,async()=>{calls++;return {data};},n=>{progress=n;},new AbortController().signal);const out=dir.dirs.get(id+'-ai-input');assert.equal(calls,16384);assert.equal(progress,16384);assert.equal(out.files.get('intensity.npy').bytes,2147483648+128);assert.ok(out.files.has('COMPLETE.json'));assert.ok(!out.files.has('INCOMPLETE.json'));assert.deepEqual([...out.files.keys()].sort(),['COMPLETE.json','calibration.json','candidates.json','intensity.npy','task.txt']);});
test('cancellation aborts the writer and never marks a partial package complete',async()=>{const dir=new Directory(),ac=new AbortController();globalThis.window={showDirectoryPicker:async()=>dir};let calls=0;await assert.rejects(streamExport('input',DEFAULTS,'case-cancel',assets,async()=>{if(++calls===3)ac.abort();return {data};},()=>{},ac.signal),{name:'AbortError'});const out=dir.dirs.get('case-cancel-ai-input');assert.ok(out.files.get('intensity.npy').aborted);assert.ok(!out.files.has('COMPLETE.json'));assert.ok(out.files.has('INCOMPLETE.json'));});
test('cancel also releases a pending directory picker',async()=>{globalThis.window={showDirectoryPicker:()=>new Promise(()=>{})};const ac=new AbortController();const promise=streamExport('input',DEFAULTS,'case-picker',assets,async()=>({data}),()=>{},ac.signal);ac.abort();await assert.rejects(promise,{name:'AbortError'});});
test('browser truth package includes full maps without raw intensities',async()=>{const dir=new Directory();globalThis.window={showDirectoryPicker:async()=>dir};await streamExport('truth',DEFAULTS,'case-truth',assets,async()=>({coords:[],valid:true}),()=>{},new AbortController().signal);const files=dir.dirs.get('case-truth-private-answer').files;assert.ok(files.has('epsilon_xx.npy'));assert.ok(files.has('rotation_rad.npy'));assert.equal(files.get('epsilon_xx.npy').bytes,131200);assert.equal(files.get('valid.npy').bytes,16512);assert.ok(files.has('peaks.csv'));assert.ok(!files.has('intensity.npy'));assert.ok(files.has('COMPLETE.json'));});
