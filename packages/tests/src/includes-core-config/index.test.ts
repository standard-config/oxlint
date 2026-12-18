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
	vi.doMock(
		import('@standard-config/utilities/includes-core-config'),
		() => ({
			default: () => false,
		})
	);

	const { configReactBase, configReactJSXFiles } =
		await import('../../../oxlint-react/src/index.ts');

	expect(configReactBase.plugins).not.toContain('typescript');
	expect(configReactJSXFiles).not.toHaveProperty([
		'rules',
		'typescript/no-restricted-types',
	]);
});

test('disables `typescript/no-restricted-types` in the test file override with core', async () => {
	vi.doUnmock('@standard-config/utilities/includes-core-config');

	const { configReactTestFiles } =
		await import('../../../oxlint-react/src/index.ts');

	expect(configReactTestFiles).toHaveProperty(
		['rules', 'typescript/no-restricted-types'],
		'off'
	);
});

test('omits TypeScript rules from every React override without core', async () => {
	vi.doMock(
		import('@standard-config/utilities/includes-core-config'),
		() => ({
			default: () => false,
		})
	);

	const { configReactTestFiles, default: configReact } =
		await import('../../../oxlint-react/src/index.ts');

	expect(configReactTestFiles).not.toHaveProperty([
		'rules',
		'typescript/no-restricted-types',
	]);

	const ruleNames = (configReact.overrides ?? []).flatMap((override) =>
		Object.keys(override.rules ?? {})
	);

	expect(ruleNames).not.toHaveLength(0);
	expect(
		ruleNames.filter((ruleName) => ruleName.startsWith('typescript/'))
	).toStrictEqual([]);
});
