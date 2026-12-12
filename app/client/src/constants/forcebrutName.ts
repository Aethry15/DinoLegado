const FORCEBRUT_TITLES = [
	['le Grand', 'el Grande'],
	['le Magnifique', 'el Magnífico'],
	["l'Arme Ultime", 'el Arma Definitiva'],
	['le Tueur', 'el Matador'],
	["l'Exterminateur", 'el Exterminador'],
	['le Gentil', 'el Amable'],
	['le Timide', 'el Tímido'],
	['le Catcheur', 'el Luchador'],
	["l'Eternel", 'el Eterno'],
	['le Puissant', 'el Poderoso'],
	['le Boss', 'el Jefe'],
	['le Dératiseur', 'el Cazarratas'],
	['le Faible', 'el Débil'],
	['le Peureux', 'el Miedoso'],
	['el Toreador', 'el Torero'],
	['the Killer', 'el Asesino'],
	['le Géant', 'el Gigante'],
	['le Gladiateur', 'el Gladiador'],
	['le Conquérant', 'el Conquistador'],
	['le Prétentieux', 'el Presumido'],
	['le Dompteur', 'el Domador'],
	['le Lauréat', 'el Laureado'],
	['le Superbe', 'el Espléndido'],
	['le Fier', 'el Orgulloso'],
	['le Charmeur', 'el Encantador'],
	['le Brillant', 'el Brillante'],
	['le Sorcier', 'el Hechicero'],
	["l'Eternel", 'el Eterno'],
	['le Prodigieux', 'el Prodigioso'],
	['le Bienveillant', 'el Bondadoso']
] as const;

const FORCEBRUT_QUALITIES = [
	['du 75', 'del 75'],
	['du 33', 'del 33'],
	['de Dinoville', 'de Dinovilla'],
	['Enchanté', 'Encantado'],
	['Magique', 'Mágico'],
	['Rouge', 'Rojo'],
	['Noir', 'Negro'],
	['Surdoué', 'Superdotado'],
	['Indigent', 'Indigente'],
	['Surpuissant', 'Invencible'],
	['Destructeur', 'Destructor'],
	['Apocalyptique', 'Apocalíptico'],
	['2000', '2000'],
	['3000', '3000'],
	['Poilu', 'Peludo'],
	['Acéré', 'Afilado'],
	['en Acier', 'de Acero'],
	['en Or', 'de Oro'],
	['en Carton', 'de Cartón'],
	['vu à la Télé', 'de la Tele'],
	['Fantastique', 'Fantástico'],
	['Insignifiant', 'Insignificante'],
	['Inutile', 'Inútil'],
	['Idiot', 'Tonto'],
	['Périmé', 'Caducado'],
	['Invisible', 'Invisible']
] as const;

function hashString(value: string): number {
	let hash = 0;

	for (let i = 0; i < value.length; i++) {
		hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
	}

	return hash;
}

export function getForcebrutTournamentName(input: { name: string; display?: string; step?: number }, locale: string) {
	const seed = `${input.name}-${input.display ?? ''}-${input.step ?? 0}`;
	const hash = hashString(seed);
	const language = locale.toLowerCase().split('-')[0] === 'es' ? 1 : 0;
	const title = FORCEBRUT_TITLES[hash % FORCEBRUT_TITLES.length][language];
	const quality = FORCEBRUT_QUALITIES[Math.floor(hash / FORCEBRUT_TITLES.length) % FORCEBRUT_QUALITIES.length][language];

	return `${input.name} ${title} ${quality}`;
}
