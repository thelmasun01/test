import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {createHash} from 'node:crypto';
import {parseCif,buildZone,symmetryOperation,MAX_CIF_BYTES} from '../diffraction-studio/cif.mjs';
import {DEFAULTS,validate,frame,parseNpy,candidateStructures} from '../diffraction-studio/engine.mjs';
import {settings} from '../diffraction-studio/export.mjs';
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
const table=JSON.parse(read('../diffraction-studio/assets/spacegroups.json')),alText=read('fixtures/aluminum.cif');
const imported=(text=alText,name='private-file.cif')=>{const c=parseCif(text,table,{filename:name,hash:createHash('sha256').update(text).digest('hex')});c.zones=[buildZone(c,[0,0,1])];return c;};
const buf=fs.readFileSync(new URL('../diffraction-studio/assets/petal_exx.npy',import.meta.url));
const assets={crystals:JSON.parse(read('../diffraction-studio/assets/crystals.json')),apertures:JSON.parse(read('../diffraction-studio/assets/apertures.json')),field:parseNpy(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength))};
test('CIF loops, uncertainty numbers, multiline text and symmetry generate fcc extinctions and correct positions',()=>{
 const c=imported();assert.equal(c.sites.length,4);assert.equal(c.cell_A[0],4.03892969);
 const zone=c.zones[0];assert.ok(!zone.reflections.some(p=>p.hkl.join(',')==='1,0,0'));
 const p=zone.reflections.find(p=>p.hkl.join(',')==='2,0,0');assert.ok(Math.abs(p.q-2/4.03892969)<1e-12);
 const parent=assets.crystals.crystals.find(c=>c.id==='Al').zones[0];
 assert.equal(zone.reflections.length,parent.reflections.length);
 for(const p of zone.reflections){const expected=parent.reflections.find(q=>q.hkl.join(',')===p.hkl.join(','));for(const key of ['gx','gy','q','weight'])assert.ok(Math.abs(p[key]-expected[key])<1e-10,`${p.hkl} ${key}`);}
});
test('multi-element and partial-occupancy structures retain distinct scattering contributions',()=>{
 const salt=imported(read('fixtures/nacl.cif'));assert.equal(salt.sites.length,8);assert.equal(salt.sites.filter(s=>s.element==='Cl').length,4);
 const tri=imported(read('fixtures/triclinic.cif'));assert.equal(tri.sites.length,3);assert.equal(tri.sites[0].occupancy,.75);
 assert.ok(Math.abs(tri.direct_columns_A[0][1])>0);
 const z=buildZone(tri,[1,1,0]);assert.ok(z.reflections.every(p=>p.hkl[0]+p.hkl[1]===0));
 assert.deepEqual(buildZone(tri,[2,2,0]).uvw,[1,1,0]);
});
test('uploaded structure survives settings JSON and uses the shared preview/export engine',()=>{
 const custom=imported(),c={...DEFAULTS,crystal:custom.id,zone:custom.zones[0].id,customCrystal:custom};validate(c,assets);
 const restored=JSON.parse(JSON.stringify(settings(c,'case-upload'))).config;
 assert.deepEqual(frame(c,assets,64,95).data,frame(restored,assets,64,95).data);
 const publicData=candidateStructures(assets,c),json=JSON.stringify(publicData);assert.equal(publicData.candidates.length,4);
 for(const secret of ['private-file.cif','sample_basis','reflections','zones','source_sha256'])assert.ok(!json.includes(secret),secret);
 assert.equal(publicData.candidates[3].sites.length,4);
 assert.equal(candidateStructures({...assets,crystals:{crystals:[...assets.crystals.crystals,custom]}},DEFAULTS).candidates.length,3);
});
test('invalid, unsupported and ambiguous CIF data fail explicitly instead of assuming a structure',()=>{
 for(const [text,re] of [
  [alText.replace('_cell_length_b 4.03892969','_cell_length_b ?'),/length_b/],
  [alText.replace('Al1 Al 0 0 0 1','Al1 Xx 0 0 0 1'),/Unknown element/],
  [alText.replace('Al1 Al 0 0 0 1','Al1 Al 0 0 0 1.2'),/occupancies/],
  [alText.replace('Al1 Al 0 0 0 1','Al1 Al 0 0 0'),/missing values/],
  [alText+'\n'+alText,/Multiple structures/],
  ['#\\#CIF_2.0\n'+alText,/CIF 2.0/],
  [alText.replace("'F m -3 m'","'F d -3 m'").replace('225','227'),/Ambiguous/],
  [alText.replace('_cell_angle_gamma 90','_cell_angle_gamma 70'),/metric/],
  [alText+'\nloop_\n_space_group_symop_operation_xyz\nx,y,z\n',/count conflicts/],
  [alText+'\n_cell_wave_vector_seq_id 1\n',/Modulated/],
 ])assert.throws(()=>imported(text),re);
 assert.throws(()=>parseCif(' '.repeat(MAX_CIF_BYTES+1),table),/2 MiB/);
 assert.throws(()=>symmetryOperation('x,y,alert(1)'),/symmetry/);
 assert.throws(()=>buildZone(imported(),[0,0,0]),/three integers/);
 assert.throws(()=>buildZone(imported(),[1.5,0,1]),/three integers/);
});
test('explicit operations handle fractional translations, inversion and periodic duplicate sites',()=>{
 const base=read('fixtures/triclinic.cif').replace("'P 1'","'P -1'").replace("1 'x,y,z'","1 'x,y,z'\n2 '-x,-y,-z'");
 const c=imported(base);assert.equal(c.sites.length,6);
 const o=symmetryOperation('-x+1/2,y-1/3,-z');assert.deepEqual(o.rotation,[[-1,0,0],[0,1,0],[0,0,-1]]);assert.ok(Math.abs(o.translation[1]-2/3)<1e-12);
 assert.throws(()=>imported(base.replace("2 '-x,-y,-z'","2 'x+1/3,y,z'")),/Incomplete/);
 const repeat=imported(alText+'Al2 Al 1 0 0 1\n');assert.equal(repeat.sites.length,4);assert.ok(repeat.warnings.some(w=>w.includes('deduplicated')));
});
test('v2.2 measured calibration remains valid and preserves custom aperture diameter',()=>{
 const c={...DEFAULTS,version:'2.2.0',plateDiameter:50,convergenceMode:'c2',c2Calibration:{referenceDiameterUm:20,referenceConvergenceMrad:1,voltageKV:200}};
 validate(c,assets);assert.equal(settings(c,'old').config.convergenceMrad,2.5);
 assert.deepEqual(frame(c,assets,32,64).data,frame({...c,version:'2.3.0'},assets,32,64).data);
});
