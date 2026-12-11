import { isAbsolute } from 'node:path';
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

test.each(['#internal', 'data:text/javascript,export default {}', 'node:fs'])(
	'keeps the `%s` specifier',
	(specifier) => {
		expect(resolvePlugin('local', specifier)).toStrictEqual({
			name: 'local',
			specifier,
		});
	}
);

test.each(['.', '..', './local-plugin.mjs', '../local-plugin.mjs'])(
	'keeps the relative `%s` specifier',
	(specifier) => {
		expect(resolvePlugin('local', specifier)).toStrictEqual({
			name: 'local',
			specifier,
		});
	}
);

test.each([
	['an absolute path', import.meta.filename],
	['a `file:` URL', pathToFileURL(import.meta.filename).href],
])('resolves %s to an absolute path', (_, specifier) => {
	expect(resolvePlugin('local', specifier)).toStrictEqual({
		name: 'local',
		specifier: import.meta.filename,
	});
});
