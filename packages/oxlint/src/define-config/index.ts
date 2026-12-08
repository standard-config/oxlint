import type { OxlintConfig, OxlintOverride } from 'oxlint';
import isResolvable from '@standard-config/utilities/is-resolvable';
import mergeConfig from '@standard-config/utilities/merge-config';
import { isDeepStrictEqual } from 'node:util';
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
 * Combines Standard Config with optional config overrides.
 */
export default function defineConfig(...configs: OxlintConfig[]): OxlintConfig {
	let mergedConfig: OxlintConfig = {};

	for (const config of [configCore, ...SUPPLEMENTAL_CONFIGS]) {
		mergedConfig = mergeConfig(mergedConfig, config);
	}

	let callerConfig: OxlintConfig = {};

	for (const config of configs) {
		callerConfig = mergeConfig(callerConfig, config);
	}

	const disabledRules = getDisabledRules(callerConfig);

	if (disabledRules.length > 0 && mergedConfig.overrides) {
		const omitDisabledRules = (
			override: OxlintOverride
		): OxlintOverride => {
			if (!override.rules) {
				return override;
			}

			const rules = { ...override.rules };

			for (const rule of disabledRules) {
				/* oxlint-disable-next-line typescript/no-dynamic-delete */
				delete rules[rule];
			}

			return { ...override, rules };
		};

		// Compare overrides without the disabled rules so passing a package
		// override back to `defineConfig` keeps only the caller’s copy.
		const callerOverrides = callerConfig.overrides?.map(omitDisabledRules);
		mergedConfig.overrides = mergedConfig.overrides
			.map(omitDisabledRules)
			.filter(
				(override) =>
					!callerOverrides?.some((entry) =>
						isDeepStrictEqual(entry, override)
					)
			);
	}

	for (const config of configs) {
		mergedConfig = mergeConfig(mergedConfig, config);
	}

	return oxlintDefineConfig(mergedConfig);
}

/**
 * Returns the IDs of rules the caller disabled at the top level.
 */
function getDisabledRules({ rules = {} }: OxlintConfig): string[] {
	return Object.keys(rules).filter((rule) => {
		const setting = rules[rule];
		const severity = Array.isArray(setting) ? setting[0] : setting;

		return severity === 'off' || severity === 'allow' || severity === 0;
	});
}
