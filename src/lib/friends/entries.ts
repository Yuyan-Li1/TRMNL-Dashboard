import { daysSinceDay } from "@/lib/owner-day";

/**
 * A Friend's entry is kept, and eligible for the Spotlight, for this many
 * days from the day it was watched.
 */
export const FRIEND_ENTRY_DAYS = 14;

/** Whether a Friend's entry is still inside that window. */
export function isRecentEntry(
	entry: { watchedOn: string },
	now: Date,
): boolean {
	return daysSinceDay(entry.watchedOn, now) <= FRIEND_ENTRY_DAYS;
}
