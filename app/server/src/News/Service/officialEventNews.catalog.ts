import { christmasStart, christmasEnd } from './christmasCopy.js';
import { z } from 'zod';

import type { EditorialLanguage } from '../Schema/officialNews.schema.js';

export const officialEventNamespace = 'official-event-';

export const officialEventSources = z.array(z.enum(['birthday', 'christmas', 'easter', 'monster-hunt', 'dojo-tournament']));
export type OfficialEventSources = z.infer<typeof officialEventSources>;

type Copy = Record<EditorialLanguage, readonly [title: string, content: string]>;
type Announcement = { source: OfficialEventSources[number]; type: string; copy: Copy };

export const eventAnnouncements = {
	'birthday-start': {
		source: 'birthday',
		type: 'event_birthday',
		copy: {
			ES: ['Aniversario de DinoLegado', 'Comenzó la celebración del aniversario.'],
			EN: ['DinoLegado anniversary', 'The anniversary celebration has begun.'],
			FR: ['Anniversaire de DinoLegado', 'Les festivités de l’anniversaire ont commencé.'],
			DE: ['Jubiläum von DinoLegado', 'Die Jubiläumsfeier hat begonnen.']
		}
	},
	'christmas-start': {
		source: 'christmas',
		type: 'event_christmas',
		copy: christmasStart
	},
	'christmas-end': {
		source: 'christmas',
		type: 'event_christmas',
		copy: christmasEnd
	},
	'easter-start': {
		source: 'easter',
		type: 'event_easter',
		copy: {
			ES: ['Comienza el evento de Pascua', 'Ya está disponible el evento de Pascua de DinoLegado.'],
			EN: ['The Easter event begins', 'The DinoLegado Easter event is now available.'],
			FR: ['L’événement de Pâques commence', 'L’événement de Pâques de DinoLegado est désormais disponible.'],
			DE: ['Das Osterevent beginnt', 'Das Osterevent von DinoLegado ist jetzt verfügbar.']
		}
	},
	'monster-hunt-start': {
		source: 'monster-hunt',
		type: 'monster_hunt_start',
		copy: {
			ES: ['Comienza la Cacería de Monstruos', 'La nueva edición está en marcha. Consulta el evento en el juego.'],
			EN: ['The Monster Hunt begins', 'The new edition is underway. Visit the event in-game.'],
			FR: ['La Chasse aux monstres commence', 'La nouvelle édition est en cours. Consultez l’événement en jeu.'],
			DE: ['Die Monsterjagd beginnt', 'Die neue Runde läuft. Die Details findest du im Spiel.']
		}
	},
	'monster-hunt-end': {
		source: 'monster-hunt',
		type: 'monster_hunt_end',
		copy: {
			ES: ['Termina la Cacería de Monstruos', 'Puedes consultar la clasificación final en el juego.'],
			EN: ['The Monster Hunt ends', 'The final standings are available in-game.'],
			FR: ['Fin de la Chasse aux monstres', 'Le classement final est disponible en jeu.'],
			DE: ['Die Monsterjagd endet', 'Die Endwertung ist im Spiel verfügbar.']
		}
	},
	'dojo-start': {
		source: 'dojo-tournament',
		type: 'tid_start',
		copy: {
			ES: ['Nueva edición del torneo de dojos', 'Consulta el torneo en el juego para ver el calendario de la edición.'],
			EN: ['New dojo tournament', 'Visit the tournament in-game to see the schedule.'],
			FR: ['Nouveau tournoi des dojos', 'Consultez le tournoi en jeu pour connaître le calendrier.'],
			DE: ['Neues Dojo-Turnier', 'Den Zeitplan findest du im Turnierbereich des Spiels.']
		}
	},
	'dojo-end': {
		source: 'dojo-tournament',
		type: 'tid_end',
		copy: {
			ES: ['Termina el torneo de dojos', 'Los resultados de la edición están disponibles en el juego.'],
			EN: ['The dojo tournament ends', 'The tournament results are available in-game.'],
			FR: ['Fin du tournoi des dojos', 'Les résultats du tournoi sont disponibles en jeu.'],
			DE: ['Das Dojo-Turnier endet', 'Die Turnierergebnisse sind im Spiel verfügbar.']
		}
	}
} as const satisfies Record<string, Announcement>;

export type EventAnnouncement = keyof typeof eventAnnouncements;
