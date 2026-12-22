import type { StandardConfig } from '@standard-config/utilities/types';
import type { OxlintConfig } from 'oxlint';
import isResolvable from '@standard-config/utilities/is-resolvable';
import mergeConfig from '@standard-config/utilities/merge-config';
import { defineConfig as oxlintDefineConfig } from 'oxlint';
import configCore from '../config-default/index.ts';

const SUPPLEMENTAL_CONFIGS: OxlintConfig[] = [];

for (const config of [
	'@standard-config/oxlint-react',
	'@standard-config/oxlint-stylistic',
] as const) {
	// Skip unresolved packages and let import errors propagate.
	if (!isResolvable(config)) {
		continue;
	}

	/* oxlint-disable-next-line typescript/no-unsafe-assignment */
	const module = await import(config);
	/* oxlint-disable-next-line typescript/no-unsafe-member-access */
	const resolvedConfig = module.default as OxlintConfig | undefined;

	/* v8 ignore if -- @preserve */
	if (typeof resolvedConfig === 'object' && resolvedConfig !== null) {
		SUPPLEMENTAL_CONFIGS.push(resolvedConfig);
	}
}

/**
 * Merges custom configs into Standard Config. Set a top-level key to
 * `undefined` to remove it.
 */
export default function defineConfig(
	...configs: StandardConfig[]
): OxlintConfig {
	let mergedConfig: OxlintConfig = {};

	for (const config of [configCore, ...SUPPLEMENTAL_CONFIGS]) {
		mergedConfig = mergeConfig(mergedConfig, config);
	}

	let callerConfig: Pick<OxlintConfig, 'rules'> = {};

	for (const config of configs) {
		// Only the caller’s final rule settings affect package overrides.
		// Setting `rules` to `undefined` clears earlier settings.
		if (
			config &&
			Object.prototype.propertyIsEnumerable.call(config, 'rules')
		) {
			callerConfig = mergeConfig(callerConfig, { rules: config.rules });
		}
	}

	if (mergedConfig.overrides && callerConfig.rules) {
		const callerRules = Object.entries(callerConfig.rules);

		mergedConfig.overrides = mergedConfig.overrides.map((override) => {
			const rules = { ...override.rules };

			for (const [rule, setting] of callerRules) {
				// Keep package exemptions from a rule the caller enables.
				if (isDisabled(setting) || !isDisabled(rules[rule])) {
					/* oxlint-disable-next-line typescript/no-dynamic-delete */
					delete rules[rule];
				}
			}

			return { ...override, rules };
		});
	}

	for (const config of configs) {
		mergedConfig = mergeConfig(mergedConfig, config);
	}

	return oxlintDefineConfig(mergedConfig);
}

/**
 * Checks whether the setting disables the rule.
 */
function isDisabled(
	setting: NonNullable<OxlintConfig['rules']>[string]
): boolean {
	const severity = Array.isArray(setting) ? setting[0] : setting;

	return severity === 'off' || severity === 'allow' || severity === 0;
}
