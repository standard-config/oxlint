import type { OxlintConfig } from 'oxlint';
import { expect, test } from 'vite-plus/test';
import defineConfig from '../define-config/index.ts';
import defineOxlintConfig from './index.ts';

test('aliases `defineConfig`', () => {
	const configs: OxlintConfig[] = [
		{ ignorePatterns: ['fixtures/**'] },
		{ rules: { 'unicorn/no-null': 'error' } },
	];

	expect(defineOxlintConfig(...configs)).toStrictEqual(
		defineConfig(...configs)
	);
});
