import { describe, expect, it } from "vitest";
import { openDatabase } from "../db";
import {
	diaryFeed,
	followingPage,
	type MarkupEntry,
	type MarkupPerson,
} from "./markup";
import { homeFriends, readFriends } from "./read";

const T0 = new Date("2026-11-18T01:00:00Z"); // the 18th in Sydney
const SIX_HOURS = 6 * 60 * 60 * 1000;

const ANA: MarkupPerson = { username: "ana", name: "Ana Lima" };
const BO: MarkupPerson = { username: "bo", name: "Bo" };

/** Letterboxd as the owner's following list and Friends' diaries stand. */
function letterboxd() {
	const world = {
		db: openDatabase(":memory:"),
		following: [] as MarkupPerson[],
		diaries: {} as Record<string, MarkupEntry[]>,
		/** Paths that answer with an error */
		down: [] as string[],
		/** What the following page answers instead, when set */
		followingAnswer: undefined as string | undefined,
		requests: [] as string[],
		async poll(now: Date, username: string | undefined = "owner") {
			await readFriends(
				{
					db: world.db,
					username,
					pause: async () => {},
					fetchText: async (address) => {
						const { pathname } = new URL(address);
						world.requests.push(pathname);
						if (world.down.includes(pathname)) {
							throw new Error(`Letterboxd answered 503 for ${pathname}`);
						}
						if (pathname === "/owner/following/") {
							return (
								world.followingAnswer ?? followingPage("owner", world.following)
							);
						}
						const person = world.following.find(
							(each) => pathname === `/${each.username}/rss/`,
						);
						if (person) {
							return diaryFeed(
								person.name,
								world.diaries[person.username] ?? [],
							);
						}
						throw new Error(`Unexpected request ${address}`);
					},
				},
				now,
			);
		},
		entries(now: Date = T0) {
			return homeFriends(world.db, now)?.entries ?? [];
		},
		titles(now: Date = T0) {
			return world.entries(now).map((entry) => entry.title);
		},
	};
	return world;
}

describe("readFriends", () => {
	it("publishes nothing until Letterboxd has been read", () => {
		expect(homeFriends(letterboxd().db, T0)).toBeNull();
	});

	it("publishes each Friend's rated or reviewed entries with the Friend's name", async () => {
		const world = letterboxd();
		world.following = [ANA, BO];
		world.diaries.ana = [
			{
				id: 1,
				title: "Heat",
				loggedAt: "2026-11-16T01:00:00.000Z",
				stars: 4.5,
				review: "<p>Loud &amp; long.</p>",
			},
		];
		world.diaries.bo = [
			{ id: 2, title: "Ran", loggedAt: "2026-11-17T01:00:00.000Z" },
		];
		world.diaries.bo.push({
			id: 3,
			title: "Tár",
			loggedAt: "2026-11-15T01:00:00.000Z",
			stars: 3,
		});
		await world.poll(T0);

		expect(homeFriends(world.db, T0)).toEqual({
			readAt: T0.toISOString(),
			entries: [
				{
					id: "letterboxd-review-1",
					friend: "Ana Lima",
					tmdbId: "1001",
					title: "Heat",
					year: 2024,
					loggedAt: "2026-11-16T01:00:00.000Z",
					stars: 4.5,
					review: "Loud & long.",
					imageUrl:
						"https://a.ltrbxd.com/resized/film-poster/film-1-0-600-0-900-crop.jpg?v=27bf7ba446",
				},
				{
					id: "letterboxd-watch-3",
					friend: "Bo",
					tmdbId: "1003",
					title: "Tár",
					year: 2024,
					loggedAt: "2026-11-15T01:00:00.000Z",
					stars: 3,
					imageUrl:
						"https://a.ltrbxd.com/resized/film-poster/film-3-0-600-0-900-crop.jpg?v=27bf7ba446",
				},
			],
		});
	});

	it("says when a review is marked as containing spoilers", async () => {
		const world = letterboxd();
		world.following = [ANA];
		world.diaries.ana = [
			{
				id: 1,
				title: "Heat",
				loggedAt: "2026-11-16T01:00:00.000Z",
				review: "<p>He dies.</p>",
				spoilers: true,
			},
		];
		await world.poll(T0);
		expect(world.entries()[0]).toMatchObject({
			review: "He dies.",
			spoilers: true,
		});
	});

	it("leaves out an entry that is not a movie on TMDB", async () => {
		const world = letterboxd();
		world.following = [ANA];
		world.diaries.ana = [
			{
				id: 1,
				title: "Home video",
				loggedAt: "2026-11-16T01:00:00.000Z",
				stars: 4,
				tmdbId: null,
			},
			{
				id: 2,
				title: "Severance",
				loggedAt: "2026-11-16T01:00:00.000Z",
				stars: 5,
				tmdbShowId: "95396",
			},
		];
		await world.poll(T0);
		expect(world.entries()).toEqual([]);
	});

	it("keeps an entry for 14 days from the owner's day it was logged", async () => {
		const world = letterboxd();
		world.following = [ANA];
		world.diaries.ana = [
			{ id: 1, title: "Kept", loggedAt: "2026-11-04T01:00:00.000Z", stars: 4 },
			{
				id: 2,
				title: "Too old",
				loggedAt: "2026-11-03T01:00:00.000Z",
				stars: 4,
			},
		];
		await world.poll(T0);
		expect(world.titles()).toEqual(["Kept"]);
		// Without another read, it leaves once it is too old
		expect(world.titles(new Date("2026-11-19T01:00:00Z"))).toEqual([]);
	});

	it("follows an entry the Friend edits or deletes", async () => {
		const world = letterboxd();
		world.following = [ANA];
		world.diaries.ana = [
			{ id: 1, title: "Heat", loggedAt: "2026-11-16T01:00:00.000Z", stars: 4 },
			{ id: 2, title: "Ran", loggedAt: "2026-11-15T01:00:00.000Z", stars: 5 },
		];
		await world.poll(T0);
		world.diaries.ana = [
			{ id: 1, title: "Heat", loggedAt: "2026-11-16T01:00:00.000Z", stars: 2 },
		];
		await world.poll(new Date(T0.getTime() + SIX_HOURS));
		expect(world.entries()).toMatchObject([{ title: "Heat", stars: 2 }]);
	});

	it("drops the entries of someone the owner no longer follows", async () => {
		const world = letterboxd();
		world.following = [ANA, BO];
		world.diaries.ana = [
			{ id: 1, title: "Heat", loggedAt: "2026-11-16T01:00:00.000Z", stars: 4 },
		];
		world.diaries.bo = [
			{ id: 2, title: "Ran", loggedAt: "2026-11-15T01:00:00.000Z", stars: 5 },
		];
		await world.poll(T0);
		world.following = [BO];
		await world.poll(new Date(T0.getTime() + SIX_HOURS));
		expect(world.titles()).toEqual(["Ran"]);
		expect(world.requests.slice(-2)).toEqual(["/owner/following/", "/bo/rss/"]);
	});

	it("fails and keeps the last good entries when the following page cannot be read", async () => {
		const world = letterboxd();
		world.following = [ANA];
		world.diaries.ana = [
			{ id: 1, title: "Heat", loggedAt: "2026-11-16T01:00:00.000Z", stars: 4 },
		];
		await world.poll(T0);

		world.down = ["/owner/following/"];
		await expect(world.poll(T0)).rejects.toThrow("503");
		world.down = [];
		world.followingAnswer = "<html><body>Just a moment...</body></html>";
		await expect(world.poll(T0)).rejects.toThrow("not a following page");
		// The page as it is when nobody is followed
		world.followingAnswer = followingPage("owner", []);
		await expect(world.poll(T0)).rejects.toThrow("now has none");

		expect(world.titles()).toEqual(["Heat"]);
	});

	it("fails when one Friend's feed cannot be read, keeping that Friend's last good entries and reading the rest", async () => {
		const world = letterboxd();
		world.following = [ANA, BO];
		world.diaries.ana = [
			{ id: 1, title: "Heat", loggedAt: "2026-11-16T01:00:00.000Z", stars: 4 },
		];
		await world.poll(T0);

		world.down = ["/ana/rss/"];
		world.diaries.ana = [];
		world.diaries.bo = [
			{ id: 2, title: "Ran", loggedAt: "2026-11-15T01:00:00.000Z", stars: 5 },
		];
		await expect(world.poll(T0)).rejects.toThrow("ana");
		expect(world.titles()).toEqual(["Heat", "Ran"]);
	});

	it("reads nothing and fails when the owner's Letterboxd name is not set", async () => {
		const world = letterboxd();
		await expect(world.poll(T0, "")).rejects.toThrow("LETTERBOXD_USERNAME");
		expect(world.requests).toEqual([]);
	});

	it("is content with an owner who follows nobody", async () => {
		const world = letterboxd();
		await world.poll(T0);
		expect(homeFriends(world.db, T0)).toEqual({
			entries: [],
			readAt: T0.toISOString(),
		});
	});
});
