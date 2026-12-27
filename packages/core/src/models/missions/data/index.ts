import type { MissionDefinition } from '../mission.js';
import { alzaimMissions } from './alzaim.missions.js';
import { amazonMissions } from './amazon.missions.js';
import { baoBobMissions } from './baoBob.missions.js';
import { brocMissions } from './broc.missions.js';
import { dianKorgseyMissions } from './dianKorgsey.missions.js';
import { elementalMasterMissions } from './elementalMaster.missions.js';
import { forestGuardianMissions } from './forestGuardian.missions.js';
import { guideMichelMissions } from './guideMichel.missions.js';
import { gulomMissions } from './gulom.missions.js';
import { hulotMissions } from './hulot.missions.js';
import { infirmiereMissions } from './infirmiere.missions.js';
import { kingMissions } from './king.missions.js';
import { madameXMissions } from './madameX.missions.js';
import { papyJoeMissions } from './papyJoe.missions.js';
import { pepperMissions } from './pepper.missions.js';
import { requestOfficeMissions } from './requestOffice.missions.js';
import { rhubarbeMissions } from './rhubarbe.missions.js';
import { rodeurMissions } from './rodeur.missions.js';
import { shamanMouMissions } from './shamanMou.missions.js';
import { skullyMissions } from './skully.missions.js';

export const missionList: MissionDefinition[] = [
	...papyJoeMissions,
	...shamanMouMissions,
	...rodeurMissions,
	...baoBobMissions,
	...dianKorgseyMissions,
	...hulotMissions,
	...forestGuardianMissions,
	...skullyMissions,
	...madameXMissions,
	...elementalMasterMissions,
	...requestOfficeMissions,
	...guideMichelMissions,
	...pepperMissions,
	...infirmiereMissions,
	...brocMissions,
	...amazonMissions,
	...gulomMissions,
	...kingMissions,
	...rhubarbeMissions,
	...alzaimMissions
];
