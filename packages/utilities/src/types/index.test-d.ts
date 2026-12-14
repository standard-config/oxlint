import type { DummyRuleMap, ExternalPluginEntry, OxlintConfig } from 'oxlint';
import type {
	OxlintConfigBaseEntry,
	OxlintConfigCoreBaseEntry,
	OxlintConfigGlobSet,
	OxlintConfigOverrideEntry,
	OxlintRuleSettings,
} from './index.d.ts';
import { expectTypeOf, test } from 'vite-plus/test';

test('exposes valid types', () => {
	expectTypeOf<OxlintConfigBaseEntry>().toBeObject();
	expectTypeOf<OxlintConfigBaseEntry>().not.toHaveProperty('categories');
	expectTypeOf<OxlintConfigBaseEntry['plugins']>().toEqualTypeOf<
		NonNullable<OxlintConfig['plugins']>
	>();
	expectTypeOf<OxlintConfigBaseEntry['jsPlugins']>().toEqualTypeOf<
		ExternalPluginEntry[]
	>();
	expectTypeOf<
		OxlintConfigBaseEntry['rules']
	>().toEqualTypeOf<DummyRuleMap>();

	expectTypeOf<OxlintConfigCoreBaseEntry>().toBeObject();
	expectTypeOf<OxlintConfigCoreBaseEntry>().not.toHaveProperty('jsPlugins');
	expectTypeOf<OxlintConfigCoreBaseEntry['plugins']>().toEqualTypeOf<
		NonNullable<OxlintConfig['plugins']>
	>();
	expectTypeOf<
		OxlintConfigCoreBaseEntry['rules']
	>().toEqualTypeOf<DummyRuleMap>();

	expectTypeOf<OxlintConfigOverrideEntry>().toEqualTypeOf<{
		rules: DummyRuleMap;
	}>();

	expectTypeOf<OxlintConfigGlobSet>().toBeArray();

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
