import type { OxlintConfigOverrideEntry } from '@standard-config/utilities/types';

/**
 * Use these optional stylistic rules in overrides for JSX files.
 */
const config: OxlintConfigOverrideEntry = {
	rules: {
		'perfectionist/sort-jsx-props': [
			'error',
			{
				customGroups: [
					{
						groupName: 'as',
						elementNamePattern: '^as$',
					},
					{
						groupName: 'callback',
						elementNamePattern: '^on.+',
					},
					{
						groupName: 'children',
						elementNamePattern: '^children$',
					},
					{
						groupName: 'key',
						elementNamePattern: '^key$',
					},
					{
						groupName: 'ref',
						elementNamePattern: '^ref$',
					},
					{
						groupName: 'unsafe',
						elementNamePattern: '^dangerously.+',
					},
				],
				groups: [
					'key',
					'ref',
					'as',
					'unknown',
					'shorthand-prop',
					'callback',
					'children',
					'unsafe',
				],
				type: 'unsorted',
			},
		],
	},
};

export default config;
