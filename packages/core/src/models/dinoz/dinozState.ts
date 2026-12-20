export const DINOZ_STATE = {
	frozen: 'frozen',
	sacrificed: 'sacrificed',
	selling: 'selling',
	superdom: 'superdom',
	resting: 'resting',
	unfreezing: 'unfreezing',
	clinic: 'clinic',
	/** Trabajando en la mina de las Minas de Coral hasta el final de su jornada. */
	mining: 'mining'
} as const;

export type DinozState = (typeof DINOZ_STATE)[keyof typeof DINOZ_STATE];
