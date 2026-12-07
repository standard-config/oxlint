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
 * Combines Standard Config with optional config overrides.
 */
export default function defineConfig(...configs: OxlintConfig[]): OxlintConfig {
	let mergedConfig: OxlintConfig = {};

	for (const config of [configCore, ...SUPPLEMENTAL_CONFIGS, ...configs]) {
		mergedConfig = mergeConfig(mergedConfig, config);
	}

	return oxlintDefineConfig(mergedConfig);
}
