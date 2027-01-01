import '@standard-config/utilities/mocks/resolve-plugin';
import type {
	DummyRuleMap,
	ExternalPluginEntry,
	OxlintConfig,
	OxlintOverride,
} from 'oxlint';
import { defineConfig } from 'oxlint';
import { expect, expectTypeOf, test } from 'vite-plus/test';
import config from './index.ts';

test('is a valid Oxlint config', () => {
	expectTypeOf(config).toExtend<OxlintConfig>();
	expectTypeOf(config.plugins).toEqualTypeOf<
		NonNullable<OxlintConfig['plugins']>
	>();
	expectTypeOf(config.rules).toEqualTypeOf<DummyRuleMap>();
	expectTypeOf(config.overrides).toEqualTypeOf<OxlintOverride[]>();
	expectTypeOf(config.jsPlugins).toEqualTypeOf<ExternalPluginEntry[]>();
	expectTypeOf(defineConfig).toBeCallableWith(config);

	expect(config).toMatchSnapshot();
});

test('sets every enabled rule to `error` in the base config and overrides', () => {
	for (const { rules } of [config, ...config.overrides]) {
		const unexpected = Object.entries(rules ?? {}).filter(([, setting]) => {
			const severity = Array.isArray(setting) ? setting[0] : setting;

			return severity !== 'error' && severity !== 'off';
		});

		expect(unexpected).toStrictEqual([]);
	}
});
