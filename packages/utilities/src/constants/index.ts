import type {
	OxlintConfigGlobSet,
	OxlintRuleSettings,
} from '../types/index.d.ts';

export const GLOB_SET_CONFIG_FILES: OxlintConfigGlobSet = [
	'**/*.config.{js,ts,cjs,cts,mjs,mts}',
	'**/*.setup.{js,ts,cjs,cts,mjs,mts}',
];

export const GLOB_SET_JSX_FILES: OxlintConfigGlobSet = ['**/*.{jsx,tsx}'];

export const GLOB_SET_TEST_FILES: OxlintConfigGlobSet = [
	'**/*.test.{js,jsx,ts,tsx,cjs,cts,mjs,mts}',
	'**/*.test-d.{ts,tsx,cts,mts}',
];

export const GLOB_SET_TYPE_DEFINITIONS: OxlintConfigGlobSet = [
	'**/*.d.{ts,cts,mts}',
	'**/*.test-d.{ts,tsx,cts,mts}',
];

export const MOCK_IMPORT_PATTERN = '^.*/_*(mocks)_*/.*$';

export const MODULE_CONSTANT = {
	selector:
		'Program > VariableDeclaration[kind="const"], Program > ExportNamedDeclaration[declaration.kind="const"]',
};

export const RESTRICTED_TYPES = {
	'[]': true,
	'null': true,
	'object': true,
} satisfies OxlintRuleSettings<'typescript/no-restricted-types'>['types'];

// Only Stylistic uses these patterns. A separate module keeps the `String.raw`
// calls out of the core and React bundles.
export {
	INVALID_TEST_PLACEHOLDER_PATTERN,
	TEST_TITLE_LENGTH_CHECK,
} from './test-titles.ts';
