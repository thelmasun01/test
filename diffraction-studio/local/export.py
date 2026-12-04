"""Bounded-memory HDF5 export driven by the EXACT JavaScript preview engine.
Ctrl-C cancels. Partial files remain clearly named and are never reported complete.
"""
import argparse,csv,hashlib,json,os,shutil,struct,subprocess,sys,uuid
from pathlib import Path
import h5py
import numpy as np
ROOT=Path(__file__).resolve().parent.parent

def exact(stream,n):
    chunks=[]
    while n:
        b=stream.read(n)
        if not b:raise RuntimeError('Frame engine ended unexpectedly')
        chunks.append(b);n-=len(b)
    return b''.join(chunks)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--settings',type=Path,required=True);p.add_argument('--output',type=Path,required=True)
    p.add_argument('--mode',choices=['both','input','truth'],default='both')
    p.add_argument('--limit-frames',type=int,help='Regression-only partial dataset; never a full benchmark')
    p.add_argument('--verify',action='store_true',help='Reopen and compare scattered frames with the shared engine')
    a=p.parse_args();settings=json.loads(a.settings.read_text())
    case_id=settings.get('case_id') or 'case-'+uuid.uuid4().hex[:12]
    if not case_id.startswith('case-') or not all(c.isalnum() or c=='-' for c in case_id):raise ValueError('Invalid neutral case ID')
    count=a.limit_frames or 16384
    if not 1<=count<=16384:raise ValueError('Frame count must be 1–16384')
    if not shutil.which('node'):raise RuntimeError('Install Node.js 20 or later')
    meta=json.loads(subprocess.check_output(['node',str(ROOT/'local/metadata.mjs'),str(a.settings),case_id]))
    if meta['sampling']['underResolved']:
        print('Warning: bullseye rings/supports are below 2 detector pixels; exports preserve this undersampling.',flush=True)
    if shutil.disk_usage(a.output.parent.resolve()).free < (2300000000 if count==16384 and a.mode!='truth' else 100000000):raise RuntimeError('Insufficient free disk space')
    a.output.mkdir(parents=True,exist_ok=False)
    ai=a.output/'ai-input';truth=a.output/'private-answer'
    handles=[];proc=None
    try:
        if a.mode!='truth':
            ai.mkdir();ih=h5py.File(ai/'intensity.partial.h5','w');handles.append(ih)
            shape=(128,128,256,256) if count==16384 else (count,256,256)
            ds=ih.create_dataset('intensity',shape,dtype='<u2',chunks=(1,1,256,256) if count==16384 else (1,256,256),compression='lzf')
            ih.attrs['case_id']=case_id;ih.attrs['complete']=False;ih.attrs['axes']=json.dumps(meta['calibration']['array_order'] if count==16384 else ['frame','detector_y','detector_x'])
            cal=meta['calibration'];cal['shape']=list(shape)
            if count!=16384:cal['regression_only']=True;cal['scan_indices_yx']=[[i//128,i%128] for i in range(count)]
            for name,obj in [('calibration.json',cal),('candidates.json',meta['candidates'])]:(ai/name).write_text(json.dumps(obj,indent=2))
            (ai/'task.txt').write_text(meta['task'])
        if a.mode!='input':
            truth.mkdir();th=h5py.File(truth/'maps.partial.h5','w');handles.append(th)
            maps={k:th.create_dataset(k,(128,128),dtype='u1' if k=='valid' else '<f8',fillvalue=0 if k=='valid' else np.nan) for k in ['epsilon_xx','epsilon_yy','epsilon_xy','rotation_rad','valid']}
            th.create_dataset('stopper_mask',data=np.array(meta['stopper'],dtype='u1').reshape(256,256));th.attrs['case_id']=case_id;th.attrs['complete']=False;th.attrs['scan_y']='up; row 0 is bottom';th.attrs['strain_units']='dimensionless tensor';th.attrs['rotation_units']='radians counterclockwise'
            csvfile=open(truth/'peaks.partial.csv','w',newline='');handles.append(csvfile);writer=csv.writer(csvfile);writer.writerow(['scan_y','scan_x','detector_y_px','detector_x_px','h','k','l','visible_fraction'])
            (truth/'truth.json').write_text(json.dumps({'case_id':case_id,'config':meta['config'],'sampling':meta['sampling'],'origin_px':meta['config']['origin'],'reference':'unstrained parent lattice','visibility':meta['calibration']['visibility'],'provenance':meta['provenance'],'engine_sha256':hashlib.sha256((ROOT/'engine.mjs').read_bytes()).hexdigest(),'regression_only':count!=16384},indent=2))
        indices=list(range(count))
        proc=subprocess.Popen(['node',str(ROOT/'local/frames.mjs'),str(a.settings),json.dumps(indices)],stdout=subprocess.PIPE)
        for i in range(count):
            n=struct.unpack('<I',exact(proc.stdout,4))[0];m=json.loads(exact(proc.stdout,n));frame=np.frombuffer(exact(proc.stdout,131072),dtype='<u2').reshape(256,256)
            assert m['index']==i
            y,x=m['y'],m['x']
            if a.mode!='truth':
                if count==16384:ds[y,x]=frame
                else:ds[i]=frame
            # Regression layout uses a linear frame axis.
            if a.mode!='input':
                maps['epsilon_xx'][y,x]=m['eps'];maps['epsilon_yy'][y,x]=0;maps['epsilon_xy'][y,x]=0;maps['rotation_rad'][y,x]=0;maps['valid'][y,x]=m['valid']
                for q in m['coords']:writer.writerow([y,x,q['y'],q['x'],*q['hkl'],q['visibleFraction']])
            if (i+1)%128==0 or i+1==count:print(f'{i+1}/{count} frames ({(i+1)/count:.1%})',flush=True)
        if proc.wait()!=0:raise RuntimeError('Frame engine failed')
        for h in handles:
            if isinstance(h,h5py.File):h.attrs['complete']=True
            h.close()
        handles=[]
        if a.mode!='truth':(ai/'intensity.partial.h5').rename(ai/'intensity.h5')
        if a.mode!='input':
            (truth/'maps.partial.h5').rename(truth/'maps.h5');(truth/'peaks.partial.csv').rename(truth/'peaks.csv')
        if a.verify and a.mode!='truth':verify(ai/'intensity.h5',a.settings,count)
        (a.output/'COMPLETE.json').write_text(json.dumps({'case_id':case_id,'frames':count,'full_resolution':count==16384,'verified':bool(a.verify and a.mode!='truth')}))
        print(f'Complete: {a.output.resolve()}\nShare only ai-input. Keep private-answer and design settings isolated.')
    except BaseException:
        if proc and proc.poll() is None:proc.terminate();proc.wait()
        for h in handles:h.close()
        print('Export incomplete; partial files retained for inspection.',file=sys.stderr);raise

def verify(path,settings,count):
    indices=sorted({0,min(127,count-1),min(32*128+64,count-1),min(95*128+64,count-1),min(127*128,count-1),count-1})
    proc=subprocess.Popen(['node',str(ROOT/'local/frames.mjs'),str(settings),json.dumps(indices)],stdout=subprocess.PIPE)
    with h5py.File(path,'r') as h:
        assert h.attrs['complete'] and h['intensity'].dtype==np.dtype('<u2')
        assert h['intensity'].shape==((128,128,256,256) if count==16384 else (count,256,256))
        for i in indices:
            n=struct.unpack('<I',exact(proc.stdout,4))[0];m=json.loads(exact(proc.stdout,n));expected=np.frombuffer(exact(proc.stdout,131072),dtype='<u2').reshape(256,256)
            actual=h['intensity'][i//128,i%128] if count==16384 else h['intensity'][i]
            assert np.array_equal(actual,expected),f'Parity failed at {i}'
    assert proc.wait()==0;print(f'Verified {len(indices)} scattered frames, shape, dtype and completion metadata.')
if __name__=='__main__':main()
