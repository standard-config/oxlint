import { vi } from 'vite-plus/test';

// Keep plugin specifiers unchanged in config snapshots.
vi.mock(import('node:url'), async (importActual) => {
	const actual = await importActual();

	return {
		...actual,
		fileURLToPath: () => {
			throw new Error();
		},
	};
});
