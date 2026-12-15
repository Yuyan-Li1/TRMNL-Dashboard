import { isRecentEntry } from "@/lib/friends/entries";
import type { FriendActivity } from "@/types/friends";
import { cutText, formatWhen } from "./format";
import type { SpotlightCandidate } from "./types";

/** A Friend's review is cut to this many characters. */
const REVIEW_LENGTH = 280;

/**
 * What the Friends contribute to the screen: each entry of the last 14 days
 * that has artwork, as Friend activity, with the Friend's rating and name,
 * when it was logged and the review. An entry with no review to show, or
 * whose review the spoiler rule took off, shows the Catalog description.
 *
 * Friend activity is for the Spotlight only: it never reaches a Medium card
 * and is never the pick when nothing is eligible.
 */
export function friendsContent(
	entries: FriendActivity[],
	now: Date,
): SpotlightCandidate[] {
	return entries.flatMap((entry): SpotlightCandidate[] => {
		if (!entry.posterUrl || !isRecentEntry(entry, now)) {
			return [];
		}
		return [
			{
				// The movie's own id, shared with the owner's diary and with
				// another Friend's entry, so the Spotlight is not the same movie
				// twice in a row whichever of them logged it
				id: `movie:${entry.tmdbId}`,
				medium: "movie",
				mode: "Friend activity",
				title: entry.title,
				byline: [entry.releaseYear ?? entry.year, entry.director]
					.filter(Boolean)
					.join(", "),
				rating:
					entry.stars !== undefined
						? { stars: entry.stars, whose: entry.friend }
						: { whose: entry.friend },
				facts: [`Logged ${formatWhen(entry.loggedAt, now)}`],
				text: entry.review
					? cutText(entry.review, REVIEW_LENGTH)
					: entry.overview,
				activityAt: entry.loggedAt,
				posterUrl: entry.posterUrl,
			},
		];
	});
}
