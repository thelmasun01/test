"""Tiny disk-backed regression, independent of confidential source CIF access."""
import json,subprocess,tempfile,sys
from pathlib import Path
import h5py,numpy as np
ROOT=Path(__file__).resolve().parent.parent
with tempfile.TemporaryDirectory(prefix='diffraction-test-') as tmp:
    path=Path(tmp);settings=path/'settings.json'
    script="import {DEFAULTS} from './diffraction-studio/engine.mjs'; console.log(JSON.stringify({case_id:'case-regression',config:{...DEFAULTS,aperture:'4-ring',stop:true}}));"
    settings.write_bytes(subprocess.check_output(['node','--input-type=module','-e',script],cwd=ROOT))
    subprocess.run([sys.executable,str(ROOT/'diffraction-studio/local/export.py'),'--settings',str(settings),'--output',str(path/'out'),'--limit-frames','8','--verify'],check=True)
    with h5py.File(path/'out/private-answer/maps.h5') as h:
        expected=np.load(ROOT/'diffraction-studio/assets/petal_exx.npy')
        assert np.array_equal(h['epsilon_xx'][0,:8],expected[0,:8])
        assert np.all(h['epsilon_xy'][0,:8]==0)
        assert h['valid'][0,:8].all()
    truth=json.loads((path/'out/private-answer/truth.json').read_text())
    assert truth['config']['convergenceMrad']==1
    assert truth['sampling']['underResolved']
    assert 4.98<truth['sampling']['radiusPx']<4.99
    ai=path/'out/ai-input'
    assert set(p.name for p in ai.iterdir())=={'intensity.h5','calibration.json','candidates.json','task.txt'}
    calibration=json.loads((ai/'calibration.json').read_text())
    assert calibration['case_id']=='case-regression'
    for key in ['config','seed','aperture','origin','crystal','zone','field','sampling','convergenceMrad']:assert key not in calibration
print('HDF5 regression and package separation passed.')
