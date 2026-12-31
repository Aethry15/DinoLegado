import type { BioshaRankingEntry } from '@dinorpg/core/models/biosha/bioshaEvent.js';

import { Prisma } from '../../../../prisma/client.js';
import { type EditorialLanguage, editorialLanguage } from '../../News/Schema/officialNews.schema.js';
import { officialEventNamespace } from '../../News/Service/officialEventNews.catalog.js';

type Tx = Prisma.TransactionClient;
type Copy = [title: string, content: string];

/**
 * The two news of «Bioshas Atack»: the one Biosha writes when he takes the server and the one
 * that tells how it ended. They live in the automatic news namespace and always show in the official news,
 * whatever the automatic sources the server enables.
 */
const slugPrefix = `${officialEventNamespace}biosha-`;
export const bioshaNewsFilter = Prisma.sql`(
	(n.slug ~ ${`^${slugPrefix}hack-[0-9]+$`} AND n.type = 'biosha_hack'::"NewsType")
	OR (n.slug ~ ${`^${slugPrefix}end-[0-9]+$`} AND n.type = 'biosha_end'::"NewsType"))`;

const locales: Record<EditorialLanguage, string> = { ES: 'es-ES', EN: 'en-GB', FR: 'fr-FR', DE: 'de-DE' };
const number = (lang: EditorialLanguage, value: number) => value.toLocaleString(locales[lang]);

export interface BioshaEnding {
	defeated: boolean;
	finisher: string | null;
	fighters: number;
	top: Pick<BioshaRankingEntry, 'position' | 'name' | 'damage'>[];
}

/** Written by Biosha himself, from the first word to the last. His life and the ranking are seen when facing him. */
export function bioshaHackCopy(lang: EditorialLanguage, endAt: Date): Copy {
	const lastDay = new Date(endAt.getTime() - 1)
		.toLocaleDateString(locales[lang], { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
		.replace(',', lang === 'DE' ? ',' : '');
	const texts: Record<EditorialLanguage, Copy> = {
		ES: [
			'Bioshas Atack',
			[
				`JA JA JA JA. Soy Biosha. He tomado el servidor y lo destruiré el ${lastDay}.`,
				'',
				'Tengo secuestrados a sus 2 admins, Aethry y Freenzy. Nadie va a venir a salvarlos.',
				'',
				'No hay nada que puedan hacer. Vayan despidiéndose de sus cuentas y vuelvan a Ethernal.',
				'',
				'## ¿Alguien quiere resistirse?',
				'',
				'Los espero en Fuerzabruta. Vengan todos juntos si quieren: la caída de DinoLegado es inevitable.',
				'',
				'Soy tan generoso que les dejo atacarme cada 5 minutos, todas las veces que quieran. Ni así me van a despeinar.'
			].join('\n')
		],
		EN: [
			'Bioshas Atack',
			[
				`HA HA HA HA. I am Biosha. I have taken the server and I will destroy it on ${lastDay}.`,
				'',
				'I have kidnapped your 2 admins, Aethry and Freenzy. Nobody is coming to save them.',
				'',
				'There is nothing you can do. Say goodbye to your accounts and go back to Ethernal.',
				'',
				'## Does anyone want to resist?',
				'',
				'I will be waiting in Forcebrut. Come all together if you like: the fall of DinoLegado is inevitable.',
				'',
				'I am so generous that you may attack me every 5 minutes, as many times as you want. You will not even mess up my hair.'
			].join('\n')
		],
		FR: [
			'Bioshas Atack',
			[
				`HA HA HA HA. Je suis Biosha. J’ai pris le serveur et je le détruirai le ${lastDay}.`,
				'',
				'J’ai enlevé vos 2 admins, Aethry et Freenzy. Personne ne viendra les sauver.',
				'',
				'Vous ne pouvez rien faire. Dites adieu à vos comptes et retournez sur Ethernal.',
				'',
				'## Quelqu’un veut résister ?',
				'',
				'Je vous attends à Forcebrut. Venez tous ensemble si vous voulez : la chute de DinoLegado est inévitable.',
				'',
				'Je suis si généreux que vous pouvez m’attaquer toutes les 5 minutes, autant de fois que vous voulez. Vous n’arriverez même pas à me décoiffer.'
			].join('\n')
		],
		DE: [
			'Bioshas Atack',
			[
				`HA HA HA HA. Ich bin Biosha. Ich habe den Server übernommen und werde ihn am ${lastDay}, zerstören.`,
				'',
				'Ich habe eure 2 Admins entführt, Aethry und Freenzy. Niemand wird sie retten.',
				'',
				'Ihr könnt nichts tun. Verabschiedet euch von euren Konten und kehrt zu Ethernal zurück.',
				'',
				'## Will sich jemand wehren?',
				'',
				'Ich warte in Forcebrut. Kommt ruhig alle zusammen: Der Fall von DinoLegado ist unvermeidlich.',
				'',
				'Ich bin so großzügig, dass ihr mich alle 5 Minuten angreifen dürft, so oft ihr wollt. Nicht einmal meine Frisur bringt ihr durcheinander.'
			].join('\n')
		]
	};
	return texts[lang];
}

export function bioshaEndCopy(lang: EditorialLanguage, ending: BioshaEnding): Copy {
	const { defeated, finisher } = ending;
	const fighters = number(lang, ending.fighters);
	const top = ending.top.map(({ position, name, damage }) => `- ${position}. ${name}: ${number(lang, damage)}`);
	const texts = {
		ES: {
			title: defeated ? '¡Biosha ha caído! DinoLegado está a salvo' : 'Biosha huye y DinoLegado sigue en pie',
			intro: defeated
				? `Entre ${fighters} jugadores le quitaron toda la vida a Biosha. Aethry y Freenzy están libres y el servidor vuelve a ser de todos.`
				: `Se acabó el plazo y Biosha no pudo destruir nada. Soltó a Aethry y Freenzy y escapó de Fuerzabruta.`,
			finisher: `El golpe final fue de ${finisher}.`,
			heading: 'Los que más daño le hicieron',
			outro: '¡Gracias a todos los que resistieron en Bioshas Atack!',
			prize: 'El premio es para todo el servidor y llega a cada jugador en unos minutos.'
		},
		EN: {
			title: defeated ? 'Biosha has fallen! DinoLegado is safe' : 'Biosha flees and DinoLegado still stands',
			intro: defeated
				? `Together, ${fighters} players took all of Biosha's life. Aethry and Freenzy are free and the server belongs to everyone again.`
				: `Time ran out and Biosha could not destroy anything. He let Aethry and Freenzy go and fled from Forcebrut.`,
			finisher: `The final blow came from ${finisher}.`,
			heading: 'Most damage dealt',
			outro: 'Thank you to everyone who resisted in Bioshas Atack!',
			prize: 'The prize is for the whole server and reaches each player in a few minutes.'
		},
		FR: {
			title: defeated
				? 'Biosha est tombé ! DinoLegado est sauvé'
				: 'Biosha s’enfuit et DinoLegado tient toujours debout',
			intro: defeated
				? `À ${fighters} joueurs, vous avez pris toute la vie de Biosha. Aethry et Freenzy sont libres et le serveur est de nouveau à tous.`
				: `Le délai est écoulé et Biosha n’a rien pu détruire. Il a relâché Aethry et Freenzy et s’est enfui de Forcebrut.`,
			finisher: `Le coup final a été porté par ${finisher}.`,
			heading: 'Le plus de dégâts infligés',
			outro: 'Merci à tous ceux qui ont résisté lors de Bioshas Atack !',
			prize: 'La récompense est pour tout le serveur et arrive chez chaque joueur dans quelques minutes.'
		},
		DE: {
			title: defeated ? 'Biosha ist gefallen! DinoLegado ist gerettet' : 'Biosha flieht und DinoLegado steht noch',
			intro: defeated
				? `Gemeinsam haben ${fighters} Spieler Biosha das ganze Leben genommen. Aethry und Freenzy sind frei und der Server gehört wieder allen.`
				: `Die Frist ist abgelaufen und Biosha konnte nichts zerstören. Er ließ Aethry und Freenzy frei und floh aus Forcebrut.`,
			finisher: `Der letzte Schlag kam von ${finisher}.`,
			heading: 'Der meiste Schaden',
			outro: 'Danke an alle, die bei Bioshas Atack Widerstand geleistet haben!',
			prize: 'Der Preis ist für den ganzen Server und erreicht jeden Spieler in ein paar Minuten.'
		}
	}[lang];
	return [
		texts.title,
		[
			texts.intro,
			...(defeated && finisher ? ['', texts.finisher] : []),
			...(top.length ? ['', `## ${texts.heading}`, '', ...top] : []),
			'',
			defeated ? `${texts.outro} ${texts.prize}` : texts.outro
		].join('\n')
	];
}

async function publish(
	tx: Tx,
	slug: string,
	type: 'biosha_hack' | 'biosha_end',
	at: Date,
	copy: (lang: EditorialLanguage) => Copy
) {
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

export function publishBioshaHackNews(tx: Tx, eventId: number, startAt: Date, endAt: Date) {
	return publish(tx, `${slugPrefix}hack-${eventId}`, 'biosha_hack', startAt, lang => bioshaHackCopy(lang, endAt));
}

export function publishBioshaEndNews(tx: Tx, eventId: number, ending: BioshaEnding, endedAt: Date) {
	return publish(tx, `${slugPrefix}end-${eventId}`, 'biosha_end', endedAt, lang => bioshaEndCopy(lang, ending));
}
