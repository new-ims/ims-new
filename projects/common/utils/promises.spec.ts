import { afterEach, describe, expect, it, vi } from 'vitest';
import { Promises } from './promises';

describe('Promises.delay', () => {
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('logs the description immediately and resolves after the requested delay', async () => {
        vi.useFakeTimers();
        const log = vi.spyOn(console, 'log').mockImplementation(() => {});
        let resolved = false;

        const delay = Promises.delay(300, 'Loading data').then(() => {
            resolved = true;
        });

        expect(log).toHaveBeenCalledExactlyOnceWith('Loading data');
        await vi.advanceTimersByTimeAsync(299);
        expect(resolved).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        await delay;
        expect(resolved).toBe(true);
    });
});
