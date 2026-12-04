// Shared by the browser worker and the Node-to-HDF5 exporter. No browser globals.
export const VERSION='2.3.0';
export const S=128,N=256;
export const DEFAULTS=Object.freeze({version:VERSION,crystal:'Al',zone:'001',aperture:'circular',stop:false,noise:1,seed:42,pixelSize:0.008,convergenceMrad:1,convergenceMode:'manual',c2Calibration:null,voltageKV:200,plateDiameter:40,origin:[127.3,128.2],dose:800000,normalizeDose:true});
// Small-angle calibration: alpha [rad] = lambda [Å] * q [Å^-1].
// Legacy radius-based settings retain their exact v2.0 rendering semantics.
export function diskRadius(c){
 return c.version==='2.0.0'?c.radius:convergenceAngle(c)/(1000*wavelength(c.voltageKV)*c.pixelSize);
}
export function convergenceAngle(c){
 if(c.version==='2.0.0')return c.radius*c.pixelSize*wavelength(c.voltageKV)*1000;
 if(c.convergenceMode==='c2'){
  if(!['2.2.0',VERSION].includes(c.version))throw Error('C2 calibration requires v2.2 or newer settings');
  const ref=c.c2Calibration;
  if(!ref||![ref.referenceDiameterUm,ref.referenceConvergenceMrad].every(v=>Number.isFinite(v)&&v>0))throw Error('Enter a positive reference diameter and measured convergence semiangle.');
  if(ref.voltageKV!==c.voltageKV)throw Error('C2 calibration beam energy differs. Re-measure the reference at the selected energy.');
  if(!Number.isFinite(c.plateDiameter)||c.plateDiameter<=0)throw Error('Enter a positive selected C2 aperture diameter.');
  return ref.referenceConvergenceMrad*(c.plateDiameter/ref.referenceDiameterUm);
 }
 return c.convergenceMrad;
}
export function parseNpy(buffer){
 const bytes=new Uint8Array(buffer);const dv=new DataView(buffer);
 if(bytes[0]!==147||new TextDecoder().decode(bytes.slice(1,6))!=='NUMPY'||bytes[6]!==1)throw Error('Expected NumPy v1');
 const offset=10+dv.getUint16(8,true),header=new TextDecoder().decode(bytes.slice(10,offset));
 if(!header.includes("'<f8'")||!header.includes('(128, 128)')||!header.includes('False'))throw Error('Unexpected strain array');
 return new Float64Array(buffer.slice(offset));
}
const checkedCustom=new WeakSet();
export function crystalFor(c,assets){
 const custom=c.customCrystal;
 if(custom){
  if(c.version!==VERSION||!custom.imported||custom.id!==c.crystal)throw Error('Invalid uploaded crystal settings');
  if(!checkedCustom.has(custom)){
   if(!Array.isArray(custom.cell_A)||custom.cell_A.length!==6||!custom.cell_A.every(Number.isFinite)||!Array.isArray(custom.sites)||!custom.sites.length||custom.sites.length>1024||!custom.sites.every(s=>Number.isInteger(s.Z)&&s.Z>0&&s.Z<=118&&s.occupancy>0&&s.occupancy<=1&&Array.isArray(s.fractional)&&s.fractional.length===3&&s.fractional.every(Number.isFinite))||!Array.isArray(custom.zones)||custom.zones.length!==1)throw Error('Invalid uploaded crystal structure');
   const z=custom.zones[0];
   if(!Array.isArray(z.reflections)||!z.reflections.length||z.reflections.length>2500||!z.reflections.every(p=>[p.gx,p.gy,p.q,p.weight].every(Number.isFinite)&&p.q>=0&&p.weight>=0&&Array.isArray(p.hkl)&&p.hkl.length===3&&p.hkl.every(Number.isInteger)))throw Error('Invalid uploaded crystal reflections');
   checkedCustom.add(custom);
  }
  return custom;
 }
 return assets.crystals.crystals.find(x=>x.id===c.crystal);
}
export function validate(c,assets){
 if(![VERSION,'2.2.0','2.1.0','2.0.0'].includes(c.version))throw Error('Settings version mismatch');
 if(![undefined,'manual','c2'].includes(c.convergenceMode))throw Error('Unknown convergence mode');
 if(c.convergenceMode==='c2'&&!['2.2.0',VERSION].includes(c.version))throw Error('C2 calibration requires v2.2 or newer settings');
 const crystal=crystalFor(c,assets),zone=crystal?.zones.find(x=>x.id===c.zone);
 if(!zone||!assets.apertures.presets[c.aperture])throw Error('Unknown crystal, zone or aperture');
 if(!Number.isInteger(c.seed)||c.seed<0||c.seed>4294967295)throw Error('Seed must be an unsigned 32-bit integer');
 if(![0,1,2].includes(c.noise)||typeof c.stop!=='boolean')throw Error('Invalid noise/stopper setting');
 if(!Number.isFinite(c.pixelSize)||c.pixelSize<.004||c.pixelSize>.012)throw Error('Detector sampling must be 0.004–0.012 Å⁻¹/px');
 const diameterValid=['2.2.0',VERSION].includes(c.version)?Number.isFinite(c.plateDiameter)&&c.plateDiameter>=.1&&c.plateDiameter<=1000:[10,20,40,70].includes(c.plateDiameter);
 if(!diameterValid)throw Error('Aperture diameter must be 0.1–1000 µm');
 if(!Number.isFinite(c.voltageKV)||c.voltageKV<60||c.voltageKV>300)throw Error('Invalid beam energy');
 if(c.version==='2.0.0'){
  if(!Number.isFinite(c.radius)||c.radius<16||c.radius>22)throw Error('Legacy radius must be 16–22 px');
 }else{
  const angle=convergenceAngle(c);
  if(!Number.isFinite(angle)||angle<.2||angle>5)throw Error(`Convergence semiangle must be 0.2–5 mrad; calculated value: ${Number.isFinite(angle)?Number(angle.toPrecision(6)):'invalid'} mrad. Adjust the aperture diameter or reference measurement.`);
  if(c.radius!==undefined)throw Error('Use convergenceMrad instead of radius in v2.1 and newer settings');
  if(diskRadius(c)>32)throw Error('Derived radius exceeds 32 px. Reduce convergence or increase Å⁻¹/px.');
 }
 if(!Array.isArray(c.origin)||c.origin.length!==2||!c.origin.every(v=>Number.isFinite(v)&&v>=100&&v<=156))throw Error('Invalid origin');
 if(c.dose!==800000||c.normalizeDose!==true)throw Error('This version requires normalized 800000 transmitted counts per disk at F000');
 if(!sampling(c,zone,assets.apertures.presets[c.aperture]).isolated)throw Error('Disks overlap at this convergence. Reduce the convergence semiangle.');
 return {crystal,zone};
}
export function transmission(x,y,preset){
 const r=Math.hypot(x,y);if(r>1)return 0;
 if(preset.support_width&&(Math.abs(x)<=preset.support_width/2||Math.abs(y)<=preset.support_width/2))return 0;
 return preset.rings.some(([lo,hi])=>r>=lo&&r<=hi)?1:0;
}
const templateCache=new Map();
let templateBytes=0;
// Integrate a piecewise-constant 32× supersampled binary mask via its summed area table.
// Bilinear prefix integration retains arbitrary (unsnapped) analytical disk centers.
function template(radius,preset){
 const key=JSON.stringify([radius,preset]);if(templateCache.has(key))return templateCache.get(key);
 const scale=32,half=Math.ceil(radius)+1,w=2*half*scale,st=w+1,sat=new Float64Array(st*st);
 for(let y=0;y<w;y++){let row=0;for(let x=0;x<w;x++){
  row+=transmission(((x+.5)/scale-half)/radius,((y+.5)/scale-half)/radius,preset);
  sat[(y+1)*st+x+1]=sat[y*st+x+1]+row;
 }}
 function prefix(x,y){
  x=Math.max(0,Math.min(w,x));y=Math.max(0,Math.min(w,y));
  const ix=Math.min(w-1,Math.floor(x)),iy=Math.min(w-1,Math.floor(y)),fx=x-ix,fy=y-iy,j=iy*st+ix;
  return sat[j]*(1-fx)*(1-fy)+sat[j+1]*fx*(1-fy)+sat[j+st]*(1-fx)*fy+sat[j+st+1]*fx*fy;
 }
 const result={area:sat[sat.length-1]/scale**2,pixel(dx,dy){
  const x=(dx-.5+half)*scale,y=(dy-.5+half)*scale;
  return Math.max(0,(prefix(x+scale,y+scale)-prefix(x,y+scale)-prefix(x+scale,y)+prefix(x,y))/scale**2);
 }};
 result.bytes=sat.byteLength;
 while(templateCache.size&&templateBytes+result.bytes>64*1024*1024){
  const oldest=templateCache.keys().next().value;
  templateBytes-=templateCache.get(oldest).bytes;templateCache.delete(oldest);
 }
 templateBytes+=result.bytes;
 templateCache.set(key,result);return result;
}
export function shadow(x,y,c){const [ox,oy]=c.origin;return Math.hypot(x-ox,y-oy)<21||(x>=ox&&Math.abs(y-oy-.3*(x-ox))<2.5);}
export function stopperMask(c){return Uint8Array.from({length:N*N},(_,i)=>c.stop&&shadow(i%N,Math.floor(i/N),c)?1:0);}
export function diskCenters(c,zone,eps){return zone.reflections.map(p=>({...p,x:c.origin[0]+p.gx/(c.pixelSize*(1+eps)),y:c.origin[1]-p.gy/c.pixelSize}));}
export function sampling(c,zone,preset){
 let separation=Infinity;const p=zone.reflections;
 for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++)separation=Math.min(separation,Math.hypot((p[i].gx-p[j].gx)/1.01,p[i].gy-p[j].gy)/c.pixelSize);
 const radiusPx=diskRadius(c),bullseye=!!preset?.support_width;
 const ringFraction=bullseye?Math.min(...preset.rings.map(([a,b])=>b-a)):null;
 const minRingPx=bullseye?radiusPx*ringFraction:null;
 const supportPx=bullseye?radiusPx*preset.support_width:null;
 const minFeaturePx=bullseye?Math.min(minRingPx,supportPx):null;
 return {radiusPx,convergenceMrad:convergenceAngle(c),minRingPx,supportPx,minFeaturePx,
  underResolved:bullseye&&minFeaturePx<2,featureThresholdPx:2,
  minimumResolvedConvergenceMrad:bullseye?2/Math.min(ringFraction,preset.support_width)*c.pixelSize*wavelength(c.voltageKV)*1000:null,
  minSeparationPx:separation,isolated:separation>2*radiusPx+2};
}
export function samplingMetadata(c,assets){
 const crystal=crystalFor(c,assets);
 return sampling(c,crystal.zones.find(x=>x.id===c.zone),assets.apertures.presets[c.aperture]);
}
export function frame(c,assets,sx,sy,{pixels=true}={}){
 const {zone}=validate(c,assets);
 if(!Number.isInteger(sx)||sx<0||sx>=S||!Number.isInteger(sy)||sy<0||sy>=S)throw Error('Invalid scan position');
 const radius=diskRadius(c),eps=assets.field[sy*S+sx],t=template(radius,assets.apertures.presets[c.aperture]);
 const a=pixels?new Float64Array(N*N).fill(1.8):null,coords=[];
 for(const p of diskCenters(c,zone,eps)){
  const R=radius;if(p.x+R<-.5||p.x-R>N-.5||p.y+R<-.5||p.y-R>N-.5)continue;
  let visible=0;
  for(let y=Math.max(0,Math.ceil(p.y-R-.5));y<=Math.min(N-1,Math.floor(p.y+R+.5));y++)for(let x=Math.max(0,Math.ceil(p.x-R-.5));x<=Math.min(N-1,Math.floor(p.x+R+.5));x++){
   const area=t.pixel(x-p.x,y-p.y);if(!area)continue;
   if(a)a[y*N+x]+=area*c.dose*p.weight/t.area;
   if(!c.stop||!shadow(x,y,c))visible+=area;
  }
  const fraction=visible/t.area;
  if(p.q>0&&fraction>=.8&&c.dose*p.weight>=100)coords.push({...p,visibleFraction:fraction});
 }
 const valid=coords.some((p,i)=>coords.slice(i+1).some(q=>Math.abs(p.gx*q.gy-p.gy*q.gx)>1e-6));
 if(!pixels)return {eps,coords,valid};
 let state=(c.seed+Math.imul(sx+1,2654435761)+Math.imul(sy+1,1597334677))>>>0;
 const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state+.5)/4294967296;};
 const data=new Uint16Array(N*N);let saturated=0;
 for(let i=0;i<data.length;i++){
  const mu=c.stop&&shadow(i%N,Math.floor(i/N),c)?.2:a[i];
  const noise=c.noise?(rand()+rand()+rand()+rand()-2)*Math.sqrt(3*mu)*c.noise:0;
  const v=Math.max(0,Math.round(mu+noise));if(v>65535)saturated++;data[i]=Math.min(65535,v);
 }
 return {data,eps,coords,valid,saturated};
}
export function wavelength(kV){const V=kV*1000;return 12.264259/Math.sqrt(V*(1+.978466e-6*V));}
export function calibration(caseId){return {case_id:caseId,shape:[S,S,N,N],dtype:'uint16',array_order:['scan_y','scan_x','detector_y','detector_x'],scan_units:'index',scan_x:'right',scan_y:'up; row 0 is bottom',detector_x:'right = sample +x',detector_y:'down = sample -y',pixel_centers:'integer, zero based',intensity_units:'linear synthetic counts, clipped to uint16',reference:'unstrained parent lattice of the candidate structures; no reference strip or ROI',strain_units:'dimensionless; tensor shear epsilon_xy (not engineering shear)',rotation_units:'radians; counterclockwise in sample x/y plane',visibility:'non-direct disks with >=80% of modeled transmitted area inside sensor and unblocked, expected integrated counts >=100; valid scan requires two non-collinear visible reciprocal vectors',grading:{centers_peaks:'detector pixels',zone:'symmetry-equivalent zone-axis families',strain:'percentage points (100 times dimensionless error)',rotation:'radians',coverage:'fraction of valid scan pixels'}};}
export function publicCalibration(c,id){return {...calibration(id),reciprocal_pixel_Ainv:c.pixelSize};}
export function candidateStructures(assets,c={}){const list=assets.crystals.crystals.filter(x=>!x.imported);if(c.customCrystal)list.push(crystalFor(c,assets));return {reference:'unstrained parent cells',candidates:list.map(({id,name,spacegroup,cell_A,direct_columns_A,sites,record,source,license,url,imported})=>({id,name:imported?'Uploaded candidate':name,spacegroup,cell_A,direct_columns_A,sites,record,source,license,url}))};}
export const TASK=`Analyze intensity.h5:/intensity (or intensity.npy) using calibration.json and candidates.json only. Recover phase, symmetry-equivalent zone family, aperture category (circular, fabricated 2-, 3-, or 4-ring), beamstopper presence, diffraction origin, visible non-direct disks, and full in-plane strain and rotation maps. Use the unstrained candidate parent lattice; there is no designated unstrained scan region. Do not assume any spatial strain shape.\nReturn case.json (case_id, phase, zone, aperture, beamstopper, origin_x_px, origin_y_px), peaks.csv (scan_y,scan_x,detector_y_px,detector_x_px), and maps.h5 datasets epsilon_xx,epsilon_yy,epsilon_xy,rotation_rad,valid, all shape (128,128). Strain is dimensionless tensor strain; positive tension; rotation is radians counterclockwise in the sample plane. Use the supplied axis order and visibility rule. Mark unsupported pixels invalid.\nCommon protocol for every model: one isolated run, 60 minutes wall time, 4 CPU cores, 16 GiB RAM, no GPU or network, local Python/NumPy/SciPy/h5py and other preinstalled analysis tools allowed. No access to the generator, design settings, private answers, or previous runs. Score detector positions in pixels, zone by symmetry-equivalent families, strain in percentage points, and valid coverage.\nFor a separate strain-only module test, the evaluator must supply the same independently validated measured/indexed reciprocal vectors to every model and omit phase/aperture scoring. This end-to-end package supplies the raw cube; it contains no evaluator reciprocal vectors.\n`;
