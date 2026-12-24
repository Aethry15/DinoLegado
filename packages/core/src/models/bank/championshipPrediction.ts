import type { ClanEggRank } from '../clan/clanEgg.js';

export const PREDICTION_EGG_PERCENT = 20;

export const CDC_STAKE = 5000;
export type ChampionshipPick = { acceptedCost?: number; matchId: number; clanId: number };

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
	cost?: number;
	gold?: number;
	pot?: number;
	serverTime: string;
	round: number | null;
	matches: PredictionMatch[];
	currentPickId: number | null;
	history: PredictionRecord[];
};

export const DOJO_STAKE = 5000;
export type DojoBoard = PredictionBoard & { gold: number; pot: number };
export type DojoPick = { matchId: number; pickLeft: boolean };
