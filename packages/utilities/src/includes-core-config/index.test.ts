import { expect, onTestFinished, test, vi } from 'vite-plus/test';
import includesCoreConfig from './index.ts';

test('detects the installed core config', () => {
	expect(includesCoreConfig()).toBe(true);
});

test('detects when the core config is unavailable', async () => {
	vi.resetModules();
	vi.doMock(import('../is-resolvable/index.ts'), () => ({
		default: (specifier: string) => specifier !== '@standard-config/oxlint',
	}));
	onTestFinished(() => {
		vi.doUnmock('../is-resolvable/index.ts');
	});

	const { default: includesCore } = await import('./index.ts');

	expect(includesCore()).toBe(false);
});
