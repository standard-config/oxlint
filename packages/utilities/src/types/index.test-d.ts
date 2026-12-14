import type { DummyRuleMap } from 'oxlint';
import type {
	OxlintConfigBaseEntry,
	OxlintConfigCoreBaseEntry,
	OxlintConfigGlobSet,
	OxlintConfigOverrideEntry,
	OxlintConfigPluginEntry,
	OxlintRuleSettings,
} from './index.d.ts';
import { expectTypeOf, test } from 'vite-plus/test';

test('exposes valid types', () => {
	expectTypeOf<OxlintConfigBaseEntry>().toBeObject();
	expectTypeOf<OxlintConfigBaseEntry>().not.toHaveProperty('categories');
	expectTypeOf<OxlintConfigBaseEntry['plugins']>().toBeArray();
	expectTypeOf<OxlintConfigBaseEntry['jsPlugins']>().toBeArray();
	expectTypeOf<
		OxlintConfigBaseEntry['rules']
	>().toEqualTypeOf<DummyRuleMap>();

	expectTypeOf<OxlintConfigCoreBaseEntry>().toBeObject();
	expectTypeOf<OxlintConfigCoreBaseEntry>().not.toHaveProperty('jsPlugins');
	expectTypeOf<OxlintConfigCoreBaseEntry['plugins']>().toBeArray();
	expectTypeOf<
		OxlintConfigCoreBaseEntry['rules']
	>().toEqualTypeOf<DummyRuleMap>();

	expectTypeOf<OxlintConfigOverrideEntry>().toBeObject();
	expectTypeOf<OxlintConfigOverrideEntry>().not.toHaveProperty('files');
	expectTypeOf<OxlintConfigOverrideEntry>().not.toHaveProperty('plugins');
	expectTypeOf<
		OxlintConfigOverrideEntry['rules']
	>().toEqualTypeOf<DummyRuleMap>();

	expectTypeOf<OxlintConfigGlobSet>().toBeArray();

	expectTypeOf<OxlintConfigPluginEntry>().toBeObject();
	expectTypeOf<OxlintConfigPluginEntry>().toHaveProperty('name');
	expectTypeOf<OxlintConfigPluginEntry>().toHaveProperty('specifier');

	expectTypeOf<
		OxlintRuleSettings<'typescript/consistent-type-definitions'>
	>().toEqualTypeOf<'interface' | 'type'>();
	expectTypeOf<
		OxlintRuleSettings<'typescript/no-array-delete'>
	>().toBeNever();
	expectTypeOf<
		OxlintRuleSettings<'typescript/no-restricted-types'>
	>().toBeObject();
	expectTypeOf<
		OxlintRuleSettings<'typescript/no-restricted-types'>
	>().toHaveProperty('types');
});
