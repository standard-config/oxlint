import isResolvable from '../is-resolvable/index.ts';

const hasCoreConfig = isResolvable('@standard-config/oxlint');

/**
 * Checks whether `@standard-config/oxlint` is available.
 */
export default function includesCoreConfig(): boolean {
	return hasCoreConfig;
}
