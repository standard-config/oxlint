import { createRequire } from 'node:module';
import { expect, test } from 'vite-plus/test';
import { createFixture, runOxlint } from './oxlint.ts';

test.each([
	{
		name: 'oxlint-react',
		input: `
export default <img src="foo" />;
`,
		code: 'jsx-a11y(alt-text)',
	},
	{
		name: 'oxlint-stylistic',
		input: `
/** @param {string} value */
export function echo(value) {
	return value;
}
`,
		filename: 'foo.js',
		code: 'jsdoc(require-param-description)',
	},
	{
		name: 'oxlint-stylistic',
		input: `
export { alpha } from './alpha';
export type { Beta } from './beta';
`,
		code: 'perfectionist(sort-exports)',
	},
	{
		name: 'oxlint-stylistic',
		input: `
const foo = 1;
const bar = 2;
`,
		code: 'stylistic(padding-line-between-statements)',
	},
	{
		name: 'oxlint-stylistic',
		input: `
/// <reference types="node" />
export {};
`,
		code: 'typescript(triple-slash-reference)',
	},

	// Oxlint treats `á` as a word character, so `@foo/b` ends mid-word.
	{
		name: 'oxlint-stylistic',
		filename: 'foo.test.ts',
		input: `
test('@foo/bár ${'x'.repeat(72)}', () => {});
`,
		code: 'vitest(valid-title)',
	},
])(
	'reports `$code` with `@standard-config/$name` alone',
	({ code, filename = 'foo.tsx', input, name }) => {
		const cwd = createFixture(input, filename);

		const result = runOxlint(
			cwd,
			createRequire(import.meta.url).resolve(`@standard-config/${name}`),
			filename
		);

		expect(result.status).toBe(1);
		expect(JSON.parse(result.stdout)).toMatchObject({
			diagnostics: expect.arrayContaining([
				expect.objectContaining({ code, severity: 'error' }),
			]),
		});
	}
);
