export const INVALID_TEST_PLACEHOLDER_PATTERN = String.raw`\$(?:input|options)\b|%[jopO]`;

// Count `@foo/bar` in `git@foo/bar` and `path/@foo/bar`. Treat `+` and `-` as
// diff markers unless they follow a word character.
const PACKAGE_NAME_SEPARATOR = String.raw`(?:[^\w+./-]|\B[+-])`;

const SCOPED_PACKAGE_NAME = String.raw`@[A-Za-z0-9._-]+/[A-Za-z0-9._-]+\b[.-]*`;

// Each repetition counts one character. Match a leading scoped package name
// separately because it has no separator to count.
export const TEST_TITLE_LENGTH_CHECK = [
	String.raw`^(?:${SCOPED_PACKAGE_NAME})?(?:${PACKAGE_NAME_SEPARATOR}${SCOPED_PACKAGE_NAME}|[\s\S]){0,80}$`,
	'Limit test titles to 80 characters, excluding scoped package names.',
] as const;
