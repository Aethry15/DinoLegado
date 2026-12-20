import type { ClanEggRank } from '../clan/clanEgg.js';

export const PREDICTION_EGG_PERCENT = 20;

export type ChampionshipPick = { matchId: number; clanId: number };

export type PredictionMatch = {
	matchId: number;
	startAt: string;
	left: { id: number; name: string };
	right: { id: number; name: string };
};

export type PredictionRecord = {
	matchId: number;
	round: number;
	createdAt: string;
	leftName: string;
	rightName: string;
	pickedName: string;
	winnerName: string | null;
	status: 'pending' | 'won' | 'missed' | 'draw' | 'claimed';
	eggRank: ClanEggRank | null;
};

export type PredictionBoard = {
	serverTime: string;
	round: number | null;
	matches: PredictionMatch[];
	currentPickId: number | null;
	history: PredictionRecord[];
};
