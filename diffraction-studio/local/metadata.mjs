import fs from 'node:fs';
import {validate,VERSION,publicCalibration,candidateStructures,TASK,stopperMask} from '../engine.mjs';
const root=new URL('../',import.meta.url),input=JSON.parse(fs.readFileSync(process.argv[2])),config=input.config??input;
const assets={crystals:JSON.parse(fs.readFileSync(new URL('assets/crystals.json',root))),apertures:JSON.parse(fs.readFileSync(new URL('assets/apertures.json',root)))};validate(config,assets);
console.log(JSON.stringify({config,version:VERSION,calibration:publicCalibration(config,process.argv[3]),candidates:candidateStructures(assets),task:TASK,stopper:Array.from(stopperMask(config)),provenance:{crystals:assets.crystals,apertures:assets.apertures,field_sha256:'e5f4e5b3bd612cdc54d7e4160a5a4f39e3f709df4a8b5aa598debb74fdd74cca',model:'projected kinematic, heuristic atomic weights; normalized transmitted dose; 32x mask area integration; four-uniform variance-scaled counting-noise approximation'}}));
