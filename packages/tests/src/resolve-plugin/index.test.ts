import { resolvePlugin } from '@standard-config/oxlint';
import { expect, test } from 'vite-plus/test';

test('keeps the specifier of unavailable modules', () => {
	expect(
		resolvePlugin('react-x', '@eslint-react/eslint-plugin')
	).toStrictEqual({
		name: 'react-x',
		specifier: '@eslint-react/eslint-plugin',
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
