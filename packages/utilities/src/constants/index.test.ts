import { matchesGlob } from 'node:path';
import { expect, test } from 'vite-plus/test';
import {
	GLOB_SET_CONFIG_FILES,
	GLOB_SET_JSX_FILES,
	GLOB_SET_TEST_FILES,
	GLOB_SET_TYPE_DEFINITIONS,
	TEST_TITLE_LENGTH_CHECK,
} from './index.ts';

const GLOB_SETS = {
	config: GLOB_SET_CONFIG_FILES,
	jsx: GLOB_SET_JSX_FILES,
	test: GLOB_SET_TEST_FILES,
	typeDefinitions: GLOB_SET_TYPE_DEFINITIONS,
};

const getMatchingGlobSets = (path: string): string[] =>
	Object.entries(GLOB_SETS)
		.filter(([, globs]) => globs.some((glob) => matchesGlob(path, glob)))
		.map(([name]) => name);

test('classifies `.config.ts` and `.setup.mjs` files as config files', () => {
	expect(getMatchingGlobSets('foo.config.ts')).toStrictEqual(['config']);
	expect(getMatchingGlobSets('src/foo.setup.mjs')).toStrictEqual(['config']);
});

test('matches no globs for plain `.ts` files in `__tests__` or for `.spec.ts` files', () => {
	expect(getMatchingGlobSets('src/foo.spec.ts')).toStrictEqual([]);
	expect(getMatchingGlobSets('src/__tests__/foo.ts')).toStrictEqual([]);
});

test('classifies `.test-d.tsx` files as JSX, tests, and type definitions', () => {
	expect(getMatchingGlobSets('src/foo.test-d.tsx')).toStrictEqual([
		'jsx',
		'test',
		'typeDefinitions',
	]);
});

test('keeps `.test-d.ts` files out of the JSX set', () => {
	expect(getMatchingGlobSets('src/foo.test-d.ts')).toStrictEqual([
		'test',
		'typeDefinitions',
	]);
});

test('keeps `.test.tsx` files out of the type definition set', () => {
	expect(getMatchingGlobSets('src/foo.test.tsx')).toStrictEqual([
		'jsx',
		'test',
	]);
});

test.each([
	['a diff', '-@foo/bar +@baz/qux ', 76],
	['a Git URL', 'ssh://git@foo/bar ', 62],
	['a package subpath', '@foo/bar/baz/qux ', 71],
	['a package supplied by flag', '--package=@foo/bar ', 69],
	['a plus sign in a subpath', '@foo/bar/baz+@qux/quux ', 65],
	['a scoped package name', '@foo/bar ', 79],
	['a subpath containing `@`', '@foo/bar/@baz/qux ', 70],
	['an accented mention', '@fóo/bár ', 71],
	['an npm alias', 'npm:@foo/bar ', 75],
	['an unscoped mention', '@foo ', 75],
	['backticks', '`@foo/bar` ', 77],
	['multiple scoped packages', 'from @foo/bar to @baz/qux ', 70],
	['plain text', '', 80],
] as const)(
	'limits titles with %s to 80 characters, excluding scoped package names',
	(_, prefix, remaining) => {
		const pattern = new RegExp(TEST_TITLE_LENGTH_CHECK[0], 'u');
		const title = `${prefix}${'x'.repeat(remaining)}`;

		expect(title).toMatch(pattern);
		expect(`${title}x`).not.toMatch(pattern);
	}
);
