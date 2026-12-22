import configReact from '@standard-config/oxlint-react';
import configStylistic from '@standard-config/oxlint-stylistic';
import { assert, beforeEach, expect, test, vi } from 'vite-plus/test';

const NO_CONFIG = () => ({ default: undefined });

beforeEach(() => {
	vi.resetModules();
	vi.doUnmock('@standard-config/oxlint-react');
	vi.doUnmock('@standard-config/oxlint-stylistic');
});

test('resolves `@standard-config/oxlint` when no supplemental configs are available', async () => {
	vi.doMock('@standard-config/oxlint-react', NO_CONFIG);
	vi.doMock('@standard-config/oxlint-stylistic', NO_CONFIG);

	const { default: configCore, defineConfig } =
		await import('@standard-config/oxlint');

	const config = defineConfig();

	expect(config).toStrictEqual(configCore);
});

test.each([
	['React', [configReact]],
	['Stylistic', [configStylistic]],
	['React and Stylistic', [configReact, configStylistic]],
] as const)('combines core with %s when installed', async (_, supplemental) => {
	if (!supplemental.includes(configReact)) {
		vi.doMock('@standard-config/oxlint-react', NO_CONFIG);
	}

	if (!supplemental.includes(configStylistic)) {
		vi.doMock('@standard-config/oxlint-stylistic', NO_CONFIG);
	}

	const { default: configCore, defineConfig } =
		await import('@standard-config/oxlint');
	const configs = [configCore, ...supplemental];
	const plugins = configs.flatMap((config) => config.plugins);

	expect(defineConfig()).toStrictEqual({
		...configCore,
		plugins: [...new Set(plugins)].toSorted(),
		jsPlugins: supplemental.flatMap((config) => config.jsPlugins),
		rules: Object.fromEntries(
			configs.flatMap((config) => Object.entries(config.rules))
		),
		overrides: configs.flatMap((config) => config.overrides),
	});
});

test('removes disabled rules from core and supplemental overrides', async () => {
	const { defineConfig } = await import('@standard-config/oxlint');
	const rules = {
		'perfectionist/sort-jsx-props': 'off',
		'typescript/no-restricted-types': 'off',
	} as const;
	const defaultOverrides = defineConfig().overrides;

	expect(defaultOverrides).toContainEqual(
		expect.objectContaining({
			rules: expect.objectContaining({
				'perfectionist/sort-jsx-props': expect.anything(),
			}),
		})
	);
	expect(defaultOverrides).toContainEqual(
		expect.objectContaining({
			rules: expect.objectContaining({
				'typescript/no-restricted-types': expect.anything(),
			}),
		})
	);

	const expectedOverrides = structuredClone(defaultOverrides);

	for (const override of expectedOverrides ?? []) {
		delete override.rules?.['perfectionist/sort-jsx-props'];
		delete override.rules?.['typescript/no-restricted-types'];
	}

	const config = defineConfig({ rules });

	expect(config.overrides).toStrictEqual(expectedOverrides);
});

test('keeps exemptions when enabling `typescript/no-restricted-types` at the top level', async () => {
	const { defineConfig } = await import('@standard-config/oxlint');
	const rule = 'typescript/no-restricted-types';
	const defaultOverrides = defineConfig().overrides;
	const exemptions = defaultOverrides?.filter(
		(override) => override.rules?.[rule] === 'off'
	);

	expect(defaultOverrides).toContainEqual(
		expect.objectContaining({
			rules: expect.objectContaining({
				[rule]: ['error', expect.anything()],
			}),
		})
	);
	expect(exemptions).toHaveLength(3);

	const config = defineConfig({ rules: { [rule]: 'error' } });

	expect(
		config.overrides?.filter((override) => rule in (override.rules ?? {}))
	).toStrictEqual(exemptions);
});

test('propagates errors from loading an installed supplemental config', async () => {
	const error = new Error('foo');

	vi.doMock('@standard-config/oxlint-react', () => {
		throw error;
	});

	const result: unknown = await import('@standard-config/oxlint').catch(
		(caughtError: unknown) => caughtError
	);

	assert.instanceOf(result, Error);

	expect(result.cause).toBe(error);
});
