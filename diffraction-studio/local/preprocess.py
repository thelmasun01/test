"""Read-only CIF validation and compact reference generation. No input files are changed."""
import argparse, hashlib, json, itertools
from pathlib import Path
import numpy as np
import gemmi
from ase.io import read

ZONES = {'Al': [('001',[0,0,1]),('111',[1,1,1]),('110',[1,1,0])],
         'Fe': [('001',[0,0,1]),('011',[0,1,1]),('111',[1,1,1])],
         'Ti': [('0001',[0,0,1]),('10−10',[2,1,0])]}

def crystal(path):
    block = gemmi.cif.read(str(path)).sole_block()
    s = gemmi.make_small_structure_from_block(block)
    if not s.spacegroup or not s.sites: raise ValueError(f'Unresolved structure: {path.name}')
    cell = np.array(s.cell.orth.mat)
    sites = []
    for a in s.get_all_unit_cell_sites():
        pos = np.mod(np.array([a.fract.x,a.fract.y,a.fract.z]),1)
        if a.element.atomic_number == 0 or not 0 < a.occ <= 1: raise ValueError('Invalid element/occupancy')
        if not any(a.element.name == b['element'] and np.linalg.norm((pos-np.array(b['fractional'])+.5)%1-.5)<1e-6 for b in sites):
            sites.append({'element':a.element.name,'Z':a.element.atomic_number,'occupancy':a.occ,'fractional':pos.tolist()})
    element = sites[0]['element']
    if element not in ZONES or any(a['element']!=element for a in sites): raise ValueError('Supply explicit zone choices for this structure')
    independent = read(str(path),format='cif')
    assert len(sites)==len(independent), 'ASE/Gemmi site count mismatch'
    assert np.allclose(cell.T@cell,independent.cell.array@independent.cell.array.T,atol=1e-7)
    for a in sites:
        assert any(np.linalg.norm((np.array(a['fractional'])-b+.5)%1-.5)<1e-6 for b in independent.get_scaled_positions())
    recip=np.linalg.inv(cell).T
    out={'id':element,'name':{'Al':'Aluminum','Fe':'Iron','Ti':'Titanium'}[element],
         'zh':{'Al':'铝','Fe':'铁','Ti':'钛'}[element], 'spacegroup':s.spacegroup.hm,
         'cell_A':list(s.cell.parameters),'direct_columns_A':cell.tolist(),'sites':sites,
         'source_file':path.name,'source_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),
         'record':{'Al':'mp-134','Fe':'mp-13','Ti':'mp-46'}[element],
         'source':'Materials Project (source confirmation required before public distribution)',
         'zones':[]}
    for label,uvw in ZONES[element]:
        z=cell@uvw;z/=np.linalg.norm(z)
        ex=np.cross([0,1,0] if abs(z[2])>.9 else [0,0,1],z);ex/=np.linalg.norm(ex)
        ey=np.cross(z,ex)
        # Fixed parent orientation, BEFORE applying strain along sample x.
        angle=np.deg2rad(13);u=np.cos(angle)*ex-np.sin(angle)*ey;v=np.sin(angle)*ex+np.cos(angle)*ey
        peaks=[]
        for hkl in itertools.product(range(-10,11),repeat=3):
            if np.dot(hkl,uvw):continue
            g=recip@hkl;q=np.linalg.norm(g)
            if q>2:continue
            sf=sum(a['occupancy']*a['Z']*np.exp(-.18*q*q)*np.exp(-2j*np.pi*np.dot(hkl,a['fractional'])) for a in sites)/s.cell.volume
            s0=sum(a['occupancy']*a['Z'] for a in sites)/s.cell.volume
            weight=float(abs(sf/s0)**2)
            if weight<1e-8:continue
            if q:
                # Independent ASE reciprocal metric and Gemmi d-spacing.
                ase_q=np.array(hkl)@independent.cell.reciprocal().array
                assert np.isclose(1/q,s.cell.calculate_d(hkl),atol=1e-9)
                assert np.isclose(q,np.linalg.norm(ase_q),atol=1e-9)
            peaks.append({'hkl':list(hkl),'gx':float(g@u),'gy':float(g@v),'q':float(q),'weight':weight})
        out['zones'].append({'id':label,'label':'['+label+']','uvw':uvw,'sample_basis':[u.tolist(),v.tolist(),z.tolist()], 'reflections':peaks})
    return out

def main():
    p=argparse.ArgumentParser();p.add_argument('--cif-dir',type=Path,required=True);p.add_argument('--out',type=Path,required=True);p.add_argument('--source-confirmed',action='store_true');a=p.parse_args()
    paths=sorted(a.cif_dir.glob('*.cif'))
    if len(paths)!=3:raise ValueError(f'Expected exactly 3 CIFs, found {len(paths)}')
    crystals=[crystal(f) for f in paths]
    if {c['id'] for c in crystals}!={'Al','Fe','Ti'}:raise ValueError('Unexpected phases')
    if a.source_confirmed:
        for c in crystals:c['source']='Materials Project; user-confirmed source';c['license']='CC BY 4.0';c['url']='https://materialsproject.org/materials/'+c['record']
    result={'schema':1,'reader':'gemmi '+gemmi.__version__,'independent_validation':'ASE '+__import__('ase').__version__,
            'intensity_model':'Heuristic f_Z(q)=Z exp(-0.18 q²); |sum occupancy f exp(-2πi hkl.r)/V|² normalized to F000. Not Lobato or the full Ophus/py4DSTEM intensity calculation.',
            'hexagonal_directions':'[uvtw] -> [U V W]=[u-t,v-t,w]; [10−10] -> [210], [11−20] -> [330] reduced to [110]. Reflections use three-index hkl.',
            'crystals':crystals}
    a.out.parent.mkdir(parents=True,exist_ok=True);a.out.write_text(json.dumps(result,indent=2)+'\n')
    for c in crystals:print(c['source_file'],len(c['sites']),'sites',c['source_sha256'])
if __name__=='__main__':main()
