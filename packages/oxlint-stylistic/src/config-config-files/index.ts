import type { OxlintConfigOverrideEntry } from '@standard-config/utilities/types';

/**
 * Use these optional stylistic rules in overrides for config files.
 */
const config: OxlintConfigOverrideEntry = {
	rules: {
		'perfectionist/sort-objects': [
			'error',
			{
				customGroups: [
					{
						groupName: 'excludes',
						elementNamePattern: '^(exclude|excludes)$',
					},
					{
						groupName: 'extends',
						elementNamePattern: '^extends$',
					},
					{
						groupName: 'files',
						elementNamePattern: '^files$',
					},
					{
						groupName: 'ignores',
						elementNamePattern: '^(ignores|ignorePatterns)$',
					},
					{
						groupName: 'name',
						elementNamePattern: '^(name|groupName)$',
					},
					{
						groupName: 'overrides',
						elementNamePattern: '^overrides$',
					},
					{
						groupName: 'parser',
						elementNamePattern: '^parser$',
					},
					{
						groupName: 'plugins',
						elementNamePattern: '^plugins$',
					},
					{
						groupName: 'rules',
						elementNamePattern: '^rules$',
					},
					{
						groupName: 'test',
						elementNamePattern: '^(test|tests)$',
					},
				],
				groups: [
					'name',
					'files',
					'extends',
					'excludes',
					'ignores',
					'plugins',
					'parser',
					'test',
					'unknown',
					'rules',
					'overrides',
				],
				newlinesBetween: 0,
				type: 'natural',
			},
		],
	},
};

export default config;
