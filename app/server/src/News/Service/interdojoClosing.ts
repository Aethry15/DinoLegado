import type { Prisma } from '../../../../prisma/client.js';
import type { EditorialLanguage } from '../Schema/officialNews.schema.js';

const messages = {
	ES: {
		title: '¡% conquista el Torneo Inter-Dojo de DinoLegado!',
		intro:
			'Después de intensas jornadas de entrenamiento, emocionantes enfrentamientos y grandes demostraciones de estrategia, las puertas del Dojo se cierran y un nuevo maestro alcanza la gloria.\n\n¡Felicitaciones a %, quien ha conseguido imponerse ante los mejores maestros de Dinoland, conquistando la prestigiosa Medalla Zen y escribiendo su nombre en la historia de DinoLegado!',
		team: 'El equipo campeón',
		heading: 'Estos son los compañeros que lo acompañaron en su camino hacia la victoria.',
		podium: 'Cuadro de honor',
		winner: 'Campeón',
		runner: 'Subcampeón',
		semi: 'Semifinalista',
		congrats: '¡Nuestra más sincera felicitación a los cuatro maestros por su extraordinaria participación!',
		replay: 'Revive la gran final',
		thanks:
			'## Gracias, maestros\n\nDesde el equipo de DinoLegado queremos agradecer de corazón a todos los jugadores que formaron parte de esta aventura, desde aquellos que participaron en los desafíos diarios hasta quienes consiguieron alcanzar las últimas instancias del torneo.\n\nCada estrategia, cada decisión y cada combate han contribuido a devolverle la vida a una de las competiciones más emblemáticas de nuestra infancia.\n\nSabemos que detrás de cada equipo hay tiempo, dedicación y muchas horas de planificación. Por ello, seguiremos escuchando sus opiniones y trabajando para que cada edición sea una experiencia aún mejor.\n\nA quienes se quedaron en el camino, recuerden que incluso los grandes maestros comenzaron con una derrota. Cada combate es una oportunidad para aprender, mejorar y regresar más fuertes.\n\nEl Dojo volverá a abrir sus puertas. Hasta entonces, entrenen a sus Dinos, perfeccionen sus estrategias y prepárense para nuevos desafíos.\n\nHoy celebramos a un campeón. Mañana, cualquiera de ustedes podría convertirse en leyenda.',
		races: {
			'1': 'Moueffe',
			'2': 'Moueffe Demonio',
			'3': 'Pigmou',
			'4': 'Pigmou Demonio',
			'5': 'Winks',
			'6': 'Winks Demonio',
			'7': 'Planeala',
			'8': 'Planeala Demonio',
			'9': 'Castivore',
			'10': 'Rokky',
			'11': 'Teroz',
			'12': 'Nubeis',
			'13': 'Sirain',
			'14': 'Hippoclamp',
			'15': 'Gorilos',
			'16': 'Gorilos Demonio',
			'17': 'Wanwan',
			'18': 'Wanwan Demonio',
			'19': 'Polvorón',
			'20': 'Feros',
			'21': 'Kabuki',
			'22': 'Kabuki Demonio',
			'23': 'Mahamuti',
			'24': 'Visper',
			'25': 'Tufufu',
			'26': 'Quetzu',
			'27': 'Smog',
			'28': 'Tricerithumps'
		}
	},
	EN: {
		title: '% wins the DinoLegado Inter-Dojo Tournament!',
		intro:
			'After days of intense training, thrilling battles and clever tactics, the Dojo doors close and a new master claims the title.\n\nCongratulations to % for prevailing against Dinoland’s finest masters, earning the coveted Zen Medal and making DinoLegado history!',
		team: 'The winning team',
		heading: 'Meet the Dinos who fought alongside our champion.',
		podium: 'Honour roll',
		winner: 'Champion',
		runner: 'Runner-up',
		semi: 'Semifinalist',
		congrats: 'Congratulations to all four masters on a remarkable tournament!',
		replay: 'Watch the grand final again',
		thanks:
			'## Thank you, masters\n\nEveryone on the DinoLegado team would like to thank all the players who joined this adventure, from those who took on the daily challenges to those who reached the final rounds.\n\nEvery strategy, decision and battle helped bring one of our favourite childhood competitions back to life.\n\nWe know how much time, dedication and planning goes into each team. We’ll keep listening to your feedback and working to make every tournament better.\n\nIf your journey ended early, remember that even great masters started with a loss. Each battle is a chance to learn, improve and come back stronger.\n\nThe Dojo will open its doors again. Until then, train your Dinos, refine your strategies and get ready for new challenges.\n\nToday we celebrate a champion. Tomorrow, any one of you could become a legend.',
		races: {
			'1': 'Moueffe',
			'2': 'Demon Moueffe',
			'3': 'Softpig',
			'4': 'Demon Softpig',
			'5': 'Winks',
			'6': 'Demon Winks',
			'7': 'Glidwings',
			'8': 'Demon Glidwings',
			'9': 'Castivorous',
			'10': 'Rocky',
			'11': 'Pteroz',
			'12': 'Cloudoz',
			'13': 'Sirain',
			'14': 'Hippoclamp',
			'15': 'Gorilloz',
			'16': 'Demon Gorilloz',
			'17': 'Wanwan',
			'18': 'Demon Wanwan',
			'19': 'Santaz',
			'20': 'Feross',
			'21': 'Kabuki',
			'22': 'Demon Kabuki',
			'23': 'Mahamuti',
			'24': 'Etherwasp',
			'25': 'Tofufu',
			'26': 'Quetzu',
			'27': 'Smog',
			'28': 'Tricerithumps'
		}
	},
	FR: {
		title: '% remporte le Tournoi Inter-Dojo de DinoLegado !',
		intro:
			'Après des journées d’entraînement intensif, des combats palpitants et de belles démonstrations de stratégie, le Dojo ferme ses portes et un nouveau maître entre dans la légende.\n\nFélicitations à % pour cette victoire face aux meilleurs maîtres de Dinoland ! La prestigieuse Médaille Zen vient couronner ce parcours qui restera gravé dans l’histoire de DinoLegado.',
		team: 'L’équipe victorieuse',
		heading: 'Voici les Dinos qui ont accompagné notre champion jusqu’à la victoire.',
		podium: 'Tableau d’honneur',
		winner: 'Champion',
		runner: 'Vice-champion',
		semi: 'Demi-finaliste',
		congrats: 'Bravo à ces quatre maîtres pour leur magnifique parcours !',
		replay: 'Revoir la grande finale',
		thanks:
			'## Merci à vous, maîtres\n\nToute l’équipe de DinoLegado remercie chaleureusement les joueurs qui ont pris part à cette aventure, des participants aux défis quotidiens aux maîtres qui ont atteint les derniers tours du tournoi.\n\nChaque stratégie, chaque décision et chaque combat ont redonné vie à l’une des compétitions qui ont marqué notre enfance.\n\nNous savons combien de temps, de passion et de préparation se cachent derrière chaque équipe. Nous resterons à votre écoute pour rendre chaque édition encore plus belle.\n\nSi votre parcours s’est arrêté en chemin, rappelez-vous que même les plus grands maîtres ont commencé par une défaite. Chaque combat est une occasion d’apprendre, de progresser et de revenir plus fort.\n\nLe Dojo rouvrira ses portes. En attendant, entraînez vos Dinos, peaufinez vos stratégies et préparez-vous à relever de nouveaux défis.\n\nAujourd’hui, nous célébrons un champion. Demain, chacun de vous pourrait entrer dans la légende.',
		races: {
			'1': 'Moueffe',
			'2': 'Moueffe Demon',
			'3': 'Pigmou',
			'4': 'Pigmou Demon',
			'5': 'Winks',
			'6': 'Winks Demon',
			'7': 'Planaille',
			'8': 'Planaille Demon',
			'9': 'Castivore',
			'10': 'Rocky',
			'11': 'Pteroz',
			'12': 'Nuagoz',
			'13': 'Sirain',
			'14': 'Hippoclamp',
			'15': 'Gorilloz',
			'16': 'Gorilloz Demon',
			'17': 'Wanwan',
			'18': 'Wanwan Demon',
			'19': 'Santaz',
			'20': 'Feross',
			'21': 'Kabuki',
			'22': 'Kabuki Demon',
			'23': 'Mahamuti',
			'24': 'Soufflet',
			'25': 'Toufufu',
			'26': 'Quetzu',
			'27': 'Smog',
			'28': 'Tricéragnon'
		}
	},
	DE: {
		title: '% gewinnt das Inter-Dojo-Turnier von DinoLegado!',
		intro:
			'Nach intensivem Training, spannenden Kämpfen und taktischen Meisterleistungen schließt das Dojo seine Tore. Ein neuer Meister hat den Titel errungen.\n\nHerzlichen Glückwunsch an %! Wer sich gegen die besten Meister von Dinoland durchsetzt und die begehrte Zen-Medaille gewinnt, schreibt Geschichte in DinoLegado.',
		team: 'Das Siegerteam',
		heading: 'Diese Dinos haben unseren Champion auf dem Weg zum Sieg begleitet.',
		podium: 'Ehrentafel',
		winner: 'Champion',
		runner: 'Zweiter Platz',
		semi: 'Halbfinale',
		congrats: 'Herzlichen Glückwunsch an alle vier Meister zu diesem großartigen Turnier!',
		replay: 'Das große Finale noch einmal ansehen',
		thanks:
			'## Vielen Dank, liebe Meister!\n\nDas Team von DinoLegado dankt allen, die bei diesem Abenteuer dabei waren. Unser Dank gilt allen, die sich den täglichen Herausforderungen gestellt haben, ebenso wie denen, die bis in die letzten Runden gekommen sind.\n\nMit jeder Strategie, jeder Entscheidung und jedem Kampf habt ihr einen der beliebtesten Wettbewerbe unserer Kindheit wieder zum Leben erweckt.\n\nWir wissen, wie viel Zeit, Hingabe und Planung in jedem Team stecken. Wir hören euch weiter zu und arbeiten daran, jedes Turnier noch besser zu machen.\n\nIhr seid früh ausgeschieden? Denkt daran, dass selbst große Meister mit einer Niederlage angefangen haben. Jeder Kampf ist eine Chance, dazuzulernen und stärker zurückzukehren.\n\nDas Dojo wird seine Tore wieder öffnen. Trainiert bis dahin eure Dinos, feilt an euren Strategien und bereitet euch auf neue Herausforderungen vor.\n\nHeute feiern wir einen Champion. Morgen könntet ihr selbst zur Legende werden.',
		races: {
			'1': 'Moueffe',
			'2': 'Dämonen-Moueffe',
			'3': 'Pigmou',
			'4': 'Dämonen-Pigmou',
			'5': 'Winks',
			'6': 'Dämonen-Winks',
			'7': 'Planaille',
			'8': 'Dämonen-Planaille',
			'9': 'Castivore',
			'10': 'Rocky',
			'11': 'Pteroz',
			'12': 'Nuagoz',
			'13': 'Sirain',
			'14': 'Hippoclamp',
			'15': 'Gorilloz',
			'16': 'Dämonen-Gorilloz',
			'17': 'Wanwan',
			'18': 'Dämonen-Wanwan',
			'19': 'Santaz',
			'20': 'Feross',
			'21': 'Kabuki',
			'22': 'Dämonen-Kabuki',
			'23': 'Mahamuti',
			'24': 'Soufflet',
			'25': 'Toufufu',
			'26': 'Quetzu',
			'27': 'Smog',
			'28': 'Tricéragnon'
		}
	}
};

const clean = (value: string) => value.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ').trim();
const player = { select: { name: true } } as const;

// TournamentManager stores the five knockout rounds at steps 10..14.
export async function interdojoClosing(
	tx: Pick<Prisma.TransactionClient, 'fightArchive' | 'tournamentTeam'>,
	tournamentId: string
) {
	const final = await tx.fightArchive.findFirst({
		where: { tournamentId, tournamentStep: 14 },
		select: {
			id: true,
			result: true,
			seed: true,
			steps: true,
			tournamentTeamLeftId: true,
			tournamentTeamRightId: true,
			leftUser: player,
			rightUser: player
		}
	});
	if (!final) return;
	const winner = final.result ? final.leftUser : final.rightUser;
	const runner = final.result ? final.rightUser : final.leftUser;
	const teamId = final.result ? final.tournamentTeamLeftId : final.tournamentTeamRightId;
	if (!winner?.name || !runner?.name || !teamId) return;
	const semis = await tx.fightArchive.findMany({
		where: { tournamentId, tournamentStep: 13 },
		orderBy: { id: 'asc' },
		select: { result: true, leftUser: player, rightUser: player }
	});
	const eliminated = semis.flatMap(f => {
		const loser = f.result ? f.rightUser : f.leftUser;
		return loser?.name ? [clean(loser.name)] : [];
	});
	const team = await tx.tournamentTeam.findFirst({
		where: { id: teamId, tournamentId },
		select: { representative: true, dinoz: { select: { id: true, name: true, raceId: true }, orderBy: { id: 'asc' } } }
	});
	const rep = team?.representative;
	const first = rep && typeof rep === 'object' && 'id' in rep ? rep.id : undefined;
	const dinos = (team?.dinoz ?? []).slice().sort((a, b) => Number(b.id === first) - Number(a.id === first));
	const champion = clean(winner.name);
	let hasReplay = false;
	try {
		const steps: unknown = JSON.parse(final.steps);
		hasReplay = final.seed !== 'bye' && Array.isArray(steps) && steps.length > 0;
	} catch {
		// A damaged replay must not prevent the results from being published.
	}
	return (lang: EditorialLanguage) => {
		const m = messages[lang];
		const races: Record<number, string> = m.races;
		const names = [champion, clean(runner.name), ...eliminated];
		const rows = names.map((n, i) => '- ' + (i === 0 ? m.winner : i === 1 ? m.runner : m.semi) + ' — ' + n);
		const roster = dinos.map(d => '- ' + clean(d.name) + (races[d.raceId] ? ' — ' + races[d.raceId] : ''));
		const body = [
			m.intro.replace('%', () => champion),
			...(roster.length ? ['## ' + m.team, m.heading, roster.join('\n')] : []),
			'## ' + m.podium,
			rows.join('\n'),
			...(names.length === 4 ? [m.congrats] : []),
			...(hasReplay ? ['[' + m.replay + '](/dojo/share/' + final.id + ')'] : []),
			m.thanks
		];
		return [m.title.replace('%', () => champion), body.join('\n\n')] as const;
	};
}
