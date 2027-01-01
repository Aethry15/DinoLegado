import type { WandDuelRankingEntry } from '@dinorpg/core/models/wandDuel/wandDuel.js';

import { Prisma } from '../../../../prisma/client.js';
import { type EditorialLanguage, editorialLanguage } from '../../News/Schema/officialNews.schema.js';
import { officialEventNamespace } from '../../News/Service/officialEventNews.catalog.js';

type Tx = Prisma.TransactionClient;
type Copy = [title: string, content: string];

/**
 * The three news of the duel of the wands: the teaser, the one that opens it and the one that tells how it ended. Like
 * those of Bioshas Atack, they live in the automatic news namespace and always show in the official news, which prints
 * plain text: headings and lists are all it knows.
 */
const slugPrefix = `${officialEventNamespace}wand-duel-`;
export const wandDuelNewsFilter = Prisma.sql`(
	(n.slug ~ ${`^${slugPrefix}teaser-[0-9]+$`} AND n.type = 'wand_duel_teaser'::"NewsType")
	OR (n.slug ~ ${`^${slugPrefix}start-[0-9]+$`} AND n.type = 'wand_duel_start'::"NewsType")
	OR (n.slug ~ ${`^${slugPrefix}end-[0-9]+$`} AND n.type = 'wand_duel_end'::"NewsType"))`;

const locales: Record<EditorialLanguage, string> = { ES: 'es-ES', EN: 'en-GB', FR: 'fr-FR', DE: 'de-DE' };
const number = (lang: EditorialLanguage, value: number) => value.toLocaleString(locales[lang]);

export interface WandDuelEnding {
	won: boolean;
	top: Pick<WandDuelRankingEntry, 'position' | 'name' | 'damage'>[];
}

/**
 * What comes out days before, with the countdown: it tells that something is coming, and not what. The heading is the
 * note of the Master.
 */
export function wandDuelTeaserCopy(lang: EditorialLanguage): Copy {
	const texts: Record<EditorialLanguage, [title: string, ...paragraphs: string[]]> = {
		ES: [
			'Han robado al Maestro Elemental',
			'Anoche alguien entró en su casa de Fosalava. No tocó el oro ni las esferas. Se llevó una sola cosa, y el Maestro no quiere decir cuál.',
			'En el suelo solo quedaron huellas pequeñas. Muchas.',
			'Esta mañana mandó a la Universidad un baúl que no deja abrir a nadie, y clavó una nota en su puerta:',
			'## «Ellos también tuvieron un maestro. Prepara a tus Dinos: ya vienen.»',
			'En la costa dicen que, desde esa noche, el mar no hace ruido.'
		],
		EN: [
			'The Elemental Master has been robbed',
			'Last night somebody broke into his home in Lavapit. They did not touch the gold or the spheres. They took one single thing, and the Master will not say what.',
			'On the floor there were only small footprints. Lots of them.',
			'This morning he sent the University a chest that nobody is allowed to open, and he nailed a note to his door:',
			'## “They had a master once too. Get your Dinoz ready: they are coming.”',
			'On the coast they say that, since that night, the sea has made no sound.'
		],
		FR: [
			'Le Maître Elémentaire a été cambriolé',
			'La nuit dernière, quelqu’un est entré chez lui, à Fosselave. L’or et les sphères sont toujours là. Il ne manque qu’une seule chose, et le Maître refuse de dire laquelle.',
			'Par terre, il ne restait que de petites empreintes. Beaucoup.',
			'Ce matin, il a fait porter à l’Université un coffre que personne n’a le droit d’ouvrir, et il a cloué un mot sur sa porte :',
			'## « Eux aussi ont eu un maître. Préparez vos Dinoz : ils arrivent. »',
			'Sur la côte, on raconte que, depuis cette nuit-là, la mer ne fait plus aucun bruit.'
		],
		DE: [
			'Der Elementarmeister wurde bestohlen',
			'Letzte Nacht ist jemand in sein Haus in der Lavagrube eingestiegen. Das Gold und die Sphären sind noch da. Nur eine einzige Sache fehlt, und der Meister will nicht sagen, welche.',
			'Auf dem Boden waren nur kleine Fußspuren zu sehen. Sehr viele.',
			'Heute Morgen hat er eine Truhe zur Universität bringen lassen, die niemand öffnen darf, und einen Zettel an seine Tür genagelt:',
			'## „Auch sie hatten einmal einen Meister. Macht eure Dinoz bereit: Sie kommen.“',
			'An der Küste erzählt man, dass das Meer seit jener Nacht keinen Laut mehr von sich gibt.'
		]
	};
	const [title, ...paragraphs] = texts[lang];
	return [title, paragraphs.join('\n\n')];
}

export function wandDuelStartCopy(lang: EditorialLanguage): Copy {
	const texts: Record<EditorialLanguage, Copy> = {
		ES: [
			'El duelo de las varitas',
			[
				'A Dinoland le quedan 48 horas.',
				'',
				'Hace muchísimo tiempo, los Korgons también tenían maestros que los entrenaban. Un día los olvidaron y volvieron a ser salvajes. Desde entonces nadie les enseña nada: solo los cazan y los sirven asados.',
				'',
				'Unos cuantos no lo perdonan. Son los Korgons Vengadores, y le han vuelto a robar la Varita de Madera-Maldita al Maestro Elemental. Con su magia han hecho cinco varitas, una por elemento, y quieren juntarlas para crear el Vacío. Si ellos no tienen maestro, que no lo tenga ningún Dino.',
				'',
				'Pero ni ellos saben lo que van a soltar. El Vacío se tragará el mar, los bosques, los volcanes y hasta el aire. Frente a la costa, el agua ya ha empezado a girar...',
				'',
				'## El Maestro Elemental te espera en la Universidad',
				'',
				'Ha traído un baúl lleno de varitas, y una de ellas te elegirá. Con ella en la mano, sal a buscar a los Korgons Vengadores: andan por todo el mapa, y un escudo mágico los protege a todos. Cada uno que vences lo debilita un poco, pero nadie lo romperá solo.',
				'',
				'Y cuidado con sus rayos verdes. Hay Dinos que ya no se reconocen al mirarse en el agua.',
				'',
				'## Si rompemos el escudo a tiempo',
				'',
				'Las cinco varitas se apagarán, los Korgons saldrán corriendo y el Vacío no llegará a crearse. Cada jugador recibirá 1 Napodino de oro y 2 esferas elementales al azar.',
				'',
				'Si no... el mundo que conocemos desaparecerá.'
			].join('\n')
		],
		EN: [
			'The duel of the wands',
			[
				'Dinoland has 48 hours left.',
				'',
				'A very long time ago, the Korgons also had masters who trained them. One day they forgot them and went back to the wild. Since then nobody has taught them anything: they are just hunted and served roasted.',
				'',
				"Some of them will not forgive it. They are the Korgon Avengers, and they have stolen the Elemental Master's Wand of Cursed-Wood again. With its magic they have made five wands, one for each element, and they want to join them to create the Void. If they have no master, no Dinoz shall have one.",
				'',
				'But not even they know what they are about to unleash. The Void will swallow the sea, the forests, the volcanoes and even the air. Off the coast, the water has already begun to spin...',
				'',
				'## The Elemental Master is waiting for you at the University',
				'',
				'He has brought a chest full of wands, and one of them will choose you. With it in your hand, go and find the Korgon Avengers: they roam the whole map, and a magic shield protects them all. Each one you beat weakens it a little, but nobody will break it alone.',
				'',
				'And beware of their green rays. Some Dinoz no longer recognise themselves when they look into the water.',
				'',
				'## If we break the shield in time',
				'',
				'The five wands will go out, the Korgons will run away and the Void will never be created. Each player will get 1 Gold Napodino and 2 random elemental spheres.',
				'',
				'If not... the world as we know it will disappear.'
			].join('\n')
		],
		FR: [
			'Le duel des baguettes',
			[
				'Il ne reste que 48 heures à Dinoland.',
				'',
				'Il y a bien longtemps, les Korgons aussi avaient des maîtres qui les entraînaient. Un jour, ils les ont oubliés et sont redevenus sauvages. Depuis, plus personne ne leur apprend rien : on les chasse et on les sert rôtis.',
				'',
				'Certains ne le pardonnent pas. Ce sont les Korgons Vengeurs, et ils ont encore volé la Baguette de Bois-Maudit du Maître Elémentaire. Avec sa magie, ils ont fabriqué cinq baguettes, une par élément, et ils veulent les réunir pour créer le Vide. S’ils n’ont pas de maître, aucun Dinoz n’en aura.',
				'',
				'Mais même eux ne savent pas ce qu’ils vont déchaîner. Le Vide avalera la mer, les forêts, les volcans et même l’air. Au large, l’eau a déjà commencé à tourner...',
				'',
				'## Le Maître Elémentaire t’attend à l’Université',
				'',
				'Il a apporté un coffre plein de baguettes, et l’une d’elles te choisira. Baguette en main, pars à la recherche des Korgons Vengeurs : ils rôdent sur toute la carte, et un bouclier magique les protège tous. Chaque Korgon vaincu l’affaiblit un peu, mais personne ne le brisera seul.',
				'',
				'Et gare à leurs rayons verts. Certains Dinoz ne se reconnaissent plus en se regardant dans l’eau.',
				'',
				'## Si nous brisons le bouclier à temps',
				'',
				'Les cinq baguettes s’éteindront, les Korgons prendront la fuite et le Vide ne verra jamais le jour. Chaque joueur recevra 1 Napodino d’or et 2 sphères élémentaires au hasard.',
				'',
				'Sinon... le monde que nous connaissons disparaîtra.'
			].join('\n')
		],
		DE: [
			'Das Duell der Zauberstäbe',
			[
				'Dinoland bleiben noch 48 Stunden.',
				'',
				'Vor sehr langer Zeit hatten auch die Korgons Meister, die sie trainierten. Eines Tages vergaßen sie ihre Meister und wurden wieder wild. Seitdem bringt ihnen niemand mehr etwas bei: Man jagt sie und serviert sie gebraten.',
				'',
				'Einige verzeihen das nicht. Es sind die Korgon-Rächer, und sie haben dem Elementarmeister erneut seinen Zauberstab aus verfluchtem Holz gestohlen. Mit dessen Magie haben sie fünf Zauberstäbe gemacht, einen für jedes Element, und wollen damit die Leere erschaffen. Wenn sie keinen Meister haben, soll auch kein anderer Dinoz einen haben.',
				'',
				'Doch nicht einmal sie wissen, was sie da entfesseln. Die Leere verschlingt das Meer, die Wälder, die Vulkane und sogar die Luft. Vor der Küste hat das Wasser schon begonnen, sich zu drehen...',
				'',
				'## Der Elementarmeister wartet in der Universität auf dich',
				'',
				'Er hat eine Truhe voller Zauberstäbe mitgebracht, und einer davon wird dich auswählen. Zieh mit ihm los und suche die Korgon-Rächer: Sie streifen über die ganze Karte, und ein magischer Schild schützt sie alle. Jeder, den du besiegst, schwächt ihn ein wenig, aber allein zerbricht ihn niemand.',
				'',
				'Und Vorsicht vor ihren grünen Strahlen. Manche Dinoz erkennen sich nicht wieder, wenn sie ins Wasser schauen.',
				'',
				'## Wenn wir den Schild rechtzeitig zerbrechen',
				'',
				'Die fünf Zauberstäbe erlöschen, die Korgons laufen davon und die Leere wird nie erschaffen. Jeder Spieler bekommt 1 goldenen Napodino und 2 zufällige Elementsphären.',
				'',
				'Wenn nicht... verschwindet die Welt, wie wir sie kennen.'
			].join('\n')
		]
	};
	return texts[lang];
}

/** However it ends, it leaves the same question open for a next part: who has taught the Korgons to make wands. */
export function wandDuelEndCopy(lang: EditorialLanguage, { won, top }: WandDuelEnding): Copy {
	const ranking = top.map(({ position, name, damage }) => `${position}. ${name}: ${number(lang, damage)}`);
	const texts = {
		ES: {
			title: won ? '¡El escudo de los Korgons ha caído!' : 'Los Korgons Vengadores escapan con su escudo',
			intro: won
				? '¡Dinoland está a salvo! Entre todos los que colaboraron destruyeron el escudo mágico de los Korgons Vengadores. Sus cinco varitas se apagaron, el mar dejó de girar y el Vacío no llegó a crearse. El Maestro Elemental ya tiene de vuelta su Varita de Madera-Maldita.'
				: 'El duelo terminó con el escudo mágico en pie. Los Korgons Vengadores juntaron sus cinco varitas y el Vacío empezó a abrirse en medio del mar. El Maestro Elemental lo cerró por los pelos, con toda la magia que le quedaba, y recuperó su Varita de Madera-Maldita. Los Korgons escaparon.',
			prize:
				'Cada jugador recibe 1 Napodino de oro y 2 esferas elementales al azar en unos minutos, y las varitas siguen funcionando hasta que acabe el duelo.',
			ranking: 'Los que más daño hicieron',
			doubt: [
				'## Pero algo no encaja',
				'El Maestro Elemental no pega ojo. Nadie más que él sabe hacer varitas... y los Korgons Vengadores hicieron cinco. Alguien tuvo que enseñarles. Y allí donde giraba el mar, muy al fondo, queda un punto negro que no se apaga.',
				'Los Korgons no tienen maestro... ¿o sí?'
			]
		},
		EN: {
			title: won ? "The Korgons' shield has fallen!" : 'The Korgon Avengers get away with their shield',
			intro: won
				? 'Dinoland is safe! Working together, everyone who joined the fight destroyed the magic shield of the Korgon Avengers. Their five wands went out, the sea stopped spinning and the Void was never created. The Elemental Master has his Wand of Cursed-Wood back.'
				: 'The duel is over and the magic shield still stands. The Korgon Avengers joined their five wands and the Void began to open in the middle of the sea. The Elemental Master closed it just in time, with all the magic he had left, and got his Wand of Cursed-Wood back. The Korgons got away.',
			prize:
				'Each player gets 1 Gold Napodino and 2 random elemental spheres in a few minutes, and the wands keep working until the duel is over.',
			ranking: 'Those who dealt the most damage',
			doubt: [
				'## But something does not add up',
				'The Elemental Master cannot sleep. Nobody but him knows how to make wands... and the Korgon Avengers made five. Somebody must have taught them. And where the sea was spinning, deep down, there is still a black spot that will not fade.',
				'The Korgons have no master... or do they?'
			]
		},
		FR: {
			title: won ? 'Le bouclier des Korgons est tombé !' : 'Les Korgons Vengeurs s’échappent avec leur bouclier',
			intro: won
				? 'Dinoland est sauvé ! Tous ceux qui ont participé ont détruit ensemble le bouclier magique des Korgons Vengeurs. Leurs cinq baguettes se sont éteintes, la mer a cessé de tourner et le Vide n’a pas vu le jour. Le Maître Elémentaire a récupéré sa Baguette de Bois-Maudit.'
				: 'Le duel est terminé et le bouclier magique tient toujours. Les Korgons Vengeurs ont réuni leurs cinq baguettes et le Vide a commencé à s’ouvrir au milieu de la mer. Le Maître Elémentaire l’a refermé de justesse, avec toute la magie qui lui restait, et il a récupéré sa Baguette de Bois-Maudit. Les Korgons se sont enfuis.',
			prize:
				'Chaque joueur reçoit 1 Napodino d’or et 2 sphères élémentaires au hasard dans quelques minutes, et les baguettes fonctionnent jusqu’à la fin du duel.',
			ranking: 'Ceux qui ont fait le plus de dégâts',
			doubt: [
				'## Mais quelque chose cloche',
				'Le Maître Elémentaire n’en dort plus. Personne d’autre que lui ne sait fabriquer des baguettes... et les Korgons Vengeurs en ont fait cinq. Quelqu’un a bien dû leur apprendre. Et là où la mer tournait, tout au fond, il reste un point noir qui ne s’éteint pas.',
				'Les Korgons n’ont pas de maître... vraiment ?'
			]
		},
		DE: {
			title: won ? 'Der Schild der Korgons ist gefallen!' : 'Die Korgon-Rächer entkommen mit ihrem Schild',
			intro: won
				? 'Dinoland ist gerettet! Mit vereinten Kräften haben alle, die mitgeholfen haben, den magischen Schild der Korgon-Rächer zerstört. Ihre fünf Zauberstäbe sind erloschen, das Meer dreht sich nicht mehr und die Leere wurde nie erschaffen. Der Elementarmeister hat seinen Zauberstab aus verfluchtem Holz zurück.'
				: 'Das Duell ist vorbei und der magische Schild steht noch. Die Korgon-Rächer haben ihre fünf Zauberstäbe vereint, und mitten im Meer begann sich die Leere zu öffnen. Der Elementarmeister hat sie gerade noch geschlossen, mit aller Magie, die ihm geblieben war, und seinen Zauberstab aus verfluchtem Holz zurückgeholt. Die Korgons sind entkommen.',
			prize:
				'Jeder Spieler bekommt in ein paar Minuten 1 goldenen Napodino und 2 zufällige Elementsphären, und die Zauberstäbe wirken bis zum Ende des Duells.',
			ranking: 'Wer den meisten Schaden gemacht hat',
			doubt: [
				'## Aber etwas passt nicht zusammen',
				'Der Elementarmeister findet keinen Schlaf. Niemand außer ihm weiß, wie man Zauberstäbe macht... und die Korgon-Rächer haben fünf gemacht. Jemand muss es ihnen beigebracht haben. Und dort, wo sich das Meer drehte, ist tief unten ein schwarzer Punkt geblieben, der nicht erlischt.',
				'Die Korgons haben keinen Meister... oder doch?'
			]
		}
	}[lang];
	return [
		texts.title,
		[
			texts.intro,
			...(won ? [texts.prize] : []),
			...(ranking.length ? [`## ${texts.ranking}`, ranking.join('\n')] : []),
			...texts.doubt
		].join('\n\n')
	];
}

async function publish(
	tx: Tx,
	slug: string,
	type: 'wand_duel_teaser' | 'wand_duel_start' | 'wand_duel_end',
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

/** Once for each duel, by how many there have been: moving its date does not announce it again. */
export async function publishWandDuelTeaserNews(tx: Tx, now: Date) {
	const slug = `${slugPrefix}teaser-${(await tx.wandDuelEvent.count()) + 1}`;
	// It is asked for every minute: without looking first, each try would use up a number of the news.
	if (await tx.news.count({ where: { slug } })) return false;
	return publish(tx, slug, 'wand_duel_teaser', now, wandDuelTeaserCopy);
}

export function publishWandDuelStartNews(tx: Tx, eventId: number, startAt: Date) {
	return publish(tx, `${slugPrefix}start-${eventId}`, 'wand_duel_start', startAt, wandDuelStartCopy);
}

export function publishWandDuelEndNews(tx: Tx, eventId: number, ending: WandDuelEnding, endedAt: Date) {
	return publish(tx, `${slugPrefix}end-${eventId}`, 'wand_duel_end', endedAt, lang => wandDuelEndCopy(lang, ending));
}
