import type { OxlintConfig } from 'oxlint';
import { expect, expectTypeOf, test } from 'vite-plus/test';
import mergeConfig from './index.ts';

test('returns an Oxlint config', () => {
	expectTypeOf(mergeConfig).returns.toEqualTypeOf<OxlintConfig>();
});

test('merges two empty configs', () => {
	expect(mergeConfig({}, {})).toStrictEqual({});
});

test('combines arrays and rules from both configs', () => {
	const result = mergeConfig(
		{
			ignorePatterns: ['coverage/**'],
			plugins: ['eslint'],
			rules: {
				'eslint/func-names': 'off',
				'eslint/func-style': [
					'error',
					'declaration',
					{ allowArrowFunctions: true },
				],
			},
		},
		{
			ignorePatterns: ['fixtures/**'],
			plugins: ['eslint', 'unicorn'],
			rules: {
				'eslint/arrow-body-style': 'off',
				'eslint/func-style': 'off',
			},
		}
	);

	expect(result).toStrictEqual({
		ignorePatterns: ['coverage/**', 'fixtures/**'],
		plugins: ['eslint', 'unicorn'],
		rules: {
			'eslint/arrow-body-style': 'off',
			'eslint/func-names': 'off',
			'eslint/func-style': 'off',
		},
	});
});

test('sorts combined plugins', () => {
	expect(
		mergeConfig({ plugins: ['unicorn'] }, { plugins: ['eslint'] })
	).toStrictEqual({ plugins: ['eslint', 'unicorn'] });
});

test('removes repeated object entries from combined arrays', () => {
	const result = mergeConfig(
		{
			jsPlugins: [
				{ name: 'react-x', specifier: '@eslint-react/eslint-plugin' },
			],
		},
		{
			jsPlugins: [
				{ name: 'react-x', specifier: '@eslint-react/eslint-plugin' },
			],
		}
	);

	expect(result).toStrictEqual({
		jsPlugins: [
			{ name: 'react-x', specifier: '@eslint-react/eslint-plugin' },
		],
	});
});

test('keeps the last of repeated entries to preserve override precedence', () => {
	const result = mergeConfig(
		{
			overrides: [
				{
					files: ['**/*.test.ts'],
					rules: { 'eslint/no-console': 'off' },
				},
				{ files: ['**/*.ts'], rules: { 'eslint/no-console': 'error' } },
			],
		},
		{
			overrides: [
				{
					files: ['**/*.test.ts'],
					rules: { 'eslint/no-console': 'off' },
				},
			],
		}
	);

	expect(result).toStrictEqual({
		overrides: [
			{ files: ['**/*.ts'], rules: { 'eslint/no-console': 'error' } },
			{ files: ['**/*.test.ts'], rules: { 'eslint/no-console': 'off' } },
		],
	});
});

test('keeps a negated pattern after the pattern it overrides', () => {
	const result = mergeConfig(
		{ ignorePatterns: ['foo/**'] },
		{ ignorePatterns: ['!foo/bar.ts'] }
	);

	expect(result).toStrictEqual({ ignorePatterns: ['foo/**', '!foo/bar.ts'] });
});

test('keeps the last of repeated strings to preserve pattern precedence', () => {
	const result = mergeConfig(
		{ ignorePatterns: ['dist/**', '!dist/keep'] },
		{ ignorePatterns: ['dist/**'] }
	);

	expect(result).toStrictEqual({ ignorePatterns: ['!dist/keep', 'dist/**'] });
});

test('replaces all settings for the same plugin', () => {
	const result = mergeConfig(
		{ settings: { vitest: { typecheck: true } } },
		{ settings: { vitest: {} } }
	);

	expect(result).toStrictEqual({ settings: { vitest: {} } });
});

test('replaces values that aren’t objects or arrays', () => {
	const result = mergeConfig(
		{ $schema: './foo.json' } as never,
		{ $schema: './bar.json' } as never
	);

	expect(result).toStrictEqual({ $schema: './bar.json' });
});

test('replaces values when only one config uses an array', () => {
	const result = mergeConfig(
		{ ignorePatterns: ['foo/**'] },
		{ ignorePatterns: { bar: true } as never }
	);

	expect(result).toStrictEqual({ ignorePatterns: { bar: true } });
});

test('throws a `TypeError` when a config is missing', () => {
	expect(() =>
		mergeConfig(undefined as never, undefined as never)
	).toThrowErrorMatchingInlineSnapshot(
		`[TypeError: [standard-config] Expected one config object per argument]`
	);

	expect(() => mergeConfig({}, undefined as never)).toThrow(TypeError);
	expect(() => mergeConfig(undefined as never, {})).toThrow(TypeError);
});

test('throws a `TypeError` when either config is an array', () => {
	expect(() => mergeConfig([] as never, {})).toThrow(TypeError);
	expect(() => mergeConfig({}, [] as never)).toThrow(TypeError);
});

test('removes top-level keys set to `undefined`', () => {
	const config: OxlintConfig = {
		settings: {
			vitest: {
				typecheck: true,
			},
		},
		rules: {
			'vitest/require-top-level-describe': 'off',
		},
	};

	expect(mergeConfig(config, { settings: undefined })).toStrictEqual({
		rules: {
			'vitest/require-top-level-describe': 'off',
		},
	});
});

test('replaces the `jsPlugins` array with `null`', () => {
	expect(
		mergeConfig({ jsPlugins: ['foo'] }, { jsPlugins: null })
	).toStrictEqual({
		jsPlugins: null,
	});
});

test('ignores `undefined` entries in top-level objects', () => {
	const result = mergeConfig(
		{ rules: { 'eslint/no-console': 'warn' } },
		{
			env: { browser: undefined, node: true },
			rules: {
				'eslint/no-console': undefined,
				'eslint/no-debugger': 'error',
			},
		}
	);

	expect(result).toStrictEqual({
		env: { node: true },
		rules: { 'eslint/no-console': 'warn', 'eslint/no-debugger': 'error' },
	});
});

test('keeps `null` entries and preserves `undefined` in arrays and nested objects', () => {
	const extensionConfig = {
		ignorePatterns: [undefined],
		overrides: [
			{ files: ['**/*.ts'], rules: { 'eslint/no-console': undefined } },
		],
		rules: { 'eslint/no-console': null },
		settings: { vitest: { typecheck: undefined } },
	} as never;

	expect(mergeConfig({}, extensionConfig)).toStrictEqual(extensionConfig);
});
