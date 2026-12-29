import { defineScenario } from '../scenario.js';

// Motion Twin, papy.xml. El Walkman pasa directamente del paso 13 al 15.
export const joujouScenario = defineScenario({
	key: 'joujou',
	sid: 18,
	nameKey: 'scenarios.joujou.name',
	maxProgression: 24
});
