/* oxlint-disable eslint/no-unsafe-member-access */

import type { OxlintConfig } from 'oxlint';
import type {
	OxlintConfigBaseEntry,
	OxlintConfigOverrideEntry,
} from '../types/index.ts';
import { isDeepStrictEqual } from 'node:util';
import clone from '../clone/index.ts';

/**
 * Merges two Oxlint configs. Matching objects merge shallowly, and combined
 * arrays keep the last occurrence of each value. Other values in the extension
 * replace the corresponding base values.
 *
 * Passing `null` or `undefined` for a top-level key removes it. The merge skips
 * `undefined` entries in the extension’s top-level objects, such as `rules`,
 * but keeps them in arrays and nested objects.
 */
export default function mergeConfig(
	baseConfig: OxlintConfig,
	extensionConfig:
		OxlintConfig | OxlintConfigBaseEntry | OxlintConfigOverrideEntry
): OxlintConfig {
	if (!(isObject(baseConfig) && isObject(extensionConfig))) {
		throw new TypeError(
			'[standard-config] Expected the config to be an object'
		);
	}

	const result = clone(baseConfig);

	for (const [key, value] of Object.entries(
		clone(extensionConfig)
	) as ReadonlyArray<[keyof OxlintConfig, unknown]>) {
		if (value === undefined || value === null) {
			/* oxlint-disable-next-line typescript/no-dynamic-delete */
			delete result[key];
			continue;
		}

		if (isArray(value) && isArray(result[key])) {
			const values = removeDuplicates([...result[key], ...value]);

			(result as any)[key] =
				key === 'plugins'
					? (values as ReadonlyArray<string>).toSorted()
					: values;

			continue;
		}

		if (isRecord(value)) {
			const entries = omitUndefinedEntries(value);

			(result as any)[key] = isRecord(result[key])
				? { ...result[key], ...entries }
				: entries;

			continue;
		}

		(result as any)[key] = value;
	}

	return result;
}

/**
 * Checks whether a value is an array.
 */
function isArray(value: unknown): value is unknown[] {
	return Array.isArray(value);
}

/**
 * Checks whether a value is an object, including arrays but excluding `null`.
 */
function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

/**
 * Checks whether a value is an object, excluding arrays and `null`.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
	return isObject(value) && !isArray(value);
}

/**
 * Returns a copy of the object without entries set to `undefined`.
 */
function omitUndefinedEntries(
	value: Record<string, unknown>
): Record<string, unknown> {
	return Object.fromEntries(
		Object.entries(value).filter(([, entry]) => entry !== undefined)
	);
}

/**
 * Keeps the last of any deeply equal entries to preserve precedence in arrays
 * such as `overrides` and `ignorePatterns`.
 */
function removeDuplicates(values: unknown[]): unknown[] {
	return values.filter(
		(value, index) =>
			!values
				.slice(index + 1)
				.some((laterValue) => isDeepStrictEqual(value, laterValue))
	);
}
