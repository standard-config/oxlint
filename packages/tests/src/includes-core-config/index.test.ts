import { beforeEach, expect, test, vi } from 'vite-plus/test';

beforeEach(() => {
	vi.resetModules();
});

test('enables `typescript/no-restricted-types` in the JSX override with core', async () => {
	vi.doUnmock('@standard-config/utilities/includes-core-config');

	const { configReactBase, configReactJSXFiles } =
		await import('../../../oxlint-react/src/index.ts');

	expect(configReactBase.plugins).toContain('typescript');
	expect(configReactJSXFiles).toHaveProperty(
		['rules', 'typescript/no-restricted-types'],
		expect.arrayContaining(['error'])
	);
});

test('omits `typescript/no-restricted-types` from the JSX override without core', async () => {
	vi.doMock('@standard-config/utilities/includes-core-config', () => ({
		default: () => false,
	}));

	const { configReactBase, configReactJSXFiles } =
		await import('../../../oxlint-react/src/index.ts');

	expect(configReactBase.plugins).not.toContain('typescript');
	expect(configReactJSXFiles).not.toHaveProperty([
		'rules',
		'typescript/no-restricted-types',
	]);
});
