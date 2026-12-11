import type { OxlintConfigOverrideEntry } from '@standard-config/utilities/types';
import includesCoreConfig from '@standard-config/utilities/includes-core-config';

/**
 * Use these optional React rules in overrides for test files.
 */
const config: OxlintConfigOverrideEntry = {
	rules: {
		'jsx-a11y/alt-text': 'off',
		'jsx-a11y/anchor-ambiguous-text': 'off',
		'jsx-a11y/anchor-has-content': 'off',
		'jsx-a11y/anchor-is-valid': 'off',
		'jsx-a11y/autocomplete-valid': 'off',
		'jsx-a11y/click-events-have-key-events': 'off',
		'jsx-a11y/control-has-associated-label': 'off',
		'jsx-a11y/heading-has-content': 'off',
		'jsx-a11y/html-has-lang': 'off',
		'jsx-a11y/iframe-has-title': 'off',
		'jsx-a11y/interactive-supports-focus': 'off',
		'jsx-a11y/label-has-associated-control': 'off',
		'jsx-a11y/lang': 'off',
		'jsx-a11y/mouse-events-have-key-events': 'off',
		'jsx-a11y/no-access-key': 'off',
		'jsx-a11y/no-autofocus': 'off',
		'jsx-a11y/no-distracting-elements': 'off',
		'jsx-a11y/no-interactive-element-to-noninteractive-role': 'off',
		'jsx-a11y/no-noninteractive-element-interactions': 'off',
		'jsx-a11y/no-noninteractive-element-to-interactive-role': 'off',
		'jsx-a11y/no-noninteractive-tabindex': 'off',
		'jsx-a11y/no-redundant-roles': 'off',
		'jsx-a11y/no-static-element-interactions': 'off',
		'jsx-a11y/prefer-tag-over-role': 'off',
		'jsx-a11y/scope': 'off',
		'jsx-a11y/tabindex-no-positive': 'off',
		'react-effect/no-event-handler': 'off',
		'react-effect/no-external-store-subscription': 'off',
		'react-effect/no-pass-data-to-parent': 'off',
		'react-effect/no-pass-live-state-to-parent': 'off',
		'react-effect/no-reset-all-state-on-prop-change': 'off',
		'react-perf/jsx-no-new-array-as-prop': 'off',
		'react-x/jsx-no-leaked-dollar': 'off',
		'react-x/jsx-no-leaked-semicolon': 'off',
		'react-x/no-forward-ref': 'off',
		'react-x/no-nested-lazy-component-declarations': 'off',
		'react/button-has-type': 'off',
		'react/checked-requires-onchange-or-readonly': 'off',
		'react/globals': 'off',
		'react/iframe-missing-sandbox': 'off',
		'react/immutability': 'off',
		'react/jsx-no-constructed-context-values': 'off',
		'react/jsx-no-target-blank': 'off',
		'react/jsx-no-useless-fragment': 'off',
		'react/no-array-index-key': 'off',
		'react/no-children-prop': 'off',
		'react/no-danger': 'off',
		'react/no-object-type-as-default-prop': 'off',
		'react/no-unstable-nested-components': 'off',
		'react/purity': 'off',
		'react/refs': 'off',
		'react/set-state-in-effect': 'off',
		'react/static-components': 'off',

		...(includesCoreConfig()
			? { 'typescript/no-restricted-types': 'off' }
			: {}),
	},
};

export default config;
