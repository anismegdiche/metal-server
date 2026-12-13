//
import { Semaphore } from "./Semaphore"

/**
 * Bounds concurrent async work and exposes the outstanding (queued + running) count.
 * The count is used by the AI autoscale signal.
 */
export class BoundedDispatcher {
	private pending = 0
	private readonly sem: Semaphore
	constructor(concurrency: number) {
		this.sem = new Semaphore(Math.max(1, concurrency))
	}
	async run<T>(fn: () => Promise<T>): Promise<T> {
		this.pending += 1
		try {
			await this.sem.Acquire()
			try {
				return await fn()
			} finally {
				this.sem.Release()
			}
		} finally {
			this.pending = Math.max(0, this.pending - 1)
		}
	}
	getPending(): number {
		return this.pending
	}
}
