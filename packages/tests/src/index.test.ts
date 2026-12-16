import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, onTestFinished, test } from 'vite-plus/test';

const OXLINT = join(
	dirname(createRequire(import.meta.url).resolve('oxlint/package.json')),
	'bin',
	'oxlint'
);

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
export { alpha } from './alpha';
export type { Beta } from './beta';
`,
		code: 'perfectionist(sort-exports)',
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
		const cwd = mkdtempSync(join(tmpdir(), 'oxlint-'));

		onTestFinished(() => {
			rmSync(cwd, { recursive: true, force: true });
		});
		writeFileSync(join(cwd, filename), input);

		// If Oxlint inherits `VP_VERSION`, it looks for a `lint` field.
		const result = spawnSync(
			process.execPath,
			[
				OXLINT,
				'--config',
				join(import.meta.dirname, '../../', name, 'src/index.ts'),
				'--format=json',
				filename,
			],
			{ cwd, encoding: 'utf8', env: {} }
		);

		expect(result.status).toBe(1);
		expect(JSON.parse(result.stdout)).toMatchObject({
			diagnostics: expect.arrayContaining([
				expect.objectContaining({ code, severity: 'error' }),
			]),
		});
	}
);
