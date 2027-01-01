export const BIOSHA_NEWS_HASH = '#biosha';
export const WAND_DUEL_NEWS_HASH = '#duelo';

/** Type of the news that each of those links of the news page opens. */
export const EVENT_NEWS: Record<string, string | undefined> = {
	[BIOSHA_NEWS_HASH]: 'biosha_hack',
	[WAND_DUEL_NEWS_HASH]: 'wand_duel_teaser'
};

/** Puts a news on the screen, once it is in the page. */
export function showEventNews(type: string) {
	document.querySelector(`[data-news="${type}"]`)?.scrollIntoView({ block: 'start' });
}
