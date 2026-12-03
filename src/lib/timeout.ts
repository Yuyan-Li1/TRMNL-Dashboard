/** How long one request to a source or Catalog may take. */
export const FETCH_TIMEOUT_MS = 10_000;

/**
 * Give up on a promise that has not settled in time, for a library call
 * that takes no abort signal. The call itself is not stopped: the wait is.
 */
export async function withTimeout<T>(
	promise: Promise<T>,
	what: string,
	ms: number = FETCH_TIMEOUT_MS,
): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<never>((_, reject) => {
		timer = setTimeout(
			() => reject(new Error(`${what} timed out after ${ms / 1000}s`)),
			ms,
		);
	});
	try {
		return await Promise.race([promise, timeout]);
	} finally {
		clearTimeout(timer);
	}
}
