import type { OxlintConfig } from 'oxlint';
import { defineConfig } from '@standard-config/oxlint';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, onTestFinished, test } from 'vite-plus/test';

type Diagnostic = {
	code: string;
	filename: string;
	severity: string;
};

const OXLINT = join(
	dirname(createRequire(import.meta.url).resolve('oxlint/package.json')),
	'bin',
	'oxlint'
);

const TEST_TSX = `
export type Foo = object;
export type Bar = {};
export type Baz = null;
export const image = <img src="foo" key="bar" />;
`;

const VP = join(
	dirname(createRequire(import.meta.url).resolve('vite-plus/package.json')),
	'bin',
	'vp'
);

function createFixture(input: string, ...files: string[]): string {
	const cwd = mkdtempSync(join(tmpdir(), 'oxlint-'));

	onTestFinished(() => {
		rmSync(cwd, { recursive: true, force: true });
	});

	for (const file of files) {
		writeFileSync(join(cwd, file), input);
	}

	return cwd;
}

function runOxlint(cwd: string, config: string, ...params: string[]) {
	// If Oxlint inherits `VP_VERSION`, it looks for a `lint` field.
	return spawnSync(
		process.execPath,
		[OXLINT, '--config', config, '--format=json', ...params],
		{ cwd, encoding: 'utf8', env: {} }
	);
}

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

test('sorts React types before similarly named types in unions', () => {
	const input =
		'export type Foo = Alpha | Reaction | Reactive | React.ComponentType | react.Foo | ReactNode;\n';
	const cwd = createFixture(input, 'foo.ts');
	const config = join(
		import.meta.dirname,
		'../../oxlint-stylistic/src/index.ts'
	);

	const result = runOxlint(cwd, config, '--fix', 'foo.ts');

	expect(result.status).toBe(0);
	expect(readFileSync(join(cwd, 'foo.ts'), 'utf8')).toBe(
		'export type Foo = React.ComponentType | react.Foo | ReactNode | Alpha | Reaction | Reactive;\n'
	);
});

test('inserts blank lines only between adjacent module-level constants', () => {
	const input = `
const foo = 1;
const bar = 2;
export const baz = 3;
export const qux = 4;
const quux = 5;

function corge() {
	const grault = 6;
	const garply = 7;
}

let waldo = 8;
let fred = 9;

export let plugh = 10;
export let xyzzy = 11;
`;
	const cwd = createFixture(input, 'foo.ts');
	const config = join(
		import.meta.dirname,
		'../../oxlint-stylistic/src/index.ts'
	);

	const result = runOxlint(cwd, config, '--fix', 'foo.ts');

	expect(result.status).toBe(0);
	expect(readFileSync(join(cwd, 'foo.ts'), 'utf8')).toBe(`
const foo = 1;

const bar = 2;

export const baz = 3;

export const qux = 4;

const quux = 5;

function corge() {
	const grault = 6;
	const garply = 7;
}

let waldo = 8;
let fred = 9;

export let plugh = 10;
export let xyzzy = 11;
`);
});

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
			join(import.meta.dirname, '../../', name, 'src/index.ts'),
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
