import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withTimeout } from "./timeout";

describe("withTimeout", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it("gives the value of a promise that settles in time", async () => {
		await expect(withTimeout(Promise.resolve(7), "Steam")).resolves.toBe(7);
		expect(vi.getTimerCount()).toBe(0);
	});

	it("passes on the error of a promise that rejects in time", async () => {
		await expect(
			withTimeout(Promise.reject(new Error("403")), "Steam"),
		).rejects.toThrow("403");
	});

	it("rejects, naming the call, when the promise never settles", async () => {
		const waiting = withTimeout(new Promise(() => {}), "Steam library", 10_000);
		const outcome = expect(waiting).rejects.toThrow(
			"Steam library timed out after 10s",
		);
		await vi.advanceTimersByTimeAsync(10_000);
		await outcome;
	});
});
