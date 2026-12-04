import {DEFAULTS,S,N,VERSION,transmission,diskCenters,sampling,diskRadius,convergenceAngle,validate,crystalFor} from './engine.mjs';
import {MAX_CIF_BYTES} from './cif.mjs';
import {npy,save} from './pack.mjs';
import {saveSettings,localKit,streamExport} from './export.mjs';
const $=id=>document.getElementById(id),worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
let requestId=0,pending=new Map();
worker.onmessage=({data:m})=>{const p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p.reject(Error(m.error)):p.resolve(m.assets??m.result);};
worker.onerror=e=>{for(const p of pending.values())p.reject(Error(e.message));pending.clear();$('status').textContent=e.message;};
function request(data){return new Promise((resolve,reject)=>{const id=++requestId;pending.set(id,{resolve,reject});worker.postMessage({...data,id});});}
let assets,c={...DEFAULTS},x=64,y=32,cn=false,page='work',lastFrame,renderId=0,caseId='case-'+crypto.randomUUID().replaceAll('-','').slice(0,12),controller,busy=false;
try{cn=localStorage.getItem('ds-lang')==='zh';}catch{}
const tr=(en,zh)=>cn?zh:en,percent=v=>(v>=0?'+':'')+(v*100).toFixed(4)+'%';
let minIndex=0,maxIndex=0,previewInFlight=false,previewAgain=false;
let uploadedCrystal,cifBusy=false;
const apertureName=id=>id==='circular'?tr('Circular','圆孔'):tr(`${id} bullseye`,`${id.replace('-ring','')} 环牛眼`);
function zone(){return crystalFor(c,assets).zones.find(z=>z.id===c.zone);}
function show(p){page=p;for(const id of ['work','matrix','method'])$(id).hidden=id!==p;document.querySelectorAll('[data-page]').forEach(b=>{b.classList.toggle('active',b.dataset.page===p);b.setAttribute('aria-current',b.dataset.page===p?'page':'false');});labelize();sync();}
function labelize(){
 document.documentElement.lang=cn?'zh-CN':'en';document.querySelectorAll('[data-en]').forEach(e=>e.textContent=tr(e.dataset.en,e.dataset.cn));$('lang').textContent=cn?'English':'中文';
 const titles={work:['Explore the diffraction field.','探索应变场中的衍射。'],matrix:['A controlled comparison.','配对条件，受控比较。'],method:['A transparent benchmark.','方法清晰，结果可复现。']};
 const intros={work:['Choose a probe. Select a scan point. See how the reciprocal lattice responds.','选择探针与扫描点，观察倒易晶格的响应。'],matrix:['Four apertures. Two stopper states. One shared specimen.','四种光阑，两种挡束器状态，同一样品。'],method:['Scientific assumptions, exact inputs and reproducible exports.','科学假设、精确输入与可复现的数据导出。']};
 $('pageTitle').textContent=tr(...titles[page]);$('intro').textContent=tr(...intros[page]);
 for(const o of $('aperture').options)o.text=apertureName(o.value);
 const stream=!!window.showDirectoryPicker;
 $('dataDL').textContent=stream?tr('Choose folder · full NPY / 2 GiB','选择文件夹 · 完整 NPY / 2 GiB'):tr('Download full-cube HDF5 exporter','下载完整 HDF5 数据导出器');
 $('truthDL').textContent=stream?tr('Choose private folder · maps + CSV','选择私有文件夹 · 应变图 + CSV'):tr('Download private-answer HDF5 exporter','下载私有答案 HDF5 导出器');
 $('exporthelp').textContent=stream?tr('Choose a new case folder on your computer. Leave this tab open; cancellation discards the active file. For HDF5, use the local exporter below.','在电脑上选择文件夹。导出时保持此标签页打开；取消将丢弃当前文件。HDF5 格式请使用下方本地导出器。'):tr('This browser does not support incremental folder writes. Download the small exporter kit, unzip it, and run the commands in RUN.txt. It writes the full-resolution HDF5 cube to your chosen local destination.','此浏览器不支持增量文件夹写入。下载小型导出器工具包并解压，执行 RUN.txt 中的命令，即可将完整 HDF5 数据写入指定本地目录。');
 $('command').textContent='python local/export.py --settings settings.json\n  --output /path/to/new-case-folder --verify';
 if(assets)method();
}
function sync(){
 if(!assets)return;
 $('mat').replaceChildren(...assets.crystals.crystals.map(m=>new Option(m.imported?tr(`Uploaded · ${m.name}`,`已上传 · ${m.name}`):`${tr(m.name,m.zh)} · ${m.id}`,m.id)));$('mat').value=c.crystal;
 const m=assets.crystals.crystals.find(m=>m.id===c.crystal);$('zone').replaceChildren(...m.zones.map(z=>new Option(z.label,z.id)));$('zone').value=c.zone;
 $('cellInfo').textContent=`${m.spacegroup} · a=${m.cell_A[0].toFixed(5)} Å${m.id==='Ti'?` · c=${m.cell_A[2].toFixed(5)} Å`:''}`;
 $('customZoneControls').hidden=!m.imported;$('zone').disabled=!!m.imported;$('removeCif').hidden=!uploadedCrystal;$('cifDetails').hidden=!m.imported;
 if(m.imported){
  ['zoneU','zoneV','zoneW'].forEach((id,i)=>$(id).value=zone().uvw[i]);
  $('cellInfo').textContent=`${m.spacegroup} · a, b, c = ${m.cell_A.slice(0,3).map(v=>Number(v.toFixed(5))).join(', ')} Å · α, β, γ = ${m.cell_A.slice(3).map(v=>Number(v.toFixed(3))).join(', ')}°`;
  $('cifDetails').textContent=tr(`${m.sites.length} expanded atom sites. ${m.symmetry_source}. ${m.warnings.join(' ')}`,`对称展开后 ${m.sites.length} 个原子位点。${m.symmetry_source}。${m.warnings.join(' ')}`);
 }
 for(const [id,key] of [['aperture','aperture'],['noise','noise'],['seed','seed'],['pixelSize','pixelSize'],['voltage','voltageKV'],['diameter','plateDiameter']]){
  // Preserve in-progress decimals while typing numeric controls.
  if(document.activeElement!==$(id))$(id).value=c[key]??'';
 }$('stop').checked=c.stop;
 syncProbeControls();
 const old=$('reflection').value;$('reflection').replaceChildren(...zone().reflections.filter(p=>p.q>0&&p.gx>0&&p.q<.95).map(p=>new Option(`(${p.hkl.join(' ')})`,p.hkl.join(','))));
 if([...$('reflection').options].some(o=>o.value===old))$('reflection').value=old;
 syncCalibration();updateSampling();
 if(page==='work')render();if(page==='matrix')matrix();
}
function change(key,value){c={...c,[key]:value};caseId='case-'+crypto.randomUUID().replaceAll('-','').slice(0,12);sync();}
function syncCalibration(){
 const linked=c.convergenceMode==='c2',ref=c.c2Calibration;
 $('convergenceMode').value=c.convergenceMode;$('c2Controls').hidden=!linked;
 $('convergence').readOnly=linked;$('convergenceRange').hidden=linked;
 $('voltage').disabled=linked;$('voltageHelp').hidden=!linked;
 $('diameterLabel').textContent=linked?tr('Selected C2 aperture diameter · µm','当前 C2 光阑直径 · µm'):tr('Reference aperture diameter · µm (metadata only)','参考光阑直径 · µm（仅元数据）');
 const physical=tr('Outer diameter of a single opening or bullseye pattern in the C2 (second condenser) aperture, not the diameter of the entire aperture plate. ','C2（第二聚光镜）光阑上单个开孔或牛眼图案的外径，并非整片光阑片的直径。');
 $('diameterHelp').textContent=physical+(linked?tr('Changing this diameter updates the semiangle and diffraction disks using your reference measurement.','改变此直径将根据实测参考值更新会聚半角和衍射盘。'):tr('Metadata only in Manual mode; it does not change the diffraction pattern. Select Calibrated C2 aperture to link diameter and semiangle.','手动模式下仅记录元数据，不改变衍射图。选择 C2 光阑标定联动即可关联直径和会聚半角。'));
 for(const [id,key] of [['calibrationDiameter','referenceDiameterUm'],['calibrationAngle','referenceConvergenceMrad']])if(document.activeElement!==$(id))$(id).value=ref?.[key]??'';
 let angle;
 try{
  angle=convergenceAngle(c);
  if(linked){
   if(Number.isFinite(angle)&&angle>=.2&&angle<=5)c={...c,convergenceMrad:angle};
   $('calibrationResult').textContent=tr(`At ${ref.voltageKV} kV: ${ref.referenceConvergenceMrad} × ${c.plateDiameter} / ${ref.referenceDiameterUm} = ${Number(angle.toPrecision(6))} mrad (estimated).`,`在 ${ref.voltageKV} kV 下：${ref.referenceConvergenceMrad} × ${c.plateDiameter} / ${ref.referenceDiameterUm} = ${Number(angle.toPrecision(6))} mrad（估计值）。`);
  }
 }catch(e){$('calibrationResult').textContent=tr(e.message,'请输入大于零的参考直径及该能量下的实测会聚半角。');}
 if(linked||document.activeElement!==$('convergence'))$('convergence').value=Number.isFinite(angle)?Number(angle.toPrecision(10)):'';
 if(!linked)$('convergenceRange').value=c.convergenceMrad;
}
function bitmap(data){const canvas=document.createElement('canvas');canvas.width=N;canvas.height=N;const g=canvas.getContext('2d'),im=g.createImageData(N,N);const colors=[[8,20,26],[20,41,49],[38,67,72],[67,95,89],[137,124,85],[215,164,100],[255,222,162]];
 for(let i=0;i<data.length;i++){const v=Math.min(5.999,Math.log1p(data[i])/Math.log(5001)*6),k=Math.floor(v),t=v-k;for(let j=0;j<3;j++)im.data[4*i+j]=colors[k][j]*(1-t)+colors[k+1][j]*t;im.data[4*i+3]=255;}g.putImageData(im,0,0);return canvas;}
function paintPattern(canvas,result,overlay=false){const g=canvas.getContext('2d'),scale=canvas.width/N;g.imageSmoothingEnabled=false;g.drawImage(bitmap(result.data),0,0,canvas.width,canvas.height);if(overlay){g.strokeStyle='#70e0db';g.fillStyle='#9ff8ef';g.lineWidth=1.2;g.font=`${Math.max(9,canvas.width/55)}px monospace`;for(const p of result.coords){g.beginPath();g.arc((p.x+.5)*scale,(p.y+.5)*scale,(diskRadius(c)+1)*scale,0,2*Math.PI);g.stroke();g.fillText(p.hkl.join(' '),(p.x+diskRadius(c)+1)*scale,(p.y+.5)*scale);}}}
function updateSampling(){
 try{
 const info=sampling(c,zone(),assets.apertures.presets[c.aperture]);
 $('radiusValue').textContent=tr(`r = ${info.radiusPx.toFixed(2)} px`,`半径 ${info.radiusPx.toFixed(2)} px`);
 $('optics').textContent=tr(`Derived disk diameter: ${(info.radiusPx*2).toFixed(2)} pixels at ${c.voltageKV} kV.`,`推算衍射盘直径：${(info.radiusPx*2).toFixed(2)} 像素，${c.voltageKV} kV。`);
 const warning=$('resolutionWarning');warning.hidden=!info.underResolved;
 warning.textContent=info.underResolved?tr(
  `Under-resolved bullseye: narrowest ring ${info.minRingPx.toFixed(2)} px; supports ${info.supportPx.toFixed(2)} px. Both should be at least 2 px. This preview and exports retain the undersampling.`,
  `牛眼采样不足：最窄环宽 ${info.minRingPx.toFixed(2)} px，支撑宽 ${info.supportPx.toFixed(2)} px，建议均不小于 2 px。预览和导出均保留此采样限制。`):'';
 const feature=info.minRingPx===null?tr('Circular aperture · no rings.', '圆孔光阑，无环形结构。'):tr(
  `Ring width ${info.minRingPx.toFixed(2)} px · supports ${info.supportPx.toFixed(2)} px. ${info.underResolved?'Under-resolved.':'Features ≥2 px.'}`,
  `环宽 ${info.minRingPx.toFixed(2)} px · 支撑宽 ${info.supportPx.toFixed(2)} px。${info.underResolved?'采样不足。':'特征均 ≥2 px。'}`);
 $('sampling').classList.toggle('warning',info.underResolved||!info.isolated);
 $('sampling').textContent=feature+' '+tr(`Closest disks ${info.minSeparationPx.toFixed(1)} px.`,`最近盘距 ${info.minSeparationPx.toFixed(1)} px。`);
 return info;
 }catch{
  $('radiusValue').textContent='—';$('optics').textContent='';$('sampling').textContent='';
  $('resolutionWarning').hidden=true;$('resolutionWarning').textContent='';return null;
 }
}
async function render(){
 const id=++renderId;lastFrame=undefined;
 // Coalesce rapid slider edits: at most one preview request plus the newest selection.
 if(previewInFlight){previewAgain=true;return;}
 previewInFlight=true;$('pattern').setAttribute('aria-busy','true');
 try{
  validate(c,assets);
  const result=await request({type:'frame',config:{...c},x,y});
  if(id!==renderId)return;
  lastFrame=result;paintPattern($('pattern'),result,$('overlay').checked);
  $('status').textContent=result.saturated?tr(
   `${result.saturated} detector pixels clipped to uint16. Increase convergence or use finer detector sampling to spread the fixed dose.`,
   `${result.saturated} 个探测器像素达到 uint16 上限。请增大会聚角或减小倒易像素间距，以分散固定剂量。`):'';
  $('screenCase').textContent=`${c.customCrystal?.name??c.crystal} ${zone().label} / ${apertureName(c.aperture)}`;
  $('coordinate').textContent=`x ${x} · y ${y}`;
  $('scale').textContent=`${c.pixelSize.toFixed(3)} Å⁻¹/px`;
  $('peakCount').textContent=`${result.coords.length} `+tr('observable disks','个可观测衍射盘');
  $('probevalue').textContent=percent(result.eps);$('profileRow').textContent=`y = ${y}`;
  drawMap();drawProfile();drawMask();compare();updateSampling();
 }catch(e){
  if(id===renderId){$('status').textContent=e.message;$('pattern').getContext('2d').clearRect(0,0,768,768);$('peakCount').textContent='—';$('comparison').textContent='';$('screenCase').textContent=tr('No valid preview','暂无有效预览');}
 }finally{
  previewInFlight=false;
  if(previewAgain&&page==='work'){previewAgain=false;render();}
  else{$('pattern').setAttribute('aria-busy','false');previewAgain=false;}
 }
}
function drawMap(){const g=$('map').getContext('2d'),off=document.createElement('canvas');off.width=S;off.height=S;const ctx=off.getContext('2d'),im=ctx.createImageData(S,S);
 for(let yy=0;yy<S;yy++)for(let xx=0;xx<S;xx++){const e=assets.field[yy*S+xx],a=Math.abs(e)/.01,target=e<0?[38,95,159]:[198,76,75],i=((127-yy)*S+xx)*4;for(let k=0;k<3;k++)im.data[i+k]=[244,246,247][k]*(1-a)+target[k]*a;im.data[i+3]=255;}ctx.putImageData(im,0,0);g.imageSmoothingEnabled=false;g.drawImage(off,0,0,512,512);
 const px=(x+.5)*4,py=(127-y+.5)*4;g.strokeStyle='#18343c88';g.lineWidth=1;g.beginPath();g.moveTo(0,py);g.lineTo(512,py);g.moveTo(px,0);g.lineTo(px,512);g.stroke();g.strokeStyle='#fff';g.lineWidth=4;g.beginPath();g.arc(px,py,8,0,2*Math.PI);g.stroke();g.strokeStyle='#18343c';g.lineWidth=1.5;g.stroke();}
function drawProfile(){const canvas=$('profile'),g=canvas.getContext('2d'),W=canvas.width,H=canvas.height;g.clearRect(0,0,W,H);const xx=i=>42+i/127*(W-65),yy=e=>H/2-e/.01*(H/2-25);g.font='14px sans-serif';for(const v of [-.01,0,.01]){g.strokeStyle='#e3ecef';g.beginPath();g.moveTo(42,yy(v));g.lineTo(W-15,yy(v));g.stroke();g.fillStyle='#7d9098';g.fillText((v*100).toFixed(0),13,yy(v)+5);}g.strokeStyle='#18868a';g.lineWidth=2.4;g.beginPath();for(let i=0;i<128;i++)i?g.lineTo(xx(i),yy(assets.field[y*S+i])):g.moveTo(xx(i),yy(assets.field[y*S+i]));g.stroke();g.fillStyle='#0b777e';g.beginPath();g.arc(xx(x),yy(assets.field[y*S+x]),5,0,2*Math.PI);g.fill();}
function drawMask(){const g=$('mask').getContext('2d'),im=g.createImageData(256,256),preset=assets.apertures.presets[c.aperture];for(let y=0;y<256;y++)for(let x=0;x<256;x++){const t=transmission((x-127.5)/116,(y-127.5)/116,preset),i=(y*256+x)*4;im.data[i]=t?230:11;im.data[i+1]=t?243:24;im.data[i+2]=t?244:29;im.data[i+3]=255;}g.putImageData(im,0,0);$('maskName').textContent=apertureName(c.aperture);}
function compare(){const key=$('reflection').value,p=zone().reflections.find(p=>p.hkl.join(',')===key);if(!p)return;const z={reflections:[p]},blue=diskCenters(c,z,-.01)[0],red=diskCenters(c,z,.01)[0];$('comparison').innerHTML=`<div class="comparison-grid"><div><span>−1.00% · ${tr('blue','蓝色')}</span><b>x ${blue.x.toFixed(3)} px</b></div><div><span>+1.00% · ${tr('red','红色')}</span><b>x ${red.x.toFixed(3)} px</b></div></div><div class="shift">Δx = ${(red.x-blue.x).toFixed(3)} px · Δy = 0</div>`;}
async function matrix(){
 const id=++renderId;$('cases').replaceChildren();
 try{validate(c,assets);$('status').textContent='';}catch(e){$('status').textContent=e.message;return;}
 for(const aperture of Object.keys(assets.apertures.presets))for(const stop of [false,true]){
  const config={...c,aperture,stop},b=document.createElement('button');
  b.className='casecard';b.dataset.aperture=aperture;b.dataset.stop=String(stop);
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;
  const strong=document.createElement('strong'),small=document.createElement('small');
  strong.textContent=apertureName(aperture);small.textContent=stop?tr('Stopper inserted','挡束器插入'):tr('Stopper retracted','挡束器移出');
  b.append(canvas,strong,small);
  const info=sampling(config,zone(),assets.apertures.presets[aperture]);
  if(info.underResolved){const warn=document.createElement('span');warn.className='case-warning';warn.textContent=tr('Under-resolved rings / supports','环形或支撑结构采样不足');b.append(warn);}
  b.onclick=()=>{c=config;caseId='case-'+crypto.randomUUID().replaceAll('-','').slice(0,12);show('work');};
  $('cases').append(b);
  try{const result=await request({type:'frame',config,x,y});if(id!==renderId)return;paintPattern(canvas,result);}
  catch(e){small.textContent=e.message;}
 }
}
function method(){const cards=[
 [tr('Your own CIF','上传自己的 CIF'),tr('Upload one crystallographic CIF 1.x structure with all six cell parameters and fractional atom coordinates. Symmetry is expanded from the file operations or an unambiguous bundled Gemmi space-group setting. Ambiguous origins/settings are rejected. Mixed elements and partial occupancy are supported; atomic displacement parameters, magnetic and modulated structures are not modeled. The same heuristic kinematic intensity model applies. Uploaded data remain in this browser session; exports include the derived structure, but nothing is published automatically.','上传包含六个晶胞参数和原子分数坐标的单结构 CIF 1.x 文件。根据文件对称操作或内置 Gemmi 明确空间群设置展开原子；不明确的原点或设置会被拒绝。支持多元素和部分占位；不模拟原子位移参数、磁结构或调制结构。仍使用同一经验运动学强度模型。上传数据仅保留在本次浏览器会话；导出包含派生结构，不会自动发布。')],
 [tr('The exact supplied field','精确的原始应变场'),tr('The 128 × 128 float64 petal asset is used directly for the map, profile, frames and answer key. It ranges from −1% to +1%, with mean zero. Row y=0 is the bottom; x increases rightward. Enter x/y, move the sliders, or click the map to generate diffraction at that scan location; coordinates are scan indices, not calibrated nanometres. No zero-strain strip is assumed.','128 × 128 的 float64 花瓣数组直接用于应变图、剖面、衍射帧与答案。范围为 −1% 至 +1%，均值为零。y=0 在底部，x 向右。输入 x/y、移动滑块或点击应变图即可生成该点衍射；坐标是扫描索引，并非经标定的纳米位置。没有指定零应变条带。')],
 [tr('Local strain, fixed axes','局部应变，固定坐标'),tr('F = diag(1+εxx, 1) and g′ = F⁻ᵀg in the sample plane. εyy, tensor εxy and rotation are zero. The parent orientation is fixed at 13°; the petal azimuth never rotates the strain axis. Detector x is sample +x, detector y is sample −y. This is a prescribed local diffraction field, not a globally compatible displacement model.','样品平面采用 F = diag(1+εxx, 1)，g′ = F⁻ᵀg。εyy、张量 εxy 和旋转均为零。母晶取向固定为 13°，花瓣方位不会旋转应变轴。探测器 x 对应样品 +x，探测器 y 对应样品 −y。这是局部规定的衍射场，并非全局相容位移模型。')],
 [tr('Crystallographic references','晶体学参考'),tr('Gemmi expands the supplied CIF symmetry, occupancies and element symbols; ASE independently checks expanded sites and reciprocal metrics. Hexagonal directions [uvtw] convert to [u−t,v−t,w], so [10−10] is [210] and [11−20] is [110] after reduction. Reflections use three-index hkl.','Gemmi 展开原始 CIF 的对称性、占位率与元素；ASE 独立核对展开原子和倒易度量。六方晶向 [uvtw] 转为 [u−t,v−t,w]，因此 [10−10] 对应 [210]，[11−20] 约简为 [110]。反射使用三指数 hkl。')],
 [tr('Projected kinematic approximation','投影运动学近似'),tr('Reciprocal vectors and basis structure factors follow the framework of Ophus et al., Eqs. 1–4. Atomic weights here are explicitly heuristic: fZ(q)=Z exp(−0.18q²). This is not the Lobato/py4DSTEM intensity calculation, abTEM or multislice. The exact zone law selects projected reflections; thickness, dynamical scattering and Ewald excitation errors are omitted.','倒易矢量和基元结构因子采用 Ophus 等公式 1–4 的框架。原子权重明确为经验近似 fZ(q)=Z exp(−0.18q²)，不是 Lobato/py4DSTEM 强度计算，也不运行 abTEM 或 multislice。按精确晶带定律选择投影反射，不含厚度、动力学散射和 Ewald 激发误差。')],
 [tr('Fabricated aperture reconstruction','已制备光阑重建'),tr('2-, 3-, and 4-ring masks are estimated from Zeltmann Fig. 5, 40 µm examples. The centers and four aligned cardinal supports are opaque. Open radial bands are [(2j+1)/(2n),(2j+2)/(2n)], j=0…n−1. Full support width is estimated as 0.13R (uncertainty roughly 0.02R). No verified author CAD was located. Diameter is the outer size of one opening or bullseye pattern in the C2 aperture, not the whole plate. Manual mode records this size as metadata. Calibrated C2 mode uses your measured reference: α = αref × D / Dref. It assumes unchanged beam energy, lens settings and probe mode, full illumination, and no other limiting aperture. The estimate scales disk size; normalized ring geometry and total transmitted dose remain fixed.','2、3、4 环掩膜根据 Zeltmann 图 5 的 40 µm 示例估计。中心及四个对齐的轴向支撑不透射。开放径向带为 [(2j+1)/(2n),(2j+2)/(2n)]，j=0…n−1。支撑全宽估计 0.13R（不确定性约 0.02R）。未找到经验证的作者 CAD。直径指 C2 光阑上单个开孔或牛眼图案的外径，不是整片光阑片。手动模式仅记录尺寸；C2 标定模式根据实测参考值使用 α = α参考 × D / D参考。前提为束流能量、透镜设置和探针模式不变，光阑被充分照亮且无其他截束光阑。该估计缩放衍射盘，归一化环形几何和总透射剂量保持固定。')],
 [tr('Sampling, dose and noise','采样、剂量与噪声'),tr('A uniform incident wave gives a binary intensity template for each isolated disk. A 32× area-integrated mask preserves subpixel centers. The default convergence semiangle is 1 mrad, giving a 4.98 px radius at 200 kV and 0.008 Å⁻¹/px. Radius is α/(1000λΔq). Bullseye rings and supports below 2 pixels trigger a sampling warning; supersampling cannot recover unresolved final-pixel features. The warning uses the selected aperture geometry. Each disk is normalized to 800,000 × relative structure intensity counts before detector cropping and the fixed stopper. Background is 1.8 counts (0.2 behind the stopper). Noise uses four uniform variates with variance multiplier² × mean, an explicit counting-noise approximation. Exports are linear uint16; log scaling is display only.','均匀入射波下，各分离衍射盘采用二值强度模板。32 倍面积积分保留亚像素中心。默认会聚半角为 1 mrad，在 200 kV 和 0.008 Å⁻¹/px 下半径为 4.98 px。半径为 α/(1000λΔq)。根据所选光阑几何，当环或支撑宽度低于 2 像素时提示采样不足；超采样无法恢复最终像素中未分辨的特征。探测器截取及固定挡束器作用前，每个盘归一化为 800,000 × 相对结构强度计数。背景为 1.8，遮挡后为 0.2。噪声为四个均匀变量之和，方差为倍数² × 均值，是计数噪声近似。导出为线性 uint16，仅显示用对数。')],
 [tr('Visibility and blind evaluation','可见性与盲测'),tr('Observable non-direct disks retain at least 80% of their area in the detector and outside the stopper, with expected integrated counts ≥100. Valid scans have two non-collinear visible reciprocal vectors. Only the AI input folder is supplied to a model. Settings and private answers remain isolated. This public flower is a reproducible development/demo case; fresh withheld cases require independent private fields/parameters and isolated model runs.','可观测的非直射盘要求至少 80% 面积在探测器内且未遮挡，期望总计数 ≥100。有效扫描点需有两个不共线可见倒易矢量。模型仅接收 AI 输入目录，设计参数与私有答案隔离。公开花瓣是可复现开发演示；新保留测试需独立私有应变场、参数和隔离模型运行。')],
 [tr('Sources & attribution','来源与致谢'),`<a href="https://doi.org/10.1017/S1431927622000101">Ophus et al., Microscopy and Microanalysis (2022)</a><br><a href="${assets.apertures.source}">Zeltmann et al., Ultramicroscopy (2020), §3.4 / Fig. 5</a><br><a href="https://materialsproject.org">Materials Project</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a><br>${assets.crystals.crystals.filter(m=>!m.imported).map(m=>`<a href="${m.url}">${m.record} · ${m.id}</a>`).join(' / ')}<br>${tr('Derived cells and reflections from user-supplied MP CIFs; expanded and transformed here.','从用户提供的 MP CIF 派生晶胞和反射，经对称展开及坐标变换。')}`]
 ];$('methodtext').innerHTML=`<h2 class="method-title">${tr('Designed to be inspected.','让每一步都可检查。')}</h2><div class="methodgrid">${cards.map(([h,p])=>`<article><h3>${h}</h3><p>${p}</p></article>`).join('')}</div>`;}
function selectCrystal(crystal){
 cifMessage('');
 const {customCrystal,...rest}=c;c={...rest,crystal:crystal.id,zone:crystal.zones[0].id,...(crystal.imported?{customCrystal:crystal}:{})};
 caseId='case-'+crypto.randomUUID().replaceAll('-','').slice(0,12);sync();
}
function setCifBusy(value){
 cifBusy=value;for(const id of ['uploadCif','removeCif','applyZone','mat','reset','export'])$(id).disabled=value;
 $('customZoneControls').setAttribute('aria-busy',String(value));
}
function cifMessage(message,error=false){$('cifStatus').textContent=message;$('cifStatus').classList.toggle('error',error);}
$('uploadCif').onclick=()=>{if(!cifBusy)$('cifFile').click();};
$('cifFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file||cifBusy)return;
 setCifBusy(true);cifMessage(tr('Reading crystal structure…','正在读取晶体结构…'));
 try{
  if(!/\.cif$/i.test(file.name))throw Error(tr('Choose a .cif file.','请选择 .cif 文件。'));
  if(file.size>MAX_CIF_BYTES)throw Error(tr('CIF exceeds the 2 MiB limit.','CIF 超过 2 MiB 大小上限。'));
  const bytes=await file.arrayBuffer(),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
  const crystal=await request({type:'importCif',text:new TextDecoder('utf-8',{fatal:true}).decode(bytes),filename:file.name,hash});
  uploadedCrystal=crystal;assets.crystals.crystals=assets.crystals.crystals.filter(m=>!m.imported).concat(crystal);
  selectCrystal(crystal);cifMessage(tr(`Loaded ${file.name}. You can now change the zone axis.`,`已载入 ${file.name}。现在可以修改晶带轴。`));
 }catch(error){cifMessage(tr('CIF not loaded: ','CIF 未载入：')+error.message,true);}
 finally{setCifBusy(false);}
};
$('applyZone').onclick=async()=>{
 if(cifBusy||!c.customCrystal)return;setCifBusy(true);
 try{
  const uvw=['zoneU','zoneV','zoneW'].map(id=>$(id).value===''?NaN:Number($(id).value));
  const next=await request({type:'customZone',crystal:uploadedCrystal,uvw});
  uploadedCrystal={...uploadedCrystal,zones:[next]};assets.crystals.crystals=assets.crystals.crystals.filter(m=>!m.imported).concat(uploadedCrystal);
  selectCrystal(uploadedCrystal);cifMessage(tr(`Applied zone ${next.label}.`,`已应用晶带轴 ${next.label}。`));
 }catch(error){cifMessage(tr('Zone unchanged: ','晶带轴未更改：')+error.message,true);}
 finally{setCifBusy(false);}
};
$('removeCif').onclick=()=>{
 if(cifBusy)return;const active=!!c.customCrystal;assets.crystals.crystals=assets.crystals.crystals.filter(m=>!m.imported);uploadedCrystal=undefined;
 if(active)selectCrystal(assets.crystals.crystals[0]);else sync();cifMessage(tr('Uploaded structure removed from this session.','已从本次会话移除上传结构。'));
};
for(const b of document.querySelectorAll('[data-page]'))b.onclick=()=>show(b.dataset.page);
$('lang').onclick=()=>{cn=!cn;try{localStorage.setItem('ds-lang',cn?'zh':'en');}catch{}show(page);};
$('mat').onchange=e=>selectCrystal(assets.crystals.crystals.find(m=>m.id===e.target.value));
for(const [id,key,cast] of [['zone','zone',String],['aperture','aperture',String],['noise','noise',Number],['seed','seed',Number],['pixelSize','pixelSize',Number],['voltage','voltageKV',Number]])$(id).onchange=e=>change(key,cast(e.target.value));
$('convergenceMode').onchange=e=>{
 if(e.target.value==='c2'&&c.c2Calibration?.voltageKV!==c.voltageKV)c={...c,c2Calibration:{referenceDiameterUm:null,referenceConvergenceMrad:null,voltageKV:c.voltageKV}};
 change('convergenceMode',e.target.value);
};
$('diameter').oninput=e=>change('plateDiameter',e.target.value===''?null:Number(e.target.value));
for(const [id,key] of [['calibrationDiameter','referenceDiameterUm'],['calibrationAngle','referenceConvergenceMrad']])$(id).oninput=e=>change('c2Calibration',{...c.c2Calibration,[key]:e.target.value===''?null:Number(e.target.value),voltageKV:c.voltageKV});
$('stop').onchange=e=>change('stop',e.target.checked);$('overlay').onchange=render;$('reflection').onchange=compare;
function syncProbeControls(){
 $('scanX').value=x;$('scanY').value=y;$('scanXRange').value=x;$('scanYRange').value=y;
 $('scanXValue').textContent=x;$('scanYValue').textContent=y;
}
function probe(xx,yy){
 if(!Number.isFinite(xx)||!Number.isFinite(yy))return;
 x=Math.max(0,Math.min(127,Math.round(xx)));y=Math.max(0,Math.min(127,Math.round(yy)));
 syncProbeControls();render();
}
$('map').onclick=e=>{const r=e.target.getBoundingClientRect();probe(Math.floor((e.clientX-r.left)/r.width*S),127-Math.floor((e.clientY-r.top)/r.height*S));};
$('map').onkeydown=e=>{const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];if(step){e.preventDefault();probe(x+step[0],y+step[1]);}};
for(const id of ['scanX','scanXRange'])$(id).oninput=e=>{if(e.target.value!=='')probe(Number(e.target.value),y);};
for(const id of ['scanY','scanYRange'])$(id).oninput=e=>{if(e.target.value!=='')probe(x,Number(e.target.value));};
for(const id of ['convergence','convergenceRange'])$(id).oninput=e=>{if(c.convergenceMode==='manual')change('convergenceMrad',e.target.value===''?null:Number(e.target.value));};
$('blue').onclick=()=>probe(minIndex%S,Math.floor(minIndex/S));$('red').onclick=()=>probe(maxIndex%S,Math.floor(maxIndex/S));
$('reset').onclick=()=>{c={...DEFAULTS};x=64;y=32;$('overlay').checked=false;caseId='case-'+crypto.randomUUID().replaceAll('-','').slice(0,12);sync();};
$('export').onclick=()=>{try{validate(c,assets);}catch(e){$('status').textContent=e.message;return;}$('progress').textContent='';$('exportWarning').textContent=$('resolutionWarning').textContent;$('exportWarning').hidden=$('resolutionWarning').hidden;$('modal').showModal();};$('close').onclick=()=>{if(!busy)$('modal').close();};$('modal').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('confDL').onclick=()=>saveSettings(c,caseId);$('kitDL').onclick=()=>runKit('both');
$('frameDL').onclick=()=>{if(lastFrame)save(new Blob([npy(lastFrame.data,[N,N],'<u2')]),`${caseId}-frame-${y}-${x}.npy`);};
function lock(value){busy=value;for(const b of $('modal').querySelectorAll('button'))if(b.id!=='cancel')b.disabled=value;$('cancel').hidden=!value;$('progressbar').hidden=!value;}
async function runKit(mode){try{validate(c,assets);await localKit(c,caseId,mode);$('progress').textContent=tr('Exporter downloaded. Follow RUN.txt to generate the full dataset.','导出器已下载。请按 RUN.txt 生成完整数据。');}catch(e){$('progress').textContent=e.message;}}
async function exportCase(mode){if(!window.showDirectoryPicker){await runKit(mode);return;}if(busy)return;controller=new AbortController();lock(true);$('progressbar').value=0;try{validate(c,assets);const name=await streamExport(mode,{...c},caseId,assets,request,n=>{$('progressbar').value=n;$('progress').textContent=`${n} / 16384 · ${(n/16384*100).toFixed(1)}%`;},controller.signal);$('progress').textContent=tr('Saved in selected folder: ','已保存至所选文件夹：')+name;}catch(e){$('progress').textContent=e.name==='AbortError'?tr('Export cancelled. No complete dataset was created.','导出已取消，没有生成完整数据。'):e.message;}finally{lock(false);}}
$('dataDL').onclick=()=>exportCase('input');$('truthDL').onclick=()=>exportCase('truth');$('cancel').onclick=()=>controller?.abort();
try{assets=await request({type:'init'});for(let i=0;i<assets.field.length;i++){if(assets.field[i]<assets.field[minIndex])minIndex=i;if(assets.field[i]>assets.field[maxIndex])maxIndex=i;}$('status').textContent='';show('work');}catch(e){$('status').textContent=e.message;}
