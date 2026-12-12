import { raceList } from '@dinorpg/core/models/dinoz/raceList.js';
import { RaceEnum } from '@dinorpg/core/models/enums/Race.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';

import type { Prisma } from '../../../../prisma/index.js';
import { generateDinozDisplay } from '../../utils/dinoz/displayDinoz.js';

const profiles = [
	{ element: 0, race: RaceEnum.MOUEFFE, name: 'Lumbre', skills: [Skill.GRIFFES_ENFLAMMEES, Skill.SOUFFLE_ARDENT, Skill.COMBUSTION, Skill.SELF_CONTROL] },
	{ element: 1, race: RaceEnum.CASTIVORE, name: 'Raíz', skills: [Skill.CARAPACE, Skill.VIGNES, Skill.RESISTANCE_A_LA_MAGIE, Skill.GEANT] },
	{ element: 2, race: RaceEnum.HIPPOCLAMP, name: 'Estela', skills: [Skill.CANON_A_EAU, Skill.DOUCHE_ECOSSAISE, Skill.DELUGE, Skill.SANG_ACIDE] },
	{ element: 3, race: RaceEnum.WANWAN, name: 'Centella', skills: [Skill.CELERITE, Skill.COUP_DOUBLE, Skill.DANSE_FOUDROYANTE, Skill.FOUDRE] },
	{ element: 4, race: RaceEnum.PTEROZ, name: 'Cometa', skills: [Skill.MISTRAL, Skill.TORNADE, Skill.AGILITE, Skill.ESQUIVE] },
	{ element: 0, race: RaceEnum.PIGMOU, name: 'Brasa', skills: [Skill.COLERE, Skill.SANG_CHAUD, Skill.COEUR_ARDENT, Skill.BELIER] },
	{ element: 1, race: RaceEnum.GORILLOZ, name: 'Pedernal', skills: [Skill.ENDURANCE, Skill.CROISSANCE, Skill.INSTINCT_SAUVAGE, Skill.CHOC] },
	{ element: 2, race: RaceEnum.SIRAIN, name: 'Resaca', skills: [Skill.PERCEPTION, Skill.GEL, Skill.CLONE_AQUEUX, Skill.INCREVABLE] },
	{ element: 3, race: RaceEnum.ROCKY, name: 'Trueno', skills: [Skill.FOCUS, Skill.ATTAQUE_ECLAIR, Skill.ADRENALINE, Skill.SURCHARGE] },
	{ element: 4, race: RaceEnum.PLANAILLE, name: 'Ráfaga', skills: [Skill.AGILITE, Skill.ESQUIVE, Skill.TAICHI, Skill.MISTRAL] }
] as const;

const tiers = ['del Alba', 'del Cañón', 'del Eclipse', 'de la Cumbre'];

export function createForcebrutCatalog(): Prisma.ForcebrutTournamentOpponentCreateManyInput[] {
	return tiers.flatMap((title, tier) => profiles.map((profile, index) => {
		const step = tier * profiles.length + index + 1;
		const level = step + 5;
		const points = Math.floor(level / 6);
		const ups = Array.from({ length: 5 }, () => points);
		ups[profile.element] += level - 5 * points;
		const maxLife = 105 + tier * 18 + index * 2;
		return {
			step,
			level,
			name: `${profile.name} ${title}`,
			raceId: profile.race,
			display: generateDinozDisplay(raceList[profile.race], '0', '0', '0'),
			life: maxLife,
			maxLife,
			nbrUpFire: ups[0],
			nbrUpWood: ups[1],
			nbrUpWater: ups[2],
			nbrUpLightning: ups[3],
			nbrUpAir: ups[4],
			skillIds: [...new Set([...profile.skills.slice(0, tier + 1), Skill.CARAPACE])],
			enabled: true
		};
	}));
}
