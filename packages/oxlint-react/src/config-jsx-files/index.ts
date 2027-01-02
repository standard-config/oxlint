import type { OxlintConfigOverrideEntry } from '@standard-config/utilities/types';
import { RESTRICTED_TYPES } from '@standard-config/utilities/constants';
import includesCoreConfig from '@standard-config/utilities/includes-core-config';

/**
 * Use these optional React rules in overrides for JSX files.
 */
const config: OxlintConfigOverrideEntry = {
	rules: {
		'react-effect/no-event-handler': 'error',
		'react-effect/no-external-store-subscription': 'error',
		'react-effect/no-pass-data-to-parent': 'error',
		'react-effect/no-pass-live-state-to-parent': 'error',
		'react-effect/no-reset-all-state-on-prop-change': 'error',
		'react-x/dom-no-flush-sync': 'error',
		'react-x/dom-no-use-form-state': 'error',
		'react-x/jsx-no-key-after-spread': 'error',
		'react-x/jsx-no-leaked-dollar': 'error',
		'react-x/jsx-no-leaked-semicolon': 'error',
		'react-x/naming-convention-context-name': 'error',
		'react-x/naming-convention-id-name': 'error',
		'react-x/naming-convention-ref-name': 'error',
		'react-x/no-access-state-in-setstate': 'error',
		'react-x/no-context-provider': 'error',
		'react-x/no-duplicate-key': 'error',
		'react-x/no-forward-ref': 'error',
		'react-x/no-misused-capture-owner-stack': 'error',
		'react-x/no-nested-lazy-component-declarations': 'error',
		'react-x/no-unnecessary-use-prefix': 'error',
		'react-x/no-use-context': 'error',
		'react-x/web-api-no-leaked-event-listener': 'error',
		'react-x/web-api-no-leaked-intersection-observer': 'error',
		'react-x/web-api-no-leaked-interval': 'error',
		'react-x/web-api-no-leaked-resize-observer': 'error',
		'react-x/web-api-no-leaked-timeout': 'error',
		'react/jsx-key': [
			'error',
			{
				checkFragmentShorthand: true,
				checkKeyMustBeforeSpread: true,
				warnOnDuplicates: false,
			},
		],

		...(includesCoreConfig()
			? {
					'typescript/no-restricted-types': [
						'error',
						{
							types: {
								...RESTRICTED_TYPES,
								null: undefined,
							},
						},
					],
				}
			: {}),
	},
};

export default config;
