import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vite-plus/test';
import resolvePlugin from './index.ts';

test.each([
	['@eslint-react/eslint-plugin', 'react-x'],
	['@stylistic/eslint-plugin', 'stylistic'],
	['eslint-plugin-perfectionist', 'perfectionist'],
	['eslint-plugin-react-you-might-not-need-an-effect', 'react-effect'],
] as const)('resolves `%s`', (plugin, name) => {
	const result = resolvePlugin(name, plugin);

	expect(result).toStrictEqual({
		name,
		specifier: expect.any(String),
	});

	const { specifier } = result;

	expect(specifier).toContain(plugin);
	expect(specifier).not.toBe(plugin);
	expect(isAbsolute(specifier)).toBe(true);
});

test('keeps the specifier of unavailable modules', () => {
	expect(resolvePlugin('js', '@eslint/js')).toStrictEqual({
		name: 'js',
		specifier: '@eslint/js',
	});
});

test('keeps unresolved package imports, `data:` URLs, and built-in module names', () => {
	const url = 'data:text/javascript,export default {}';

	expect(resolvePlugin('local', '#internal')).toStrictEqual({
		name: 'local',
		specifier: '#internal',
	});
	expect(resolvePlugin('local', url)).toStrictEqual({
		name: 'local',
		specifier: url,
	});
	expect(resolvePlugin('local', 'node:fs')).toStrictEqual({
		name: 'local',
		specifier: 'node:fs',
	});
});

test('keeps relative specifiers unchanged', () => {
	expect(resolvePlugin('local', '.')).toStrictEqual({
		name: 'local',
		specifier: '.',
	});
	expect(resolvePlugin('local', '..')).toStrictEqual({
		name: 'local',
		specifier: '..',
	});
	expect(resolvePlugin('local', './local-plugin.mjs')).toStrictEqual({
		name: 'local',
		specifier: './local-plugin.mjs',
	});
	expect(resolvePlugin('local', '../local-plugin.mjs')).toStrictEqual({
		name: 'local',
		specifier: '../local-plugin.mjs',
	});
});

test('keeps literal `#` and `%20` in absolute plugin paths', () => {
	const hash = join(import.meta.dirname, 'foo#bar', 'plugin.mjs');
	const percent = join(import.meta.dirname, 'foo%20bar', 'plugin.mjs');

	expect(resolvePlugin('local', hash)).toStrictEqual({
		name: 'local',
		specifier: hash,
	});
	expect(resolvePlugin('local', percent)).toStrictEqual({
		name: 'local',
		specifier: percent,
	});
});

test('resolves an absolute path and its `file:` URL to the same path', () => {
	const url = pathToFileURL(import.meta.filename).href;
	const expectedResult = {
		name: 'local',
		specifier: import.meta.filename,
	};

	expect(resolvePlugin('local', import.meta.filename)).toStrictEqual(
		expectedResult
	);
	expect(resolvePlugin('local', url)).toStrictEqual(expectedResult);
});
