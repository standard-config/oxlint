import '@standard-config/utilities/mocks/resolve-plugin';
import { beforeEach, expect, test, vi } from 'vite-plus/test';

const NO_CONFIG = () => ({ default: undefined });

beforeEach(() => {
	vi.resetModules();
});

test('resolves `@standard-config/oxlint` when no supplemental configs are available', async () => {
	vi.doMock('@standard-config/oxlint-react', NO_CONFIG);
	vi.doMock('@standard-config/oxlint-stylistic', NO_CONFIG);

	const { default: configCore, defineConfig } =
		await import('@standard-config/oxlint');

	const config = defineConfig();

	expect(config).toStrictEqual(configCore);
});

test('resolves `@standard-config/oxlint-react` when it’s available', async () => {
	vi.doUnmock('@standard-config/oxlint-react');
	vi.doMock('@standard-config/oxlint-stylistic', NO_CONFIG);

	const { defineConfig } = await import('@standard-config/oxlint');

	const config = defineConfig();

	expect(config).toMatchSnapshot();
});

test('resolves `@standard-config/oxlint-stylistic` when it’s available', async () => {
	vi.doMock('@standard-config/oxlint-react', NO_CONFIG);
	vi.doUnmock('@standard-config/oxlint-stylistic');

	const { defineConfig } = await import('@standard-config/oxlint');

	const config = defineConfig();

	expect(config).toMatchSnapshot();
});

test('resolves all available supplemental configs by default', async () => {
	vi.doUnmock('@standard-config/oxlint-react');
	vi.doUnmock('@standard-config/oxlint-stylistic');

	const { defineConfig } = await import('@standard-config/oxlint');

	const config = defineConfig();

	expect(config).toMatchSnapshot();
});

test('removes disabled rules from core and supplemental overrides', async () => {
	vi.doUnmock('@standard-config/oxlint-react');
	vi.doUnmock('@standard-config/oxlint-stylistic');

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

test('propagates errors from loading an installed supplemental config', async () => {
	const error = new Error('foo');

	vi.doMock('@standard-config/oxlint-react', () => {
		throw error;
	});
	vi.doMock('@standard-config/oxlint-stylistic', NO_CONFIG);

	const result: unknown = await import('@standard-config/oxlint').catch(
		(caughtError: unknown) => caughtError
	);

	expect(result).toBeInstanceOf(Error);
	expect((result as Error).cause).toBe(error);
});
