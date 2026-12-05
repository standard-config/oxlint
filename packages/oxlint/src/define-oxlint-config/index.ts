import type { OxlintConfig } from 'oxlint';
import defineConfig from '../define-config/index.ts';

/**
 * Aliases `defineConfig` to avoid name clashes in tools like Vite+.
 */
export default function defineOxlintConfig(
	...configs: OxlintConfig[]
): OxlintConfig {
	return defineConfig(...configs);
}
