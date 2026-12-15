import { describe, expect, it } from "vitest";
import type { HomeStatus } from "@/lib/home/status";
import { healthChecks, tokenExpiry } from "./checks";
import { type DailyStatus, nextDailyStatus } from "./daily";
import type { RefreshStatus, SourceHealth } from "./status";

const NOW = new Date("2026-11-18T01:00:00Z"); // the 18th in Sydney
const FAILING_SINCE = "2026-11-18T00:15:00Z";

function status(overrides: Partial<RefreshStatus> = {}): RefreshStatus {
	return { lastSuccessAt: NOW.toISOString(), sources: {}, ...overrides };
}

function failing(
	runs: number,
	extra: Partial<SourceHealth> = {},
): SourceHealth {
	return { failuresInARow: runs, failingSince: FAILING_SINCE, ...extra };
}

function check(id: string, from: RefreshStatus, now = NOW) {
	return healthChecks(from, now).find((entry) => entry.id === id);
}

describe("healthChecks", () => {
	it("checks every source and Catalog, both dated tokens and the home server", () => {
		expect(healthChecks(status(), NOW).map((entry) => entry.id)).toEqual([
			"vercel:steam",
			"vercel:xbox",
			"vercel:psn",
			"vercel:switch",
			"vercel:letterboxd",
			"vercel:trakt",
			"vercel:tmdb",
			"vercel:igdb",
			"vercel:psn-expiry",
			"vercel:nintendo-expiry",
			"vercel:home-heartbeat",
			"vercel:daily",
		]);
	});

	it("keeps a source silent for three failed runs in a row", () => {
		const steam = check(
			"vercel:steam",
			status({ sources: { steam: failing(3) } }),
		);

		expect(steam).toEqual({
			id: "vercel:steam",
			label: "Steam",
			failure: null,
		});
	});

	it("fails a source at four failed runs in a row, since the first", () => {
		const tmdb = check(
			"vercel:tmdb",
			status({ sources: { tmdb: failing(4) } }),
		);

		expect(tmdb?.failure).toEqual({
			what: "TMDB read failing",
			since: FAILING_SINCE,
		});
	});

	it("fails a rejected token on the first run, with its fix", () => {
		const psn = check(
			"vercel:psn",
			status({ sources: { psn: failing(1, { rejected: true }) } }),
		);

		expect(psn?.failure?.what).toBe("PSN NPSSO rejected");
		expect(psn?.failure?.since).toBe(FAILING_SINCE);
		expect(psn?.failure?.fix).toContain("PSN_NPSSO");
	});

	it("dates the PSN token's expiry 60 days after its fingerprint changed", () => {
		const from = status({
			npsso: { fingerprint: "aaaa", changedOn: "2026-11-18" },
		});

		expect(tokenExpiry("psn", from)).toBe("2027-01-17");
		expect(tokenExpiry("switch", from)).toBe("2028-11-16");
		expect(tokenExpiry("trakt", from)).toBeUndefined();
		expect(tokenExpiry("psn", status())).toBeUndefined();
	});

	it.each([
		["2027-01-02T01:00:00Z", null], // 15 days before
		[
			"2027-01-03T01:00:00Z",
			"PSN NPSSO expires within 14 days, on 17 Jan 2027",
		],
		[
			"2027-01-13T01:00:00Z",
			"PSN NPSSO expires within 14 days, on 17 Jan 2027",
		],
		["2027-01-14T01:00:00Z", "PSN NPSSO expires within 3 days, on 17 Jan 2027"],
		["2027-01-20T01:00:00Z", "PSN NPSSO expires within 3 days, on 17 Jan 2027"],
	])("on %s the PSN expiry Alert is %s", (now, what) => {
		const expiry = check(
			"vercel:psn-expiry",
			status({ npsso: { fingerprint: "aaaa", changedOn: "2026-11-18" } }),
			new Date(now),
		);

		expect(expiry?.oneOff).toBe(true);
		// The label is shown on the public status strip: no token names
		expect(expiry?.label).toBe("PSN");
		expect(expiry?.failure?.what ?? null).toBe(what);
	});

	it("alerts before the Nintendo session token's fixed expiry day", () => {
		const expiry = check(
			"vercel:nintendo-expiry",
			status(),
			new Date("2028-11-05T01:00:00Z"),
		);

		expect(expiry?.failure?.what).toBe(
			"Nintendo session token expires within 14 days, on 16 Nov 2028",
		);
	});

	it("fails a home server heartbeat more than an hour old, since that heartbeat", () => {
		const home = (heartbeatAt: string): HomeStatus => ({
			heartbeatAt,
			commit: "abc1234",
			jobs: {
				goodreads: { failuresInARow: 0 },
				"goodreads-progress": { failuresInARow: 0 },
				friends: { failuresInARow: 0 },
				consumed: { failuresInARow: 0 },
				"code-update": { failuresInARow: 0 },
				snapshot: { failuresInARow: 0 },
			},
		});
		const heartbeat = (from: HomeStatus | null) =>
			healthChecks(status(), NOW, from).find(
				(entry) => entry.id === "vercel:home-heartbeat",
			);
		expect(heartbeat(home("2026-11-18T00:15:00Z"))?.failure).toBeNull();
		expect(heartbeat(home("2026-11-17T23:45:00Z"))).toEqual({
			id: "vercel:home-heartbeat",
			label: "Home server",
			failure: {
				what: "Home server heartbeat Stale",
				since: "2026-11-17T23:45:00Z",
			},
		});
		// Before the Collector is set up there is nothing to be Stale
		expect(heartbeat(null)?.failure).toBeNull();
	});

	it("fails the daily run once its last clean run is over 50 hours old", () => {
		const daily = (from: DailyStatus | null) =>
			healthChecks(status(), NOW, null, from).find(
				(entry) => entry.id === "vercel:daily",
			)?.failure;
		const clean = (at: string): DailyStatus => ({
			lastRunAt: at,
			lastSuccessAt: at,
			errors: [],
		});

		// Before the daily run has ever run there is nothing to be Stale
		expect(daily(null)).toBeNull();
		expect(daily(clean("2026-11-15T23:30:00Z"))).toBeNull();
		// It has stopped running: GitHub disabled the schedule, say
		expect(daily(clean("2026-11-15T22:30:00Z"))).toEqual({
			what: "Daily run Stale",
			since: "2026-11-15T22:30:00Z",
		});
		// It runs, with an error each time
		expect(
			daily({
				lastRunAt: "2026-11-17T15:07:00Z",
				lastSuccessAt: "2026-11-14T15:07:00Z",
				failingSince: "2026-11-15T15:07:00Z",
				errors: ["History (psn): 500"],
			}),
		).toEqual({ what: "Daily run failing", since: "2026-11-15T15:07:00Z" });
		// One bad run is not yet a failure
		expect(
			daily({
				lastRunAt: "2026-11-17T15:07:00Z",
				lastSuccessAt: "2026-11-16T15:07:00Z",
				failingSince: "2026-11-17T15:07:00Z",
				errors: ["History (psn): 500"],
			}),
		).toBeNull();
	});
});

describe("nextDailyStatus", () => {
	it("keeps the last clean run and when the errors began, until a run is clean again", () => {
		const first = nextDailyStatus(null, [], new Date("2026-11-16T15:07:00Z"));
		const second = nextDailyStatus(
			first,
			["Picks: 500"],
			new Date("2026-11-17T15:07:00Z"),
		);
		const third = nextDailyStatus(
			second,
			["History (psn): 500"],
			new Date("2026-11-18T15:07:00Z"),
		);
		expect(third).toEqual({
			lastRunAt: "2026-11-18T15:07:00.000Z",
			lastSuccessAt: "2026-11-16T15:07:00.000Z",
			failingSince: "2026-11-17T15:07:00.000Z",
			errors: ["History (psn): 500"],
		});
		expect(
			nextDailyStatus(third, [], new Date("2026-11-19T15:07:00Z")),
		).toEqual({
			lastRunAt: "2026-11-19T15:07:00.000Z",
			lastSuccessAt: "2026-11-19T15:07:00.000Z",
			errors: [],
		});
	});
});
