"""Tiny disk-backed regression, independent of confidential source CIF access."""
import json,subprocess,tempfile,sys
from pathlib import Path
import h5py,numpy as np
ROOT=Path(__file__).resolve().parent.parent
for mode,expected_angle in [('manual',1),('c2',2),('cif',1)]:
    with tempfile.TemporaryDirectory(prefix='diffraction-test-') as tmp:
        path=Path(tmp);settings_file=path/'settings.json'
        script="import fs from 'node:fs';import {parseCif,buildZone} from './diffraction-studio/cif.mjs';import {DEFAULTS} from './diffraction-studio/engine.mjs'; import {settings} from './diffraction-studio/export.mjs'; const c={...DEFAULTS,aperture:'4-ring',stop:true,...(process.argv[1]==='c2'?{convergenceMode:'c2',plateDiameter:40,c2Calibration:{referenceDiameterUm:20,referenceConvergenceMrad:1,voltageKV:200}}:{})};if(process.argv[1]==='cif'){const custom=parseCif(fs.readFileSync('tests/fixtures/nacl.cif','utf8'),JSON.parse(fs.readFileSync('diffraction-studio/assets/spacegroups.json')),{filename:'private.cif',hash:'a'.repeat(64)});custom.zones=[buildZone(custom,[1,1,0])];Object.assign(c,{customCrystal:custom,crystal:custom.id,zone:custom.zones[0].id});}console.log(JSON.stringify(settings(c,'case-regression')));"
        settings_file.write_bytes(subprocess.check_output(['node','--input-type=module','-e',script,mode],cwd=ROOT))
        subprocess.run([sys.executable,str(ROOT/'diffraction-studio/local/export.py'),'--settings',str(settings_file),'--output',str(path/'out'),'--limit-frames','8','--verify'],check=True)
        with h5py.File(path/'out/private-answer/maps.h5') as h:
            expected=np.load(ROOT/'diffraction-studio/assets/petal_exx.npy')
            assert np.array_equal(h['epsilon_xx'][0,:8],expected[0,:8])
            assert np.all(h['epsilon_xy'][0,:8]==0)
            assert h['valid'][0,:8].all()
        truth=json.loads((path/'out/private-answer/truth.json').read_text())
        assert truth['config']['convergenceMrad']==expected_angle
        assert truth['sampling']['convergenceMrad']==expected_angle
        if mode=='c2':assert truth['config']['c2Calibration']=={'referenceDiameterUm':20,'referenceConvergenceMrad':1,'voltageKV':200}
        assert truth['sampling']['underResolved']
        assert 4.98*expected_angle<truth['sampling']['radiusPx']<4.99*expected_angle
        ai=path/'out/ai-input'
        assert set(p.name for p in ai.iterdir())=={'intensity.h5','calibration.json','candidates.json','task.txt'}
        calibration=json.loads((ai/'calibration.json').read_text())
        if mode=='cif':
            assert len(truth['config']['customCrystal']['sites'])==8
            candidates=json.loads((ai/'candidates.json').read_text())
            assert len(candidates['candidates'])==4
            assert len(candidates['candidates'][-1]['sites'])==8
            assert 'private.cif' not in json.dumps(candidates)
            assert 'sample_basis' not in json.dumps(candidates)
        assert calibration['case_id']=='case-regression'
        for key in ['config','seed','aperture','origin','crystal','zone','field','sampling','convergenceMrad','c2Calibration','convergenceMode','plateDiameter']:assert key not in calibration
print('HDF5 regression and package separation passed.')
