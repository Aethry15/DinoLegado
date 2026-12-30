/** Retry only a replay import. Never repeat a fight request or construct a second player. */
export async function loadFightModule<T>(load: () => Promise<T>, isActive: () => boolean): Promise<T | undefined> {
	try {
		return await load();
	} catch (error) {
		if (!isActive()) return;
		if (navigator.onLine === false) throw error;
		await new Promise(resolve => setTimeout(resolve, 600));
		if (isActive()) return load();
	}
}
