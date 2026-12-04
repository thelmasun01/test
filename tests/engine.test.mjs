import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {createHash} from 'node:crypto';
import {DEFAULTS,frame,parseNpy,transmission,diskCenters,sampling,publicCalibration,candidateStructures,TASK,validate,diskRadius,convergenceAngle,samplingMetadata} from '../diffraction-studio/engine.mjs';
const root=new URL('../diffraction-studio/',import.meta.url),buf=fs.readFileSync(new URL('assets/petal_exx.npy',root));
const assets={crystals:JSON.parse(fs.readFileSync(new URL('assets/crystals.json',root))),apertures:JSON.parse(fs.readFileSync(new URL('assets/apertures.json',root))),field:parseNpy(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength))};
const zone=assets.crystals.crystals[0].zones[0];
test('authoritative float64 field, exact hash, orientation and zero mean',()=>{assert.equal(createHash('sha256').update(buf).digest('hex'),'e5f4e5b3bd612cdc54d7e4160a5a4f39e3f709df4a8b5aa598debb74fdd74cca');assert.equal(assets.field.length,16384);assert.equal(assets.field[32*128+64],-.0032028826690965275);assert.equal(assets.field[95*128+64],-.0019015971439107777);assert.equal(Math.min(...assets.field),-.01);assert.equal(Math.max(...assets.field),.01);assert.ok(Math.abs(assets.field.reduce((a,b)=>a+b,0)/16384)<1e-16);});
test('published reconstructed polarity, rings and four cardinal supports',()=>{for(const [name,p] of Object.entries(assets.apertures.presets)){if(name==='circular'){assert.equal(transmission(0,0,p),1);continue;}assert.equal(transmission(0,0,p),0);for(const [lo,hi] of p.rings){const r=(lo+hi)/2;assert.equal(transmission(r/Math.sqrt(2),r/Math.sqrt(2),p),1);assert.equal(transmission(r,0,p),0);assert.equal(transmission(0,r,p),0);assert.equal(transmission(-r,0,p),0);assert.equal(transmission(0,-r,p),0);}assert.equal(transmission(1.1,0,p),0);}});
test('all supplied zones have smaller separated default disks; selected bullseyes warn',()=>{
 for(const crystal of assets.crystals.crystals)for(const z of crystal.zones){
  const c={...DEFAULTS,crystal:crystal.id,zone:z.id};validate(c,assets);
  const s=sampling(c,z,assets.apertures.presets.circular);
  assert.ok(s.radiusPx>4.98&&s.radiusPx<4.99);assert.ok(s.isolated);assert.equal(s.underResolved,false);
 }
 for(const aperture of ['2-ring','3-ring','4-ring']){
  const c={...DEFAULTS,aperture};validate(c,assets);
  const s=samplingMetadata(c,assets);assert.equal(s.underResolved,true);assert.ok(s.supportPx<2);
  assert.ok(Math.abs(s.minRingPx-diskRadius(c)/(2*Number(aperture[0])))<1e-12);
  assert.equal(samplingMetadata({...c,convergenceMrad:3.7},assets).underResolved,false);
 }
});
test('convergence uses mrad and voltage, with inverse detector sampling scaling',()=>{
 const r=diskRadius(DEFAULTS);assert.equal(convergenceAngle(DEFAULTS),1);
 assert.ok(Math.abs(diskRadius({...DEFAULTS,convergenceMrad:2})-2*r)<1e-12);
 assert.ok(Math.abs(diskRadius({...DEFAULTS,pixelSize:.004})-2*r)<1e-12);
 assert.ok(diskRadius({...DEFAULTS,voltageKV:300})>r);
 assert.throws(()=>validate({...DEFAULTS,convergenceMrad:0},assets),/semiangle/);
 assert.throws(()=>validate({...DEFAULTS,radius:18},assets),/instead of radius/);
 assert.throws(()=>validate({...DEFAULTS,crystal:'Ti',zone:'0001',convergenceMrad:5},assets),/overlap/);
});
test('legacy radius settings reproduce the published v2.0 frames bit for bit',()=>{
 const hashes={circular:'0afa6a6a8efa3b0991d19094671bfdc2589748dfdd24f9596a95a83490655a4b','4-ring':'70cbf8f2f19134abdb85ca221451ed8c47497b70f517174dc2dc4f9d2704761a'};
 for(const aperture of Object.keys(hashes)){
  const {convergenceMrad,...rest}=DEFAULTS,c={...rest,version:'2.0.0',radius:18,aperture,stop:true};
  assert.equal(diskRadius(c),18);const f=frame(c,assets,64,95);
  assert.equal(createHash('sha256').update(new Uint8Array(f.data.buffer)).digest('hex'),hashes[aperture]);
 }
});
test('F inverse transpose contracts gx under tension and never changes gy',()=>{const p=zone.reflections.find(p=>p.hkl.join(',')==='2,0,0'),z={reflections:[p]};const zero=diskCenters(DEFAULTS,z,0)[0],red=diskCenters(DEFAULTS,z,.01)[0],blue=diskCenters(DEFAULTS,z,-.01)[0];const gx=2/4.03892969*Math.cos(13*Math.PI/180),gy=2/4.03892969*Math.sin(13*Math.PI/180);assert.ok(Math.abs(zero.x-(127.3+gx/.008))<1e-10);assert.ok(Math.abs(zero.y-(128.2-gy/.008))<1e-10);assert.ok(red.x<zero.x&&blue.x>zero.x);assert.equal(red.y,zero.y);assert.equal(blue.y,zero.y);});
test('extinctions and reference d-spacings are generated from actual cells',()=>{const al=assets.crystals.crystals.find(c=>c.id==='Al'),fe=assets.crystals.crystals.find(c=>c.id==='Fe'),ti=assets.crystals.crystals.find(c=>c.id==='Ti');assert.equal(al.sites.length,4);assert.equal(fe.sites.length,2);assert.equal(ti.sites.length,2);assert.ok(!al.zones[0].reflections.some(p=>p.hkl.join(',')==='1,0,0'));assert.ok(!fe.zones[0].reflections.some(p=>p.hkl.join(',')==='1,0,0'));assert.ok(fe.zones[0].reflections.some(p=>p.hkl.join(',')==='1,1,0'));const z=ti.zones.find(z=>z.id==='10−10');assert.ok(!z.reflections.some(p=>p.hkl.join(',')==='0,0,1'));const q=z.reflections.find(p=>p.hkl.join(',')==='0,0,2');assert.ok(Math.abs(1/q.q-ti.cell_A[2]/2)<1e-10);});
test('all eight cases produce full uint16 frames without clipping and reproducibly ordered noise',()=>{for(const aperture of Object.keys(assets.apertures.presets))for(const stop of [false,true]){const c={...DEFAULTS,aperture,stop};const a=frame(c,assets,64,32);frame(c,assets,0,127);const b=frame(c,assets,64,32);assert.deepEqual(a.data,b.data);assert.equal(a.data.length,65536);assert.equal(a.saturated,0);assert.equal(a.eps,assets.field[32*128+64]);assert.ok(a.valid);assert.ok(a.coords.every(p=>p.visibleFraction>=.8));assert.notDeepEqual(a.data,frame({...c,seed:43},assets,64,32).data);}});
test('zero noise is independent of seed; stopper is fixed in detector coordinates',()=>{const c={...DEFAULTS,noise:0};assert.deepEqual(frame(c,assets,64,32).data,frame({...c,seed:0},assets,64,32).data);const a=frame({...c,stop:true},assets,0,0),b=frame({...c,stop:true},assets,127,127);assert.equal(a.data[128*256+127],0);assert.equal(b.data[128*256+127],0);});
test('AI calibration and task omit evaluator-only truth and use identical protocol',()=>{const c=publicCalibration(DEFAULTS,'case-neutral');for(const k of ['crystal','zone','aperture','stop','seed','origin','field','config','provenance','convergenceMrad','sampling','radius'])assert.equal(c[k],undefined);assert.equal(candidateStructures(assets).candidates.length,3);const text=JSON.stringify(c)+TASK;for(const leak of ['petal','flower','epsilon_xx.npy','settings.json','13°','127.3','128.2','reference_roi','c424a0bc'])assert.ok(!text.includes(leak),leak);assert.ok(TASK.includes('60 minutes'));assert.ok(TASK.includes('16 GiB'));assert.ok(TASK.includes('case.json'));assert.ok(TASK.includes('maps.h5'));});

test('moving the real-space probe uses the authoritative selected field and changes disk centers',()=>{
 const a=frame({...DEFAULTS,noise:0},assets,64,32),b=frame({...DEFAULTS,noise:0},assets,64,95);
 assert.equal(a.eps,-.0032028826690965275);assert.equal(b.eps,-.0019015971439107777);
 const pa=a.coords.find(p=>p.hkl.join(',')==='2,0,0'),pb=b.coords.find(p=>p.hkl.join(',')==='2,0,0');
 assert.notEqual(pa.x,pb.x);assert.equal(pa.y,pb.y);assert.notDeepEqual(a.data,b.data);
});
