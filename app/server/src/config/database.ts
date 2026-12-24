/** Connections this process may open to the database at the same time. */
export const DATABASE_POOL_SIZE = 26;

/**
 * How those connections are shared, so that an action can always get the one it needs to finish:
 * - each player action under its account lock keeps one for the lock and may use a second one for its own work;
 * - every other transaction keeps one, sometimes only to wait for the account lock of the actions above;
 * - at least one stays free for plain queries.
 */
export const GAMEPLAY_LOCK_SLOTS = 8;
export const OTHER_TRANSACTION_SLOTS = DATABASE_POOL_SIZE - 2 * GAMEPLAY_LOCK_SLOTS - 1;
