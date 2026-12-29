/** Link of the news page that opens the one Biosha wrote. */
export const BIOSHA_NEWS_HASH = '#biosha';

/** Puts his news on the screen, once it is in the page. */
export function showBioshaNews() {
	document.querySelector('[data-news="biosha_hack"]')?.scrollIntoView({ block: 'start' });
}
