export type FightText =
	| {
			type: 'message' | 'announce';
			text: string;
			/** Shown over the fight like the name of this fighter's skill, without waiting for the player's click. */
			announcerFid?: number;
	  }
	| {
			type: 'talk';
			text: string;
			speakerFid: number;
	  };
