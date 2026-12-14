import type { OxlintConfigOverrideEntry } from '@standard-config/utilities/types';
import {
	INVALID_TEST_PLACEHOLDER_PATTERN,
	INVALID_TEST_TITLE_PATTERN,
} from '@standard-config/utilities/constants';

/**
 * Use these optional stylistic rules in overrides for test files.
 */
const config: OxlintConfigOverrideEntry = {
	rules: {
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
		'vitest/valid-title': [
			'error',
			{
				disallowedWords: [
					'correctly',
					'handles',
					'properly',
					'successfully',
					'works',
				],
				ignoreTypeOfDescribeName: true,
				mustNotMatch: {
					describe: INVALID_TEST_PLACEHOLDER_PATTERN,
					it: INVALID_TEST_TITLE_PATTERN,
					/* oxlint-disable-next-line perfectionist/sort-objects */
					test: INVALID_TEST_TITLE_PATTERN,
				},
			},
		],
	},
};

export default config;
