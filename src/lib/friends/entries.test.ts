import { describe, expect, it } from "vitest";
import type { FriendEntry } from "@/types/friends";
import { isRecentEntry, withSpoilerRule } from "./entries";

// 09:00 on 18 November 2026 in Sydney
const NOW = new Date("2026-11-17T22:00:00Z");

const ENTRY: FriendEntry = {
	id: "letterboxd-review-1",
	friend: "Ana Lima",
	tmdbId: "949",
	title: "Heat",
	loggedAt: "2026-11-16T01:00:00.000Z",
	stars: 4.5,
	review: "He dies at the airport.",
	spoilers: true,
};

describe("isRecentEntry", () => {
	it("holds for 14 days from the day the Friend logged the movie, by the owner's calendar", () => {
		expect(isRecentEntry({ loggedAt: "2026-11-04T01:00:00.000Z" }, NOW)).toBe(
			true,
		);
		expect(isRecentEntry({ loggedAt: "2026-11-03T12:59:00.000Z" }, NOW)).toBe(
			false,
		);
	});
});

describe("withSpoilerRule", () => {
	it("takes the text off a spoiler review of a movie the owner has not Consumed, keeping the rating and the Friend", () => {
		expect(withSpoilerRule(ENTRY, new Set(["11"]))).toEqual({
			id: "letterboxd-review-1",
			friend: "Ana Lima",
			tmdbId: "949",
			title: "Heat",
			loggedAt: "2026-11-16T01:00:00.000Z",
			stars: 4.5,
			spoilers: true,
		});
	});

	it("keeps a spoiler review of a movie the owner has Consumed", () => {
		expect(withSpoilerRule(ENTRY, new Set(["949"])).review).toBe(
			"He dies at the airport.",
		);
	});

	it("keeps a review that is not marked, Consumed or not", () => {
		const { spoilers: _, ...unmarked } = ENTRY;
		expect(withSpoilerRule(unmarked, new Set()).review).toBe(
			"He dies at the airport.",
		);
	});
});
