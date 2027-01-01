import type { OxlintConfigBaseEntry } from '@standard-config/utilities/types';
import {
	MOCK_IMPORT_PATTERN,
	MODULE_CONSTANT,
} from '@standard-config/utilities/constants';
import resolvePlugin from '@standard-config/utilities/resolve-plugin';

const SUPPLEMENTAL_PLUGINS = [
	'import',
	'typescript',
	'unicorn',
	'vitest',
] as const;

/**
 * This config applies stylistic rules without file-specific overrides.
 */
const config: OxlintConfigBaseEntry = {
	plugins: ['jsdoc', ...SUPPLEMENTAL_PLUGINS],
	jsPlugins: [
		resolvePlugin('perfectionist', 'eslint-plugin-perfectionist'),
		resolvePlugin('stylistic', '@stylistic/eslint-plugin'),
	],
	rules: {
		'import/newline-after-import': 'error',
		'jsdoc/check-access': 'error',
		'jsdoc/check-property-names': 'error',
		'jsdoc/check-tag-names': [
			'error',
			{
				definedTags: [
					'alpha',
					'beta',
					'category',
					'decorator',
					'defaultValue',
					'eventProperty',
					'experimental',
					'format',
					'generated',
					'group',
					'hidden',
					'jest-environment',
					'jest-environment-options',
					'module-tag',
					'noformat',
					'noprettier',
					'packageDocumentation',
					'preserve',
					'prettier',
					'privateRemarks',
					'remarks',
					'sealed',
					'ts-check',
					'ts-expect-error',
					'ts-ignore',
					'ts-nocheck',
					'typeParam',
					'virtual',
					'vitest-environment',
					'vitest-environment-options',
				],
				jsxTags: true,
			},
		],
		'jsdoc/empty-tags': 'error',
		'jsdoc/implements-on-classes': 'error',
		'jsdoc/no-bad-blocks': 'off',
		'jsdoc/no-blank-blocks': 'error',
		'jsdoc/no-defaults': 'off',
		'jsdoc/require-asterisk-prefix': ['error', 'always'],
		'jsdoc/require-hyphen-before-param-description': 'off',
		'jsdoc/require-param': 'off',
		'jsdoc/require-param-description': 'error',
		'jsdoc/require-param-name': 'error',
		'jsdoc/require-param-type': 'off',
		'jsdoc/require-property': 'off',
		'jsdoc/require-property-description': 'error',
		'jsdoc/require-property-name': 'error',
		'jsdoc/require-property-type': 'off',
		'jsdoc/require-returns': 'off',
		'jsdoc/require-returns-description': 'error',
		'jsdoc/require-returns-type': 'off',
		'jsdoc/require-template-description': 'error',
		'jsdoc/require-throws-description': 'error',
		'jsdoc/require-throws-type': 'off',
		'jsdoc/require-yields': 'off',
		'jsdoc/require-yields-description': 'error',
		'jsdoc/require-yields-type': 'off',
		'perfectionist/sort-array-includes': ['error', { type: 'natural' }],
		'perfectionist/sort-exports': [
			'error',
			{
				groups: ['type-export', 'value-export'],
				type: 'natural',
			},
		],
		'perfectionist/sort-imports': [
			'error',
			{
				customGroups: [
					{
						groupName: 'mock-side-effect',
						elementNamePattern: MOCK_IMPORT_PATTERN,
						selector: 'side-effect',
					},
					{
						groupName: 'mock',
						elementNamePattern: MOCK_IMPORT_PATTERN,
						selector: 'import',
					},
				],
				groups: [
					'mock-side-effect',
					'mock',
					['type-builtin', 'type-external'],
					'type-internal',
					['type-parent', 'type-sibling', 'type-index'],
					['value-builtin', 'value-external'],
					'value-internal',
					['value-parent', 'value-sibling', 'value-index'],
					'unknown',
					'style',
					'side-effect',
					'side-effect-style',
				],
				internalPattern: ['^(#|@/).*'],
				newlinesBetween: 0,
				sortSideEffects: true,
				type: 'natural',
			},
		],
		'perfectionist/sort-interfaces': [
			'error',
			{
				groups: ['index-signature', 'unknown', 'method'],
				type: 'natural',
			},
		],
		'perfectionist/sort-intersection-types': ['error', { type: 'natural' }],
		'perfectionist/sort-named-exports': ['error', { type: 'natural' }],
		'perfectionist/sort-named-imports': ['error', { type: 'natural' }],
		'perfectionist/sort-object-types': [
			'error',
			{
				groups: ['index-signature', 'unknown', 'method'],
				type: 'natural',
			},
		],
		'perfectionist/sort-objects': [
			'error',
			{
				type: 'natural',
				useConfigurationIf: {
					objectType: 'destructured',
				},
			},
			{
				type: 'unsorted',
				useConfigurationIf: {
					objectType: 'non-destructured',
				},
			},
		],
		'perfectionist/sort-union-types': [
			'error',
			{
				customGroups: [
					{
						groupName: 'false',
						elementNamePattern: '^false$',
					},
					{
						groupName: 'never',
						elementNamePattern: '^never$',
					},
					{
						groupName: 'react',
						elementNamePattern: '^react.+|^React[.A-Z]',
					},
				],
				groups: [
					'react',
					'unknown',
					'tuple',
					'false',
					'nullish',
					'never',
				],
				type: 'natural',
			},
		],
		'stylistic/lines-between-class-members': [
			'error',
			'always',
			{ exceptAfterSingleLine: true },
		],
		'stylistic/padding-line-between-statements': [
			'error',
			{
				blankLine: 'always',
				next: '*',
				prev: [
					'block-like',
					'directive',
					'export',
					'function',
					'import',
					'interface',
					'type',
				],
			},
			{
				blankLine: 'always',
				next: [
					'block-like',
					'directive',
					'export',
					'function',
					'import',
					'interface',
					'type',
				],
				prev: '*',
			},
			{
				blankLine: 'any',
				next: ['break', 'continue', 'return', 'throw'],
				prev: 'block-like',
			},
			{
				blankLine: 'always',
				next: '*',
				prev: ['case', 'default'],
			},
			{
				blankLine: 'never',
				next: 'directive',
				prev: 'directive',
			},
			{
				blankLine: 'any',
				next: 'export',
				prev: 'export',
			},
			{
				blankLine: 'always',
				next: MODULE_CONSTANT,
				prev: MODULE_CONSTANT,
			},
			{
				blankLine: 'any',
				next: ['function', 'function-overload'],
				prev: 'function-overload',
			},
			{
				blankLine: 'never',
				next: 'import',
				prev: 'import',
			},
			{
				blankLine: 'any',
				next: 'interface',
				prev: 'interface',
			},
			{
				blankLine: 'any',
				next: 'type',
				prev: 'type',
			},
		],
		'stylistic/spaced-comment': [
			'error',
			'always',
			{
				block: {
					balanced: true,
				},
				line: {
					markers: ['/'],
				},
			},
		],
		'typescript/triple-slash-reference': [
			'error',
			{
				lib: 'never',
				path: 'never',
				types: 'never',
			},
		],
		'unicorn/empty-brace-spaces': 'error',
	},
};

export default config;
