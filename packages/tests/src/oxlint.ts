import type { SpawnSyncReturns } from 'node:child_process';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { onTestFinished } from 'vite-plus/test';

const OXLINT = join(
	dirname(createRequire(import.meta.url).resolve('oxlint/package.json')),
	'bin',
	'oxlint'
);

export function createFixture(input: string, ...files: string[]): string {
	const cwd = mkdtempSync(join(tmpdir(), 'oxlint-'));

	onTestFinished(() => {
		rmSync(cwd, { recursive: true, force: true });
	});

	for (const file of files) {
		writeFileSync(join(cwd, file), input);
	}

	return cwd;
}

export function runOxlint(
	cwd: string,
	config: string,
	...params: string[]
): SpawnSyncReturns<string> {
	// If Oxlint inherits `VP_VERSION`, it looks for a `lint` field.
	return spawnSync(
		process.execPath,
		[OXLINT, '--config', config, '--format=json', ...params],
		{ cwd, encoding: 'utf8', env: {} }
	);
}
