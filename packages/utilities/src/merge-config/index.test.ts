import type { OxlintConfig } from 'oxlint';
import { expect, expectTypeOf, test } from 'vite-plus/test';
import mergeConfig from './index.ts';

test('returns an Oxlint config', () => {
	expectTypeOf(mergeConfig).returns.toEqualTypeOf<OxlintConfig>();
});

test('merges two empty configs', () => {
	expect(mergeConfig({}, {})).toStrictEqual({});
});

test('merges two valid configs', () => {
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
	/* @ts-expect-error */
	expect(() => mergeConfig()).toThrowErrorMatchingInlineSnapshot(
		`[TypeError: [standard-config] Expected the config to be an object]`
	);

	/* @ts-expect-error */
	expect(() => mergeConfig({})).toThrow(TypeError);

	/* @ts-expect-error */
	expect(() => mergeConfig(undefined, {})).toThrow(TypeError);
});

test('removes config properties set to `null` or `undefined`', () => {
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

	expect(mergeConfig(config, { settings: null } as never)).toStrictEqual({
		rules: {
			'vitest/require-top-level-describe': 'off',
		},
	});
	expect(mergeConfig(config, { settings: undefined })).toStrictEqual({
		rules: {
			'vitest/require-top-level-describe': 'off',
		},
	});
});
