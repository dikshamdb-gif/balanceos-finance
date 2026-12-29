/** Corporate cards are hidden for now. Set to true to bring them back everywhere. */
export const CARDS_ON: boolean = false;

/** Accounts people can see and pick. Entries already made on a hidden account stay in the books. */
export const isOffered = (a: { type: string }) => CARDS_ON || a.type !== 'Corporate Card';
