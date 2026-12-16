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

export const INVALID_TEST_PLACEHOLDER_PATTERN = String.raw`\$(?:input|options)\b|%[jopO]`;

export const MOCK_IMPORT_PATTERN = '^.*/_*(mocks)_*/.*$';

// Count `@foo/bar` in `git@foo/bar` and `path/@foo/bar`. Treat `+` and `-` as
// diff markers unless they follow a word character.
const PACKAGE_NAME_SEPARATOR = String.raw`(?:[^\w+./-]|\B[+-])`;

export const RESTRICTED_TYPES = {
	'[]': true,
	'null': true,
	'object': true,
} satisfies OxlintRuleSettings<'typescript/no-restricted-types'>['types'];

const SCOPED_PACKAGE_NAME = String.raw`@[A-Za-z0-9._-]+/[A-Za-z0-9._-]+\b[.-]*`;

// Each repetition counts one character. Match a leading scoped package name
// separately because it has no separator to count.
export const TEST_TITLE_LENGTH_CHECK = [
	String.raw`^(?:${SCOPED_PACKAGE_NAME})?(?:${PACKAGE_NAME_SEPARATOR}${SCOPED_PACKAGE_NAME}|[\s\S]){0,80}$`,
	'Limit test titles to 80 characters, excluding scoped package names.',
] as const;
