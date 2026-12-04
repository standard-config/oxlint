import type { OxlintConfigOverrideEntry } from '@standard-config/utilities/types';

/**
 * Optional config entry containing stylistic rules that target test files.
 * Intended for explicit overrides.
 */
const config: OxlintConfigOverrideEntry = {
	rules: {
		'jest/padding-around-after-all-blocks': 'error',
		'jest/padding-around-after-each-blocks': 'error',
		'jest/padding-around-before-all-blocks': 'error',
		'jest/padding-around-before-each-blocks': 'error',
		'jest/padding-around-describe-blocks': 'error',
		'jest/padding-around-expect-groups': 'error',
		'jest/padding-around-test-blocks': 'error',
		'vitest/padding-around-after-all-blocks': 'error',
		'vitest/padding-around-after-each-blocks': 'error',
		'vitest/padding-around-before-all-blocks': 'error',
		'vitest/padding-around-before-each-blocks': 'error',
		'vitest/padding-around-describe-blocks': 'error',
		'vitest/padding-around-expect-groups': 'error',
		'vitest/padding-around-test-blocks': 'error',
	},
};

export default config;
