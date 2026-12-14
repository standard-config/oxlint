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
