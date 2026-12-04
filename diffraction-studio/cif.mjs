// Bounded CIF 1.x reader. No eval, remote requests, or execution of file contents.
export const MAX_CIF_BYTES=2*1024*1024;
const elements='H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' ');
const fail=message=>{throw Error(message);};
const mod=x=>((x%1)+1)%1;
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const n=Math.hypot(...a);return a.map(x=>x/n);};
const mv=(a,v)=>a.map(r=>dot(r,v));
const transpose=a=>a[0].map((_,i)=>a.map(r=>r[i]));
const det=a=>dot(a[0],cross(a[1],a[2]));
function inverse(a){const d=det(a);return transpose([cross(a[1],a[2]),cross(a[2],a[0]),cross(a[0],a[1])]).map(r=>r.map(x=>x/d));}
const near=(a,b)=>Math.hypot(...a.map((x,i)=>mod(x-b[i]+.5)-.5))<1e-5;
const normalizeName=s=>s.toLowerCase().replace(/[\s_]/g,'');
const tag=s=>s.toLowerCase().replaceAll('.','_');
function number(s,label){
 if(typeof s!=='string'||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:\(\d+\))?(?:[eE][-+]?\d+)?(?:\(\d+\))?$/.test(s))fail(`Missing or invalid ${label}.`);
 const n=Number(s.replace(/\(\d+\)/g,''));if(!Number.isFinite(n))fail(`Non-finite ${label}.`);return n;
}
function tokenize(input){
 const text=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 if(text.startsWith('#\\#CIF_2.0'))fail('CIF 2.0 is not supported. Export a crystallographic CIF 1.1 file.');
 const tokens=[];let i=0;
 while(i<text.length){
  if(/\s/.test(text[i])){i++;continue;}
  if(text[i]==='#'){while(i<text.length&&text[i]!=='\n')i++;continue;}
  let value='',quoted=false;
  if(text[i]===';'&&(i===0||text[i-1]==='\n')){
   quoted=true;const start=++i,end=text.indexOf('\n;',i);if(end<0)fail('Unterminated CIF semicolon text field.');
   value=text.slice(start,end);i=end+2;if(i<text.length&&!/\s/.test(text[i]))fail('Invalid CIF text-field terminator.');
  }else if(text[i]==="'"||text[i]==='"'){
   quoted=true;const q=text[i++],start=i;
   while(i<text.length&&!(text[i]===q&&(i+1===text.length||/\s/.test(text[i+1])))){if(text[i]==='\n')fail('Unterminated CIF quoted value.');i++;}
   if(i===text.length)fail('Unterminated CIF quoted value.');value=text.slice(start,i++);
  }else{const start=i;while(i<text.length&&!/\s/.test(text[i]))i++;value=text.slice(start,i);}
  tokens.push({value,quoted});if(tokens.length>250000)fail('CIF has too many values (limit 250,000).');
 }
 return tokens;
}
function blocks(text){
 const t=tokenize(text),out=[];let b,i=0;
 const control=x=>x&&!x.quoted&&/^(?:_|data_|loop_$|stop_$|save_|global_$)/i.test(x.value);
 const put=(key,values)=>{key=tag(key);if(b.has(key))fail(`Duplicate CIF tag ${key}.`);b.set(key,values);};
 while(i<t.length){const x=t[i++],v=x.value.toLowerCase();
  if(!x.quoted&&v.startsWith('data_')){b=new Map();b.block=x.value.slice(5);out.push(b);continue;}
  if(!b)fail('Expected a data_ block in the CIF.');
  if(!x.quoted&&v==='loop_'){
   const keys=[];while(i<t.length&&!t[i].quoted&&t[i].value.startsWith('_'))keys.push(t[i++].value);
   if(!keys.length)fail('CIF loop has no column names.');if(keys.length>256)fail('CIF loop exceeds 256 columns.');const values=[];
   while(i<t.length&&!control(t[i]))values.push(t[i++].value);
   if(!values.length||values.length%keys.length)fail('CIF loop row has missing values.');
   keys.forEach((k,j)=>put(k,values.filter((_,n)=>n%keys.length===j)));continue;
  }
  if(!x.quoted&&v.startsWith('_')){if(i===t.length||control(t[i]))fail(`Missing value for ${v}.`);put(v,[t[i++].value]);continue;}
  fail(`Unsupported CIF syntax near ${x.value.slice(0,60)}.`);
 }
 return out;
}
export function cellMatrix(cell){
 if(cell.length!==6||!cell.every(Number.isFinite)||cell.slice(0,3).some(x=>x<.5||x>100)||cell.slice(3).some(x=>x<=1||x>=179))fail('Cell requires lengths 0.5–100 Å and angles between 1° and 179°.');
 const [a,b,c]=cell,[ca,cb,cg]=cell.slice(3).map(x=>Math.cos(x*Math.PI/180)),sg=Math.sin(cell[5]*Math.PI/180);
 const cy=c*(ca-cb*cg)/sg,cz2=c*c-(c*cb)**2-cy*cy;
 if(cz2<=1e-10)fail('Unit-cell angles do not define a positive-volume cell.');
 return [[a,b*cg,c*cb],[0,b*sg,cy],[0,0,Math.sqrt(cz2)]];
}
export function symmetryOperation(s){
 const parts=s.toLowerCase().replace(/\s/g,'').split(',');if(parts.length!==3)fail(`Invalid symmetry operation: ${s}`);
 const rotation=[],translation=[];
 for(const p of parts){const row=[0,0,0];let shift=0;const terms=p.match(/[+-]?[^+-]+/g);
  if(!terms||terms.join('')!==p)fail(`Invalid symmetry operation: ${s}`);
  for(const term of terms){
   const v=term.match(/^([+-]?)([xyz])$/),n=term.match(/^([+-]?\d+)(?:\/(\d+))?$/);
   if(v)row['xyz'.indexOf(v[2])]+=v[1]==='-'?-1:1;
   else if(n&&(!n[2]||Number(n[2])>0))shift+=Number(n[1])/(n[2]?Number(n[2]):1);
   else fail(`Unsupported symmetry expression: ${s}`);
  }
  rotation.push(row);translation.push(mod(shift));
 }
 if(Math.abs(Math.abs(det(rotation))-1)>1e-9)fail('Symmetry operation must have determinant +1 or −1.');
 return {rotation,translation};
}
const opKey=o=>JSON.stringify([o.rotation,o.translation.map(x=>Math.round(mod(x)*1e6)%1000000)]);
function validateOperations(ops,cell){
 const keys=new Set(ops.map(opKey));if(keys.size!==ops.length)fail('Duplicate symmetry operations.');
 if(!keys.has(opKey(symmetryOperation('x,y,z'))))fail('Symmetry operations must include the identity x,y,z.');
 const a=cellMatrix(cell),cols=transpose(a),metric=cols.map(x=>cols.map(y=>dot(x,y)));
 for(const op of ops){const rcols=transpose(op.rotation);
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)if(Math.abs(dot(rcols[i],mv(metric,rcols[j]))-metric[i][j])>1e-3*Math.sqrt(metric[i][i]*metric[j][j]))fail('Symmetry operations do not match the unit-cell metric.');
  for(const other of ops){const product={rotation:op.rotation.map(r=>transpose(other.rotation).map(c=>dot(r,c))),translation:mv(op.rotation,other.translation).map((x,i)=>mod(x+op.translation[i]))};
   if(!keys.has(opKey(product)))fail('Incomplete symmetry operation list. Export all operations, including centering.');
  }
 }
}
function symmetry(b,table,cell){
 const get=(...ks)=>ks.map(k=>b.get(k)?.[0]).find(v=>v&&v!=='.'&&v!=='?');
 const hall=get('_space_group_name_hall','_symmetry_space_group_name_hall'),hm=get('_space_group_name_h-m_alt','_symmetry_space_group_name_h-m'),it=get('_space_group_it_number','_symmetry_int_tables_number');
 const explicit=b.get('_space_group_symop_operation_xyz')??b.get('_symmetry_equiv_pos_as_xyz');
 let matches=table.groups;
 if(hall)matches=matches.filter(g=>normalizeName(g.hall)===normalizeName(hall));
 else if(hm)matches=matches.filter(g=>[g.hm,g.name,g.short].some(s=>normalizeName(s)===normalizeName(hm)));
 else if(it)matches=matches.filter(g=>g.number===number(it,'space-group number'));
 else matches=[];
 if(it)matches=matches.filter(g=>g.number===number(it,'space-group number'));
 const unique=[...new Map(matches.map(g=>[g.operations.slice().sort().join(';'),g])).values()];
 let operationStrings,name;
 if(explicit){
  operationStrings=explicit;name=hm??hall??(it?`Space group ${it}`:'Explicit CIF symmetry');
  if(matches.length&&!matches.some(g=>g.operations.length===explicit.length))fail('Symmetry operation count conflicts with the declared space group.');
 }else{
  if(unique.length!==1)fail(unique.length?'Ambiguous space-group setting/origin. Supply explicit symmetry operations or an unambiguous Hall/extended H–M symbol.':'Missing or unrecognized symmetry. Supply explicit symmetry operations or an unambiguous space-group symbol.');
  operationStrings=unique[0].operations;name=unique[0].name;
 }
 if(operationStrings.length>192)fail('At most 192 symmetry operations are supported.');
 const ops=operationStrings.map(symmetryOperation);validateOperations(ops,cell);
 return {ops,name,source:explicit?'CIF operations':`${table.source} symmetry table`};
}
export function parseCif(text,table,{filename='uploaded.cif',hash=''}={}){
 if(new TextEncoder().encode(text).byteLength>MAX_CIF_BYTES)fail('CIF exceeds the 2 MiB limit.');
 const choices=blocks(text).filter(b=>b.has('_cell_length_a')&&b.has('_atom_site_fract_x'));
 if(choices.length!==1)fail(choices.length?'Multiple structures found. Export one structural data block per file.':'No crystal structure found. Cell parameters and fractional atom coordinates are required.');
 const b=choices[0],cell=['length_a','length_b','length_c','angle_alpha','angle_beta','angle_gamma'].map(k=>number(b.get('_cell_'+k)?.[0],k));
 const matrix=cellMatrix(cell),sym=symmetry(b,table,cell),xs=b.get('_atom_site_fract_x'),ys=b.get('_atom_site_fract_y'),zs=b.get('_atom_site_fract_z');
 const symbols=b.get('_atom_site_type_symbol')??b.get('_atom_site_label'),occ=b.get('_atom_site_occupancy');
 if(!ys||!zs||!symbols||[ys,zs,symbols,...(occ?[occ]:[])].some(v=>v.length!==xs.length))fail('Atom site columns must have matching fractional coordinates and element symbols.');
 if(xs.length>512)fail('At most 512 input atom sites are supported.');
 const sites=[];let duplicates=0;
 for(let i=0;i<xs.length;i++){
  const raw=symbols[i],match=raw.match(/^([A-Z][a-z]?)(?:\d.*|[+-].*)?$/),element=raw==='D'?'H':match?.[1],Z=elements.indexOf(element)+1;
  if(!Z)fail(`Unknown element ${raw}. Provide valid _atom_site_type_symbol values.`);
  const occupancy=occ?number(occ[i],`occupancy for ${raw}`):1;if(occupancy<0||occupancy>1)fail('Atom occupancies must be between 0 and 1.');if(!occupancy)continue;
  const p=[xs[i],ys[i],zs[i]].map(v=>number(v,`fractional coordinate for ${raw}`));
  const orbit=[];
  for(const op of sym.ops){const fractional=mv(op.rotation,p).map((x,j)=>mod(x+op.translation[j]));if(orbit.some(q=>near(q,fractional)))continue;orbit.push(fractional);
   const old=sites.find(s=>s.element===element&&near(s.fractional,fractional));
   if(old){if(Math.abs(old.occupancy-occupancy)>1e-6)fail('Overlapping symmetry-equivalent atom rows have conflicting occupancies.');duplicates++;continue;}
   const occupied=sites.filter(s=>near(s.fractional,fractional)).reduce((n,s)=>n+s.occupancy,0);
   if(occupied+occupancy>1.00001)fail('Overlapping atom species have a total occupancy greater than 1.');
   sites.push({element,Z,occupancy,fractional});if(sites.length>1024)fail('Expanded cell exceeds 1,024 atoms. Use a smaller unit cell.');
  }
 }
 if(!sites.length)fail('No occupied atom sites.');
 const cleanName=filename.split(/[\\/]/).pop().slice(0,160),warnings=[];
 if(!occ)warnings.push('Occupancy was not supplied; each atom site uses occupancy 1.');
 if(duplicates)warnings.push('Repeated symmetry-equivalent atom rows were deduplicated.');
 if([...b.keys()].some(k=>/modulation|jana|space_group_symop_magn|atom_site_moment|cell_wave_vector/.test(k)))fail('Modulated and magnetic CIF models are not supported. Export an ordinary crystallographic CIF.');
 return {id:'user-crystal',name:cleanName,zh:cleanName,spacegroup:sym.name,cell_A:cell,direct_columns_A:matrix,sites,
  source_file:cleanName,source_sha256:hash,source:'User-supplied CIF; parsed locally',license:'User-managed; no redistribution permission inferred',
  imported:true,parser:'Diffraction Studio CIF 1.x / 1',symmetry_source:sym.source,warnings,zones:[]};
}
export function buildZone(crystal,input){
 if(!Array.isArray(input)||input.length!==3||!input.every(n=>Number.isInteger(n)&&Math.abs(n)<=20)||input.every(n=>n===0))fail('Zone axis needs three integers −20…20, not all zero. Use three-index [u v w].');
 const gcd=(a,b)=>b?gcd(b,a%b):a,divisor=input.reduce((a,b)=>gcd(a,Math.abs(b)),0),uvw=input.map(x=>x/divisor);
 const cell=cellMatrix(crystal.cell_A),recip=transpose(inverse(cell)),z=unit(mv(cell,uvw)),ex=unit(cross(Math.abs(z[2])>.9?[0,1,0]:[0,0,1],z)),ey=cross(z,ex),angle=13*Math.PI/180;
 const u=ex.map((x,i)=>Math.cos(angle)*x-Math.sin(angle)*ey[i]),v=ex.map((x,i)=>Math.sin(angle)*x+Math.cos(angle)*ey[i]);
 // |h_i| = |a_i · g| <= |a_i| qmax, so this bound includes every reflection in range.
 const bounds=crystal.cell_A.slice(0,3).map(a=>Math.ceil(2*a));
 if(bounds.reduce((a,n)=>a*(2*n+1),1)>1500000)fail('Cell is too large for interactive reflection enumeration. Use a smaller cell.');
 const peaks=[],s0=crystal.sites.reduce((a,s)=>a+s.Z*s.occupancy,0);let work=0;
 for(let h=-bounds[0];h<=bounds[0];h++)for(let k=-bounds[1];k<=bounds[1];k++)for(let l=-bounds[2];l<=bounds[2];l++){
  if(h*uvw[0]+k*uvw[1]+l*uvw[2])continue;const hkl=[h,k,l],g=mv(recip,hkl),q=Math.hypot(...g);if(q>2+1e-12)continue;
  work+=crystal.sites.length;if(work>5000000)fail('Structure is too complex for interactive diffraction (5 million atom/reflection contributions).');
  let re=0,im=0;for(const s of crystal.sites){const phase=2*Math.PI*dot(hkl,s.fractional),f=s.Z*s.occupancy;re+=f*Math.cos(phase);im+=f*Math.sin(phase);}
  const weight=(re*re+im*im)/s0**2*Math.exp(-.36*q*q);if(weight<1e-8)continue;
  peaks.push({hkl,gx:dot(g,u),gy:dot(g,v),q,weight});if(peaks.length>2500)fail('Too many reflections for an interactive isolated-disk model. Use a smaller cell.');
 }
 if(!peaks.some(p=>p.q>0))fail('No non-direct reflections in this zone within 2 Å⁻¹. Choose another zone axis.');
 return {id:uvw.join(','),label:`[${uvw.join(' ')}]`,uvw,sample_basis:[u,v,z],reflections:peaks};
}
