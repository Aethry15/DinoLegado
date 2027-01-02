import { CLAN_WAR_PRIZE_DAYS, clanWarPrize } from '@dinorpg/core/models/clan/clanWarPrize.js';

import { Prisma } from '../../../../prisma/client.js';
import { type EditorialLanguage, editorialLanguage } from '../../News/Schema/officialNews.schema.js';
import { officialEventNamespace } from '../../News/Service/officialEventNews.catalog.js';

type Tx = Prisma.TransactionClient;
type Copy = [title: string, content: string];
type ClanWarNewsType = 'clan_war_teaser' | 'clan_war_start' | 'clan_war_end';

/**
 * The three news of each clan war: the teaser that announces it, the one that opens it and the one that tells how it
 * ended. They live in the automatic news namespace and always show in the official news, which prints plain text:
 * headings and lists are all it knows.
 */
const slugPrefix = `${officialEventNamespace}clan-war-`;
export const clanWarNewsFilter = Prisma.sql`(
	(n.slug ~ ${`^${slugPrefix}teaser-[0-9]+$`} AND n.type = 'clan_war_teaser'::"NewsType")
	OR (n.slug ~ ${`^${slugPrefix}start-[0-9]+$`} AND n.type = 'clan_war_start'::"NewsType")
	OR (n.slug ~ ${`^${slugPrefix}end-[0-9]+$`} AND n.type = 'clan_war_end'::"NewsType"))`;

/** How many clans, and how many players, the last news names. */
const NAMED = 5;

const locales: Record<EditorialLanguage, string> = { ES: 'es-ES', EN: 'en-GB', FR: 'fr-FR', DE: 'de-DE' };
const number = (lang: EditorialLanguage, value: number) => value.toLocaleString(locales[lang]);

export interface ClanWarEnding {
	/** From the clan that won downwards. */
	clans: { name: string; mana: number }[];
	/** Those whose raids took the most life off the walls. */
	raiders: { name: string; damage: number }[];
}

/**
 * What comes out days before, with the countdown: it tells that something is coming, and not what. The heading is the
 * notice of the King.
 */
export function clanWarTeaserCopy(lang: EditorialLanguage): Copy {
	const texts: Record<EditorialLanguage, [title: string, ...paragraphs: string[]]> = {
		ES: [
			'Hogueras en las colinas',
			'Hace tres noches, la Capitana de la Guardia vio una hoguera en las colinas. Anteayer eran doce. Ayer, más de cien.',
			'Llegan de noche, en silencio, y nadie sabe qué esperan. Y en lo más hondo del castillo se ha apagado una luz azul que nunca se apagaba.',
			'El Rey no ha querido dar explicaciones. Solo ha mandado clavar un aviso en la puerta:',
			'## «Quien no tenga clan, que se busque uno. Y quien lo tenga, que vaya llenando su tesoro.»',
			'Esta noche la Capitana ha vuelto a subir a la muralla. Ya no cuenta las hogueras.'
		],
		EN: [
			'Fires on the hills',
			'Three nights ago, the Captain of the Guard saw a fire on the hills. The night before last there were twelve. Last night, more than a hundred.',
			'They arrive in the dark, in silence, and nobody knows what they are waiting for. And deep inside the castle, a blue light that never went out has gone out.',
			'The King would not explain anything. He just had a notice nailed to the door:',
			'## “If you have no clan, go and find one. And if you have one, start filling its treasure.”',
			'Tonight the Captain has gone up to the wall again. She no longer counts the fires.'
		],
		FR: [
			'Des feux sur les collines',
			'Il y a trois nuits, la Capitaine de la Garde a vu un feu sur les collines. Avant-hier, il y en avait douze. Hier, plus de cent.',
			'Ils arrivent la nuit, en silence, et personne ne sait ce qu’ils attendent. Et au plus profond du château, une lumière bleue qui ne s’éteignait jamais s’est éteinte.',
			'Le Roi n’a rien voulu expliquer. Il a seulement fait clouer un avis sur la porte :',
			'## « Que ceux qui n’ont pas de clan en trouvent un. Et que les autres commencent à remplir leur trésor. »',
			'Ce soir, la Capitaine est remontée sur la muraille. Elle ne compte plus les feux.'
		],
		DE: [
			'Feuer auf den Hügeln',
			'Vor drei Nächten sah die Garde ein Feuer auf den Hügeln. Vorgestern waren es zwölf. Gestern mehr als hundert.',
			'Sie kommen nachts und schweigend, und niemand weiß, worauf sie warten. Und tief im Schloss ist ein blaues Licht erloschen, das nie erlosch.',
			'Der König wollte nichts erklären. Er ließ nur einen Aushang an das Tor nageln:',
			'## „Wer keinen Clan hat, soll sich einen suchen. Und wer einen hat, soll anfangen, seinen Schatz zu füllen.“',
			'Heute Nacht steht der Hauptmann der Garde selbst auf der Mauer. Die Feuer zählt niemand mehr.'
		]
	};
	const [title, ...paragraphs] = texts[lang];
	return [title, paragraphs.join('\n\n')];
}

export function clanWarStartCopy(lang: EditorialLanguage): Copy {
	const { gold, goldenNapodinos, treasureTickets } = clanWarPrize(1);
	const prize = number(lang, gold);
	const texts: Record<EditorialLanguage, [title: string, ...paragraphs: string[]]> = {
		ES: [
			'¡Empieza la guerra de clanes!',
			'Han sonado los cuernos del castillo. En las colinas, todas las hogueras se han apagado a la vez.',
			'Las reservas de maná del Rey están vacías, y nadie sabe explicar por qué. Él ha hecho una promesa: el clan que más maná junte en un mes se llevará toda la gloria. No ha dicho cómo conseguirlo. Y todos han entendido lo mismo.',
			'## Tu clan te necesita',
			'Levanta un castillo con los tuyos, encuentra los de los demás y derríbalos antes de que encuentren el tuyo. Cualquier Dino sirve, del más pequeño al más fuerte: unos defienden la muralla y otros salen al asalto.',
			'Los dos primeros días hay tregua. Después, nadie volverá a dormir tranquilo.',
			'## Para el clan campeón',
			`Cada miembro que participe al menos ${CLAN_WAR_PRIZE_DAYS} días recibirá ${prize} de oro, ${goldenNapodinos} Napodinos de oro y ${treasureTickets} Bonos del Tesoro. Los demás clanes también tendrán su premio: aquí nadie lucha en vano.`,
			'Todo empieza en la página de tu clan, en la pestaña «Guerra de clanes».'
		],
		EN: [
			'The clan war begins!',
			'The horns of the castle have sounded. On the hills, every fire has gone out at once.',
			"The King's mana reserves are empty, and nobody can explain why. He has made a promise: the clan that gathers the most mana in a month will take all the glory. He did not say how to get it. And everybody understood the same thing.",
			'## Your clan needs you',
			'Raise a castle with your clan, find those of the others and bring them down before they find yours. Any Dinoz will do, from the smallest to the strongest: some defend the wall while others go on the attack.',
			'The first two days are a truce. After that, nobody will sleep soundly again.',
			'## For the winning clan',
			`Each member who takes part on at least ${CLAN_WAR_PRIZE_DAYS} days will get ${prize} gold, ${goldenNapodinos} Gold Napodinos and ${treasureTickets} Treasure Coupons. The other clans will get a prize too: nobody fights for nothing here.`,
			'It all starts on the page of your clan, in the “Clan war” tab.'
		],
		FR: [
			'La guerre des clans commence !',
			'Les cors du château ont retenti. Sur les collines, tous les feux se sont éteints en même temps.',
			'Les réserves de mana du Roi sont vides, et personne ne sait expliquer pourquoi. Il a fait une promesse : le clan qui réunira le plus de mana en un mois aura toute la gloire. Il n’a pas dit comment l’obtenir. Et tout le monde a compris la même chose.',
			'## Ton clan a besoin de toi',
			'Élève un château avec les tiens, trouve ceux des autres et fais-les tomber avant qu’ils ne trouvent le tien. Tous les Dinoz sont les bienvenus, du plus petit au plus fort : les uns défendent la muraille, les autres partent à l’assaut.',
			'Les deux premiers jours sont une trêve. Ensuite, plus personne ne dormira tranquille.',
			'## Pour le clan champion',
			`Chaque membre qui participe au moins ${CLAN_WAR_PRIZE_DAYS} jours recevra ${prize} pièces d’or, ${goldenNapodinos} Napodinos d’or et ${treasureTickets} Bons du Trésor. Les autres clans auront aussi leur récompense : ici, personne ne se bat pour rien.`,
			'Tout commence sur la page de ton clan, dans l’onglet « Guerre des clans ».'
		],
		DE: [
			'Der Clankrieg beginnt!',
			'Die Hörner des Schlosses sind erklungen. Auf den Hügeln sind alle Feuer auf einmal erloschen.',
			'Die Manavorräte des Königs sind leer, und niemand kann erklären, warum. Er hat etwas versprochen: Der Clan, der in einem Monat das meiste Mana sammelt, erntet den ganzen Ruhm. Wie man an das Mana kommt, hat er nicht gesagt. Und alle haben dasselbe verstanden.',
			'## Dein Clan braucht dich',
			'Errichte mit deinem Clan eine Burg, finde die der anderen und bring sie zum Einsturz, bevor sie deine finden. Jeder Dinoz ist willkommen, vom kleinsten bis zum stärksten: Die einen verteidigen die Mauer, die anderen ziehen zum Angriff los.',
			'In den ersten zwei Tagen herrscht Waffenruhe. Danach schläft niemand mehr ruhig.',
			'## Für den siegreichen Clan',
			`Jedes Mitglied, das an mindestens ${CLAN_WAR_PRIZE_DAYS} Tagen mitmacht, bekommt ${prize} Gold, ${goldenNapodinos} goldene Napodinos und ${treasureTickets} Schatzgutscheine. Auch die anderen Clans bekommen ihren Preis: Hier kämpft niemand umsonst.`,
			'Alles beginnt auf der Seite deines Clans, im Reiter „Clankrieg“.'
		]
	};
	const [title, ...paragraphs] = texts[lang];
	return [title, paragraphs.join('\n\n')];
}

/** However it ends, it leaves the door open for the next war: to someone, there is not enough mana yet. */
export function clanWarEndCopy(lang: EditorialLanguage, { clans, raiders }: ClanWarEnding): Copy {
	const champion = clans[0].name;
	const texts = {
		ES: {
			title: `¡${champion} gana la guerra de clanes!`,
			intro: [
				`Los cuernos han sonado por última vez. El Rey mandó contar el maná dos veces, y no hay duda: nadie ha guardado más que ${champion}.`,
				`Ha sido un mes de murallas caídas, castillos que volvían a levantarse y noches sin dormir. Gracias a todos los que lucharon, las reservas de Dinovilla vuelven a estar llenas. Quienes participaron al menos ${CLAN_WAR_PRIZE_DAYS} días ya tienen el premio de su clan.`
			],
			clans: 'Los clanes con más maná',
			raiders: 'Los que más daño hicieron a las murallas',
			ending: [
				'## Esta noche no arde ni una hoguera',
				'La Capitana ha bajado de la muralla y Dinovilla duerme por fin. En la sala del maná solo queda el consejero del Rey, que sigue contando. Según él, todavía falta.'
			]
		},
		EN: {
			title: `${champion} wins the clan war!`,
			intro: [
				`The horns have sounded for the last time. The King had the mana counted twice, and there is no doubt: nobody has kept more than ${champion}.`,
				`It has been a month of fallen walls, castles rising again and sleepless nights. Thanks to everyone who fought, the reserves of Dinotown are full again. Those who took part on at least ${CLAN_WAR_PRIZE_DAYS} days already have the prize of their clan.`
			],
			clans: 'The clans with the most mana',
			raiders: 'Those who did the most damage to the walls',
			ending: [
				'## Not a single fire tonight',
				"The Captain has come down from the wall and Dinotown is asleep at last. Only the King's counsellor is left in the mana chamber, and he is still counting. According to him, it is not enough yet."
			]
		},
		FR: {
			title: `${champion} remporte la guerre des clans !`,
			intro: [
				`Les cors ont retenti pour la dernière fois. Le Roi a fait compter le mana deux fois, et il n’y a aucun doute : personne n’en a gardé plus que ${champion}.`,
				`Ce fut un mois de murailles tombées, de châteaux relevés et de nuits blanches. Grâce à tous ceux qui ont combattu, les réserves de Dinoville sont de nouveau pleines. Ceux qui ont participé au moins ${CLAN_WAR_PRIZE_DAYS} jours ont déjà la récompense de leur clan.`
			],
			clans: 'Les clans qui ont le plus de mana',
			raiders: 'Ceux qui ont fait le plus de dégâts aux murailles',
			ending: [
				'## Cette nuit, plus un seul feu',
				'La Capitaine est descendue de la muraille et Dinoville dort enfin. Dans la salle du mana, il ne reste que le conseiller du Roi, qui compte encore. D’après lui, il en manque.'
			]
		},
		DE: {
			title: `${champion} gewinnt den Clankrieg!`,
			intro: [
				`Die Hörner sind zum letzten Mal erklungen. Der König ließ das Mana zweimal zählen, und es gibt keinen Zweifel: Niemand hat mehr gesammelt als ${champion}.`,
				`Es war ein Monat voller gefallener Mauern, wieder aufgebauter Burgen und schlafloser Nächte. Dank allen, die gekämpft haben, sind die Vorräte von Dinoville wieder voll. Wer an mindestens ${CLAN_WAR_PRIZE_DAYS} Tagen mitgemacht hat, hat den Preis seines Clans schon bekommen.`
			],
			clans: 'Die Clans mit dem meisten Mana',
			raiders: 'Wer den Mauern am meisten geschadet hat',
			ending: [
				'## Heute Nacht brennt kein einziges Feuer',
				'Die Mauer ist leer, und Dinoville schläft endlich. In der Manakammer ist nur noch der Berater des Königs, und er zählt weiter. Er sagt, es fehlt noch etwas.'
			]
		}
	}[lang];
	const ranking = (rows: [name: string, amount: number][]) =>
		rows.map(([name, amount], index) => `${index + 1}. ${name}: ${number(lang, amount)}`).join('\n');
	return [
		texts.title,
		[
			...texts.intro,
			`## ${texts.clans}`,
			ranking(clans.map(({ name, mana }) => [name, mana])),
			...(raiders.length ? [`## ${texts.raiders}`, ranking(raiders.map(({ name, damage }) => [name, damage]))] : []),
			...texts.ending
		].join('\n\n')
	];
}

async function publish(tx: Tx, slug: string, type: ClanWarNewsType, at: Date, copy: (lang: EditorialLanguage) => Copy) {
	// The one that opens the war is asked for every minute of the truce: without looking first, each try would use up a
	// number of the news.
	if (await tx.news.count({ where: { slug } })) return false;
	const [article] = await tx.$queryRaw<{ id: number }[]>`
		INSERT INTO news (slug, type, "isPublished", "publishedAt", "updatedAt")
		VALUES (${slug}, ${type}::"NewsType", TRUE, ${at}, CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
		ON CONFLICT (slug) DO NOTHING RETURNING id`;
	if (!article) return false;
	await tx.newsTranslation.createMany({
		data: editorialLanguage.options.map(lang => {
			const [title, content] = copy(lang);
			return { newsId: article.id, lang, title, content };
		})
	});
	return true;
}

/** Whether the news that opens the war of a season is already out. */
export async function clanWarStartNewsIsOut(db: Pick<Tx, 'news'>, seasonId: number) {
	return (await db.news.count({ where: { slug: `${slugPrefix}start-${seasonId}` } })) > 0;
}

/** Once for each season: moving its date does not announce it again. */
export function publishClanWarTeaserNews(tx: Tx, seasonId: number, now: Date) {
	return publish(tx, `${slugPrefix}teaser-${seasonId}`, 'clan_war_teaser', now, clanWarTeaserCopy);
}

export function publishClanWarStartNews(tx: Tx, seasonId: number, startAt: Date) {
	return publish(tx, `${slugPrefix}start-${seasonId}`, 'clan_war_start', startAt, clanWarStartCopy);
}

/** Names the clans with the most mana, given from first to last, and the players who hurt the walls the most. */
export async function publishClanWarEndNews(
	tx: Tx,
	seasonId: number,
	ranking: { clanId: number; mana: number }[],
	endAt: Date
) {
	if (ranking.length === 0) return false;
	const best = ranking.slice(0, NAMED);
	const names = await tx.clan.findMany({
		where: { id: { in: best.map(({ clanId }) => clanId) } },
		select: { id: true, name: true }
	});
	const clans = best.map(({ clanId, mana }) => ({ name: names.find(({ id }) => id === clanId)!.name, mana }));
	const raiders = await tx.$queryRaw<ClanWarEnding['raiders']>`
		SELECT u.name, SUM(a.damage)::int AS damage
		FROM "ClanWarAssault" a JOIN "ClanWar" w ON w.id = a."warId" JOIN "User" u ON u.id = a."userId"
		WHERE w."seasonId" = ${seasonId} AND a.damage > 0
		GROUP BY u.id ORDER BY damage DESC, MIN(a.id) LIMIT ${NAMED}`;
	return publish(tx, `${slugPrefix}end-${seasonId}`, 'clan_war_end', endAt, lang =>
		clanWarEndCopy(lang, { clans, raiders })
	);
}
