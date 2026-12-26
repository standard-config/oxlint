import type { DummyRuleMap, OxlintOverride } from 'oxlint';
import { assert, expect, onTestFinished, test, vi } from 'vite-plus/test';
import defineConfig from './index.ts';

test('includes the core config by default', () => {
	const config = defineConfig();

	expect(config).toHaveProperty(['rules', 'unicorn/no-null'], 'off');
});

test('skips supplemental configs that aren’t installed', async () => {
	vi.resetModules();
	vi.doMock(import('@standard-config/utilities/is-resolvable'), () => ({
		default: () => false,
	}));
	onTestFinished(() => {
		vi.doUnmock('@standard-config/utilities/is-resolvable');
	});

	const { default: configCore } = await import('../config-default/index.ts');
	const { default: defineIsolatedConfig } = await import('./index.ts');

	const config = defineIsolatedConfig();

	expect(config).toStrictEqual(configCore);
	expect(config.settings?.vitest).not.toBe(configCore.settings?.vitest);
});

test('skips a supplemental package without a default config', async () => {
	vi.resetModules();
	vi.doMock('@standard-config/oxlint-react', () => ({ default: undefined }));
	onTestFinished(() => {
		vi.doUnmock('@standard-config/oxlint-react');
	});
	vi.doMock('@standard-config/oxlint-stylistic', () => ({ default: null }));
	onTestFinished(() => {
		vi.doUnmock('@standard-config/oxlint-stylistic');
	});

	const { default: configCore } = await import('../config-default/index.ts');
	const { default: defineIsolatedConfig } = await import('./index.ts');

	expect(defineIsolatedConfig()).toStrictEqual(configCore);
});

test('isolates nested settings across calls', () => {
	const first = defineConfig();
	const second = defineConfig();
	const settings = first.settings?.vitest;

	assert.isDefined(settings);
	settings.typecheck = false;

	expect(second.settings?.vitest?.typecheck).toBe(true);
	expect(defineConfig().settings?.vitest?.typecheck).toBe(true);
});

test('overrides the core config with a custom config', () => {
	const config = defineConfig({
		ignorePatterns: ['fixtures/**'],
		rules: {
			'unicorn/no-null': 'error',
		},
	});

	expect(config).toHaveProperty(
		'ignorePatterns',
		expect.arrayContaining(['fixtures/**'])
	);
	expect(config).toHaveProperty(['rules', 'unicorn/no-null'], 'error');
});

test('rejects an array of configs', () => {
	const configs = [{ rules: { 'eslint/no-console': 'off' } }];

	expect(() => defineConfig(configs as never)).toThrow(TypeError);
});

test('reports an invalid config when passed `undefined`', () => {
	expect(() =>
		defineConfig(undefined as never)
	).toThrowErrorMatchingInlineSnapshot(
		`[TypeError: [standard-config] Expected one config object per argument]`
	);
});

test('gives later configs precedence over earlier ones', () => {
	const config = defineConfig(
		{},
		{
			rules: {
				'unicorn/no-null': 'warn',
				'unicorn/no-useless-undefined': 'error',
			},
		},
		{
			ignorePatterns: ['fixtures/**'],
			rules: {
				'unicorn/no-null': 'error',
			},
		}
	);

	expect(config).toHaveProperty(
		'ignorePatterns',
		expect.arrayContaining(['fixtures/**'])
	);
	expect(config).toHaveProperty(['rules', 'unicorn/no-null'], 'error');
	expect(config).toHaveProperty(
		['rules', 'unicorn/no-useless-undefined'],
		'error'
	);
});

test.each<[string, NonNullable<DummyRuleMap['eslint/no-console']>]>([
	['`0`', 0],
	['`allow`', 'allow'],
	['`off`', 'off'],
	['an array starting with `off`', ['off', { allow: ['warn'] }]],
])('removes a rule set to %s from package overrides', (_, setting) => {
	const rule = 'eslint/no-console';

	expect(defineConfig().overrides).toContainEqual(
		expect.objectContaining({
			rules: expect.objectContaining({ [rule]: 'off' }),
		})
	);

	const config = defineConfig({ rules: { [rule]: setting } });

	expect(config.rules?.[rule]).toStrictEqual(setting);
	expect(
		config.overrides?.filter((override) => rule in (override.rules ?? {}))
	).toStrictEqual([]);
});

test('removes a package override’s warning when the top-level setting is `error`', () => {
	const rule = 'vitest/no-focused-tests';

	expect(
		defineConfig().overrides?.filter(
			(override) => rule in (override.rules ?? {})
		)
	).toStrictEqual([
		expect.objectContaining({
			rules: expect.objectContaining({ [rule]: 'warn' }),
		}),
	]);

	const config = defineConfig({ rules: { [rule]: 'error' } });

	expect(config.rules?.[rule]).toBe('error');
	expect(
		config.overrides?.filter((override) => rule in (override.rules ?? {}))
	).toStrictEqual([]);
});

test('keeps package exemptions from a rule enabled at the top level', () => {
	const rule = 'eslint/no-console';
	const exemptions = defineConfig().overrides?.filter(
		(override) => override.rules?.[rule] === 'off'
	);

	expect(exemptions).not.toStrictEqual([]);

	const config = defineConfig({ rules: { [rule]: 'error' } });

	expect(config.rules?.[rule]).toBe('error');
	expect(
		config.overrides?.filter((override) => rule in (override.rules ?? {}))
	).toStrictEqual(exemptions);
});

test.each<[string, NonNullable<DummyRuleMap['vitest/no-focused-tests']>]>([
	['disables', 'off'],
	['enables', 'error'],
])(
	'preserves caller overrides when a later config %s the rule',
	(_, setting) => {
		const rule = 'vitest/no-focused-tests';
		const override: OxlintOverride = {
			files: ['**/ci/*.test.ts'],
			rules: { [rule]: 'error' },
		};

		expect(defineConfig().overrides).toContainEqual(
			expect.objectContaining({
				rules: expect.objectContaining({ [rule]: 'warn' }),
			})
		);

		const config = defineConfig(
			{
				overrides: [
					{ files: ['**/*.cjs'], env: { node: true } },
					override,
				],
			},
			{ rules: { [rule]: setting } }
		);

		expect(
			config.overrides?.filter((entry) => rule in (entry.rules ?? {}))
		).toStrictEqual([override]);
	}
);

test('applies the last top-level setting for a rule to package overrides', () => {
	const rule = 'vitest/no-focused-tests';

	expect(defineConfig().overrides).toContainEqual(
		expect.objectContaining({
			rules: expect.objectContaining({ [rule]: 'warn' }),
		})
	);

	const config = defineConfig(
		{ rules: { [rule]: 'off' } },
		{ rules: { [rule]: 'error' } }
	);

	expect(config).toStrictEqual(defineConfig({ rules: { [rule]: 'error' } }));
});

test.each(['error', 'off'] as const)(
	'keeps a reused config’s warning when a later config sets the rule to `%s`',
	(setting) => {
		const rule = 'vitest/no-focused-tests';
		const composedConfig = defineConfig();
		const warnings = composedConfig.overrides?.filter(
			(override) => override.rules?.[rule] === 'warn'
		);

		expect(warnings).toHaveLength(1);

		const config = defineConfig(composedConfig, {
			rules: { [rule]: setting },
		});

		expect(config.rules?.[rule]).toBe(setting);
		expect(
			config.overrides?.filter(
				(override) => rule in (override.rules ?? {})
			)
		).toStrictEqual(warnings);
	}
);

test('keeps `jsPlugins: null` and removes `jsPlugins: undefined`', () => {
	const config = { jsPlugins: ['foo'] };

	expect(defineConfig(config, { jsPlugins: null })).toHaveProperty(
		'jsPlugins',
		null
	);
	expect(defineConfig(config, { jsPlugins: undefined })).not.toHaveProperty(
		'jsPlugins'
	);
});

test('keeps earlier rule settings when a later config omits `rules`', () => {
	const rule = 'vitest/no-focused-tests';
	const ignorePatterns = ['fixtures/**'];
	const rules = { [rule]: 'off' } as const;

	expect(defineConfig().overrides).toContainEqual(
		expect.objectContaining({
			rules: expect.objectContaining({ [rule]: 'warn' }),
		})
	);

	expect(defineConfig({ rules }, { ignorePatterns })).toStrictEqual(
		defineConfig({ ignorePatterns, rules })
	);
});

test('preserves package overrides when a later config clears the rules', () => {
	expect(defineConfig().overrides).toContainEqual(
		expect.objectContaining({
			rules: expect.objectContaining({
				'vitest/no-focused-tests': 'warn',
			}),
		})
	);

	const config = defineConfig(
		{ rules: { 'vitest/no-focused-tests': 'off' } },
		{ rules: undefined }
	);

	expect(config).not.toHaveProperty('rules');
	expect(config.overrides).toStrictEqual(defineConfig().overrides);
});

test('keeps the earlier rule setting when a later config sets it to `undefined`', () => {
	const rule = 'vitest/no-focused-tests';

	expect(defineConfig().overrides).toContainEqual(
		expect.objectContaining({
			rules: expect.objectContaining({ [rule]: 'warn' }),
		})
	);

	const config = defineConfig(
		{ rules: { [rule]: 'off' } },
		{ rules: { [rule]: undefined } }
	);

	expect(config).toStrictEqual(defineConfig({ rules: { [rule]: 'off' } }));
});

test('keeps the package’s rule setting when a config sets the rule to `undefined`', () => {
	const rule = 'eslint/no-debugger';

	expect(defineConfig().rules?.[rule]).toBe('error');
	expect(defineConfig({ rules: { [rule]: undefined } })).toStrictEqual(
		defineConfig()
	);
});

test.each([
	['env', 'browser'],
	['options', 'typeAware'],
	['settings', 'vitest'],
] as const)(
	'keeps the package’s `%s.%s` setting when a config sets it to `undefined`',
	(key, entry) => {
		expect(defineConfig()[key]).toHaveProperty([entry]);
		expect(defineConfig({ [key]: { [entry]: undefined } })).toStrictEqual(
			defineConfig()
		);
	}
);

test.each([
	['categories', 'correctness'],
	['globals', 'foo'],
] as const)(
	'treats a new `%s` object whose only entry is `undefined` as empty',
	(key, entry) => {
		expect(defineConfig()).not.toHaveProperty([key]);
		expect(defineConfig({ [key]: { [entry]: undefined } })).toStrictEqual(
			defineConfig({ [key]: {} })
		);
	}
);

test('keeps a rule disabled when a package clears inherited overrides', async () => {
	vi.resetModules();
	vi.doMock('@standard-config/oxlint-stylistic', () => ({
		default: { overrides: undefined },
	}));
	onTestFinished(() => {
		vi.doUnmock('@standard-config/oxlint-stylistic');
	});

	const { default: defineIsolatedConfig } = await import('./index.ts');
	const config = defineIsolatedConfig({
		rules: { 'vitest/no-focused-tests': 'off' },
	});

	expect(config).not.toHaveProperty('overrides');
	expect(config.rules?.['vitest/no-focused-tests']).toBe('off');
});
