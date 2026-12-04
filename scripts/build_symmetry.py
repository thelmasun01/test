"""Generate local browser symmetry data from the pinned Gemmi installation."""
import json
from pathlib import Path
import gemmi

root = Path(__file__).resolve().parents[1]
groups = []
for sg in gemmi.spacegroup_table():
    groups.append(dict(number=sg.number, hm=sg.hm, name=sg.xhm(), short=sg.short_name(),
                       hall=sg.hall, operations=[op.triplet() for op in sg.operations()]))
out = dict(source='Gemmi '+gemmi.__version__, license='MPL-2.0',
           url='https://github.com/project-gemmi/gemmi', groups=groups)
(root/'diffraction-studio/assets/spacegroups.json').write_text(json.dumps(out, separators=(',', ':'))+'\n')
print(f'Wrote {len(groups)} space-group settings')
