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

test.each(['.', '..', './local-plugin.mjs', '../local-plugin.mjs'])(
	'keeps the relative `%s` specifier',
	(specifier) => {
		expect(resolvePlugin('local', specifier)).toStrictEqual({
			name: 'local',
			specifier,
		});
	}
);
