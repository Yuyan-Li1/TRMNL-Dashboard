import { describe, expect, it } from "vitest";
import type { FriendActivity } from "@/types/friends";
import { friendsContent } from "./friends";

// 09:00 on 18 November 2026 in Sydney
const NOW = new Date("2026-11-17T22:00:00Z");

function entry(overrides: Partial<FriendActivity>): FriendActivity {
	return {
		id: "letterboxd-review-1",
		friend: "Ana Lima",
		tmdbId: "949",
		title: "Heat",
		year: 1995,
		loggedAt: "2026-11-16T01:00:00.000Z",
		stars: 4.5,
		review: "Loud and long.",
		releaseYear: 1995,
		director: "Michael Mann",
		overview: "A crew of thieves and the detective after them.",
		posterUrl: "https://image.tmdb.org/t/p/w780/heat.jpg",
		...overrides,
	};
}

describe("friendsContent", () => {
	it("shows a Friend's entry as Friend activity with year and director, the Friend's stars and name, when it was logged and the review", () => {
		expect(friendsContent([entry({})], NOW)).toEqual([
			{
				id: "movie:949",
				medium: "movie",
				mode: "Friend activity",
				title: "Heat",
				byline: "1995, Michael Mann",
				rating: { stars: 4.5, whose: "Ana Lima" },
				facts: ["Logged yesterday"],
				text: "Loud and long.",
				activityAt: "2026-11-16T01:00:00.000Z",
				posterUrl: "https://image.tmdb.org/t/p/w780/heat.jpg",
			},
		]);
	});

	it("cuts a review to 280 characters", () => {
		const review = "word ".repeat(80).trim();
		const [candidate] = friendsContent([entry({ review })], NOW);

		expect(candidate.text).toHaveLength(282);
		expect(candidate.text?.endsWith("word...")).toBe(true);
	});

	it("shows the overview when there is no review to show", () => {
		const [candidate] = friendsContent([entry({ review: undefined })], NOW);

		expect(candidate.text).toBe(
			"A crew of thieves and the detective after them.",
		);
	});

	it("names the Friend with no stars when the entry is a review without a rating", () => {
		const [candidate] = friendsContent([entry({ stars: undefined })], NOW);

		expect(candidate.rating).toEqual({ whose: "Ana Lima" });
	});

	it("offers an entry for 14 days, and only with artwork", () => {
		const candidates = friendsContent(
			[
				entry({ id: "a", tmdbId: "1", loggedAt: "2026-11-04T01:00:00.000Z" }),
				entry({ id: "b", tmdbId: "2", loggedAt: "2026-11-03T01:00:00.000Z" }),
				entry({ id: "c", tmdbId: "3", posterUrl: undefined }),
			],
			NOW,
		);

		expect(candidates.map((candidate) => candidate.id)).toEqual(["movie:1"]);
	});

	it("offers two Friends' entries for one movie, as the same Title", () => {
		const candidates = friendsContent(
			[entry({}), entry({ id: "letterboxd-watch-2", friend: "Bo" })],
			NOW,
		);

		expect(candidates.map((candidate) => candidate.rating?.whose)).toEqual([
			"Ana Lima",
			"Bo",
		]);
		expect(new Set(candidates.map((candidate) => candidate.id)).size).toBe(1);
	});
});
