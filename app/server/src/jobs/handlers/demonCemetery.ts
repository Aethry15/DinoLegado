import { purgeDemonCemetery } from '../../Shop/Service/demonCemetery.service.js';

export async function demonCemeteryJob(log: { info: Function }) {
	const deleted = await purgeDemonCemetery();
	if (deleted.length > 0) {
		log.info({ category: 'jobs', action: 'demon_cemetery_purged', dinozIds: deleted }, 'Sacrificed Dinoz deleted');
	}
}
