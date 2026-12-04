"""Compare browser CIF import with independent Gemmi cells, sites and d-spacings."""
import json, subprocess
from pathlib import Path
import gemmi
import numpy as np

root=Path(__file__).resolve().parents[1]
script="""
import fs from 'node:fs';import {parseCif,buildZone} from './diffraction-studio/cif.mjs';
const text=fs.readFileSync(0,'utf8'),table=JSON.parse(fs.readFileSync('diffraction-studio/assets/spacegroups.json'));
const c=parseCif(text,table);c.zones=[buildZone(c,[0,0,1]),buildZone(c,[1,1,0])];console.log(JSON.stringify(c));
"""
texts=[p.read_text() for p in (root/'tests/fixtures').glob('*.cif')]
for cell,group,element,position in [
    ((2.86,2.86,2.86,90,90,90),'I m -3 m','Fe',(0,0,0)),
    ((2.95,2.95,4.68,90,90,120),'P 63/m m c','Ti',(1/3,2/3,1/4)),
    ((5.43,5.43,5.43,90,90,90),'F d -3 m:1','Si',(0,0,0)),
    ((4.0,5.0,6.0,90,104,90),'P 1 21/c 1','C',(.13,.21,.32)),
]:
    s=gemmi.SmallStructure();s.name='synthetic';s.cell=gemmi.UnitCell(*cell);s.spacegroup_hm=group
    site=gemmi.SmallStructure.Site();site.label=element+'1';site.element=gemmi.Element(element);site.fract=gemmi.Fractional(*position);site.occ=1;s.add_site(site)
    texts.append(s.make_cif_block().as_string())
for text in texts:
    c=json.loads(subprocess.check_output(['node','--input-type=module','-e',script],input=text.encode(),cwd=root))
    ref=gemmi.make_small_structure_from_block(gemmi.cif.read_string(text).sole_block())
    assert np.allclose(c['direct_columns_A'],np.array(ref.cell.orth.mat),atol=1e-10)
    sites=ref.get_all_unit_cell_sites();assert len(c['sites'])==len(sites),(c['spacegroup'],len(c['sites']),len(sites))
    for site in c['sites']:
        assert any(s.element.name==site['element'] and abs(s.occ-site['occupancy'])<1e-8 and np.linalg.norm((np.array(site['fractional'])-np.array([s.fract.x,s.fract.y,s.fract.z])+.5)%1-.5)<1e-5 for s in sites)
    for zone in c['zones']:
        for p in zone['reflections']:
            if p['q']:assert abs(1/p['q']-ref.cell.calculate_d(p['hkl']))<1e-9
    print(c['spacegroup'],len(sites),'sites; cells and reciprocal metrics match Gemmi')
