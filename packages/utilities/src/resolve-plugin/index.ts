import type { OxlintConfigPluginEntry } from '../types/index.d.ts';
import { fileURLToPath } from 'node:url';

const RELATIVE_SPECIFIER = /^\.\.?(?:\/|$)/u;

/**
 * Pairs the plugin name with its resolved path. Leaves relative paths unchanged
 * so Oxlint can resolve them from your config file. Resolves other specifiers
 * from the package that exports this helper.
 *
 * If resolution or conversion to a file path fails, the helper keeps the
 * original specifier. It doesn’t check whether the file exists.
 *
 * @example
 *
 * ```ts
 * import { resolvePlugin } from '@standard-config/oxlint';
 * import { defineConfig } from 'oxlint';
 *
 * const config = defineConfig({
 *     jsPlugins: [
 *         resolvePlugin(
 *             'react-x',
 *             '@eslint-react/eslint-plugin',
 *         ),
 *     ],
 *     rules: {
 *         'react-x/refs': 'error',
 *     },
 * });
 * ```
 */
export default function resolvePlugin(
	name: string,
	specifier: string
): OxlintConfigPluginEntry {
	if (RELATIVE_SPECIFIER.test(specifier)) {
		return { name, specifier };
	}

	try {
		/* oxlint-disable-next-line eslint/no-param-reassign */
		specifier = fileURLToPath(import.meta.resolve(specifier));
	} catch {}

	return { name, specifier };
}
