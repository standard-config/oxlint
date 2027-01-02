import type { OxlintConfig } from 'oxlint';
import { defineConfig } from '@standard-config/oxlint';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { createFixture, runOxlint } from './oxlint.ts';

type Diagnostic = {
	code: string;
	filename: string;
	severity: string;
};

const TEST_TSX = `
export type Foo = object;
export type Bar = {};
export type Baz = null;
const props = { title: 'foo' };
export const image = <img src="foo" key="bar" />;
export const item = <div {...props} key="foo" />;
`;

const VP = join(
	dirname(createRequire(import.meta.url).resolve('vite-plus/package.json')),
	'bin',
	'vp'
);

function lintJSX(config: OxlintConfig = {}) {
	const files = ['foo.tsx', 'foo.test.tsx', 'foo.test-d.tsx'];
	const cwd = createFixture(TEST_TSX, ...files);

	// The temporary project has no type-aware backend.
	const combined = defineConfig({ options: { typeAware: false } }, config);
	writeFileSync(
		join(cwd, 'oxlint.config.mjs'),
		`export default ${JSON.stringify(combined)}`
	);

	const result = runOxlint(cwd, 'oxlint.config.mjs', ...files);

	expect(result.status).toBe(1);
	expect(result.stderr).toBe('');

	const report = JSON.parse(result.stdout) as {
		diagnostics: Diagnostic[];
		number_of_files: number;
	};

	expect(report.number_of_files).toBe(files.length);

	return (code: string) =>
		report.diagnostics
			.filter((diagnostic) => diagnostic.code === code)
			.toSorted((a, b) => a.filename.localeCompare(b.filename, 'en'))
			.map(({ filename, severity }) => [filename, severity]);
}

test('applies the core rules through the Vite+ `lint` option', () => {
	const cwd = createFixture('export type Foo = object;\n', 'foo.ts');
	const config = defineConfig({ options: { typeAware: false } });

	// Vite+ locates the project by its package manifest.
	writeFileSync(join(cwd, 'package.json'), '{}');
	writeFileSync(
		join(cwd, 'vite.config.mjs'),
		`export default { lint: ${JSON.stringify(config)} }`
	);

	const result = spawnSync(
		process.execPath,
		[VP, 'lint', '--format=json', 'foo.ts'],
		{ cwd, encoding: 'utf8', env: {} }
	);

	expect(result.status).toBe(1);

	const report = JSON.parse(result.stdout) as { diagnostics: Diagnostic[] };

	expect(report.diagnostics).toContainEqual(
		expect.objectContaining({
			code: 'typescript(no-restricted-types)',
			severity: 'error',
		})
	);
});

test('allows directives and flags unknown JSDoc tags in source, tests, and configs', () => {
	const files = ['foo.config.ts', 'foo.js', 'foo.test.ts'];

	// Vitest scans the test source for directives, even inside strings.
	const environment = '@vitest-environment';
	const moduleTag = '@module-tag';
	const input = `/**
 * ${environment} jsdom
 * ${moduleTag} utilities
 */

/**
 * Yields a sequence of values.
 *
 * @category Utilities
 * @remarks The sequence is finite.
 * @param {number} [count=1] - Number of values.
 * @retuns A sequence of values.
 */
function* values(count = 1) {
	for (let index = 0; index < count; index++) {
		yield index;
	}
}

export const sequence = values();
`;
	const cwd = createFixture(input, ...files);
	const config = defineConfig({ options: { typeAware: false } });
	writeFileSync(
		join(cwd, 'oxlint.config.mjs'),
		`export default ${JSON.stringify(config)}`
	);

	const result = runOxlint(cwd, 'oxlint.config.mjs', ...files);

	expect(result.status).toBe(1);
	expect(result.stderr).toBe('');

	const report = JSON.parse(result.stdout) as { diagnostics: Diagnostic[] };

	expect(
		report.diagnostics.toSorted((a, b) =>
			a.filename.localeCompare(b.filename, 'en')
		)
	).toStrictEqual(
		files.map((filename) =>
			expect.objectContaining({
				code: 'jsdoc(check-tag-names)',
				filename,
				help: expect.stringContaining('@retuns'),
				severity: 'error',
			})
		)
	);
});

test('combines JSX, test, and type definition overrides when their globs overlap', () => {
	const diagnostics = lintJSX();

	expect(diagnostics('jsx-a11y(alt-text)')).toStrictEqual([
		['foo.tsx', 'error'],
	]);
	expect(diagnostics('typescript(no-restricted-types)')).toStrictEqual([
		['foo.tsx', 'error'],
	]);
	expect(diagnostics('typescript(no-empty-object-type)')).toStrictEqual([
		['foo.test.tsx', 'error'],
		['foo.tsx', 'error'],
	]);
	expect(diagnostics('perfectionist(sort-jsx-props)')).toStrictEqual([
		['foo.test-d.tsx', 'error'],
		['foo.test.tsx', 'error'],
		['foo.tsx', 'error'],
	]);
	expect(diagnostics('react(jsx-key)')).toStrictEqual([
		['foo.test-d.tsx', 'error'],
		['foo.test.tsx', 'error'],
		['foo.tsx', 'error'],
	]);
});

test('keeps test exemptions for top-level rules but honors the caller’s file overrides', () => {
	const diagnostics = lintJSX({
		rules: { 'jsx-a11y/alt-text': 'warn' },
		overrides: [
			{
				files: ['**/*.test-d.tsx'],
				rules: { 'jsx-a11y/alt-text': 'error' },
			},
		],
	});

	expect(diagnostics('jsx-a11y(alt-text)')).toStrictEqual([
		['foo.test-d.tsx', 'error'],
		['foo.tsx', 'warning'],
	]);
});
