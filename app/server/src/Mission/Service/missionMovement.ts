import { getMissionDefinitionByKey } from '../Controller/mission.registry.js';

type Member = {
	id: number;
	leaderId: number | null;
	life: number;
	state: string | null;
	missions?: { missionKey: string; progression: number; isCompleted: boolean; updatedAt?: Date }[];
};

export function isPartyWaitingForMission(members: Member[], leaderId: number, now = Date.now()): boolean {
	return members.some(member => {
		if (member.id !== leaderId && (member.leaderId !== leaderId || member.life <= 0 || member.state !== null))
			return false;
		const mission = member.missions?.find(row => !row.isCompleted);
		if (!mission) return false;
		const goal = getMissionDefinitionByKey(mission.missionKey).goals[mission.progression];
		return goal?.type === 'WAIT' && (!mission.updatedAt || now < mission.updatedAt.getTime() + goal.duration * 1000);
	});
}
