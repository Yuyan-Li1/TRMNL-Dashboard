import { daysSinceDay, ownerDay } from "@/lib/owner-day";

/**
 * A Friend's entry is kept, and eligible for the Spotlight, for this many
 * days from the day it was logged. A movie watched long ago and logged
 * today is today's entry.
 */
export const FRIEND_ENTRY_DAYS = 14;

/** Whether a Friend's entry is still inside that window, by the owner's calendar. */
export function isRecentEntry(entry: { loggedAt: string }, now: Date): boolean {
	return (
		daysSinceDay(ownerDay(new Date(entry.loggedAt)), now) <= FRIEND_ENTRY_DAYS
	);
}

/**
 * The spoiler rule: a review marked as containing spoilers keeps its text
 * only when the owner has Consumed the movie. Otherwise the entry goes on
 * with its rating and the Friend's name alone.
 */
export function withSpoilerRule<
	T extends { tmdbId: string; review?: string; spoilers?: true },
>(entry: T, consumedTmdbIds: ReadonlySet<string>): T {
	if (!entry.spoilers || consumedTmdbIds.has(entry.tmdbId)) {
		return entry;
	}
	const { review: _, ...rest } = entry;
	return rest as T;
}
