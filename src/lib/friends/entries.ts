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
