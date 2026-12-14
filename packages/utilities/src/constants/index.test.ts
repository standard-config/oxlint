import { matchesGlob } from 'node:path';
import { expect, test } from 'vite-plus/test';
import {
	GLOB_SET_CONFIG_FILES,
	GLOB_SET_JSX_FILES,
	GLOB_SET_TEST_FILES,
	GLOB_SET_TYPE_DEFINITIONS,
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

test.each(['foo.config.ts', 'src/foo.setup.mjs'])(
	'classifies `%s` as a config file',
	(path) => {
		expect(getMatchingGlobSets(path)).toStrictEqual(['config']);
	}
);

test.each(['src/foo.spec.ts', 'src/__tests__/foo.ts'])(
	'finds no matching override globs for `%s`',
	(path) => {
		expect(getMatchingGlobSets(path)).toStrictEqual([]);
	}
);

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
