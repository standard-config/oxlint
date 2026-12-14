import type { DummyRuleMap, OxlintConfig, OxlintOverride } from 'oxlint';
import { defineConfig } from 'oxlint';
import { expect, expectTypeOf, test } from 'vite-plus/test';
import config from './index.ts';

test('is a valid Oxlint config', () => {
	expectTypeOf(config).toExtend<OxlintConfig>();
	expectTypeOf(config.plugins).toBeArray();
	expectTypeOf(config.rules).toEqualTypeOf<DummyRuleMap>();
	expectTypeOf(config.overrides).toEqualTypeOf<OxlintOverride[]>();
	expectTypeOf(config.env).toBeObject();
	expectTypeOf(config.options).toBeObject();
	expectTypeOf(config.settings).toBeObject();
	expectTypeOf(defineConfig).toBeCallableWith(config);

	expect(config).toMatchSnapshot();
});
