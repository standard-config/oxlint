import type { DummyRuleMap, OxlintConfig, OxlintOverride } from 'oxlint';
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
	expectTypeOf(config.env).toEqualTypeOf<NonNullable<OxlintConfig['env']>>();
	expectTypeOf(config.options).toEqualTypeOf<
		NonNullable<OxlintConfig['options']>
	>();
	expectTypeOf(config.settings).toEqualTypeOf<
		NonNullable<OxlintConfig['settings']>
	>();
	expectTypeOf(defineConfig).toBeCallableWith(config);

	expect(config).toMatchSnapshot();
});
