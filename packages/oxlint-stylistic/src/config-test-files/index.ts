import type { OxlintConfigOverrideEntry } from '@standard-config/utilities/types';
import { VALID_TEST_TITLES } from '@standard-config/utilities/constants';

/**
 * Optional config entry containing stylistic rules that target test files.
 * Intended for explicit overrides.
 */
const config: OxlintConfigOverrideEntry = {
	rules: {
		'jest/max-nested-describe': ['error', { max: 1 }],
		'jest/padding-around-after-all-blocks': 'error',
		'jest/padding-around-after-each-blocks': 'error',
		'jest/padding-around-before-all-blocks': 'error',
		'jest/padding-around-before-each-blocks': 'error',
		'jest/padding-around-describe-blocks': 'error',
		'jest/padding-around-expect-groups': 'error',
		'jest/padding-around-test-blocks': 'error',
		'jest/prefer-lowercase-title': ['error', { ignore: ['describe'] }],
		'jest/valid-title': ['error', VALID_TEST_TITLES],
		'stylistic/lines-around-comment': [
			'error',
			{
				allowArrayStart: true,
				allowBlockStart: true,
				allowClassStart: true,
				allowEnumStart: true,
				allowInterfaceStart: true,
				allowModuleStart: true,
				allowObjectStart: true,
				allowTypeStart: true,
				beforeLineComment: true,
				ignorePattern: String.raw`^\s*(?:\$Flow(?:ExpectedError|FixMe|Ignore|Issue)\b|biome-ignore\b|deno-lint-ignore\b|oxlint-)`,
			},
		],
		'vitest/max-nested-describe': ['error', { max: 1 }],
		'vitest/padding-around-after-all-blocks': 'error',
		'vitest/padding-around-after-each-blocks': 'error',
		'vitest/padding-around-before-all-blocks': 'error',
		'vitest/padding-around-before-each-blocks': 'error',
		'vitest/padding-around-describe-blocks': 'error',
		'vitest/padding-around-expect-groups': 'error',
		'vitest/padding-around-test-blocks': 'error',
		'vitest/prefer-lowercase-title': ['error', { ignore: ['describe'] }],
		'vitest/valid-title': ['error', VALID_TEST_TITLES],
	},
};

export default config;
