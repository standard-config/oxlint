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
		input: 'export default <img src="foo" />;\n',
		code: 'jsx-a11y(alt-text)',
	},
	{
		name: 'oxlint-stylistic',
		input: '/// <reference types="node" />\nexport {};\n',
		code: 'typescript(triple-slash-reference)',
	},
])(
	'reports `$code` with `@standard-config/$name` alone',
	({ code, input, name }) => {
		const cwd = mkdtempSync(join(tmpdir(), 'oxlint-'));
		onTestFinished(() => {
			rmSync(cwd, { recursive: true, force: true });
		});

		const config = join(
			import.meta.dirname,
			'../../../',
			name,
			'src/index.ts'
		);
		writeFileSync(join(cwd, 'foo.tsx'), input);

		// If Oxlint inherits `VP_VERSION`, it looks for a `lint` field.
		const result = spawnSync(
			process.execPath,
			[OXLINT, '--config', config, '--format=json', 'foo.tsx'],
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
