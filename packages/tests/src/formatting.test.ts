import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { createFixture, runOxlint } from './oxlint.ts';

test('sorts React types before similarly named types in unions', () => {
	const input =
		'export type Foo = Alpha | Reaction | Reactive | React.ComponentType | react.Foo | ReactNode;\n';
	const cwd = createFixture(input, 'foo.ts');
	const config = createRequire(import.meta.url).resolve(
		'@standard-config/oxlint-stylistic'
	);

	const result = runOxlint(cwd, config, '--fix', 'foo.ts');

	expect(result.status).toBe(0);
	expect(readFileSync(join(cwd, 'foo.ts'), 'utf8')).toBe(
		'export type Foo = React.ComponentType | react.Foo | ReactNode | Alpha | Reaction | Reactive;\n'
	);
});

test('allows a blank line before a comment between function overloads', () => {
	const input = `
function foo(bar: string): string;
function foo(bar: number): number;

// Comment
function foo(bar: boolean): boolean;
function foo(bar: boolean | number | string) {
	return bar;
}
`;
	const cwd = createFixture(input, 'foo.test.ts');
	const config = createRequire(import.meta.url).resolve(
		'@standard-config/oxlint-stylistic'
	);

	const result = runOxlint(cwd, config, 'foo.test.ts');

	expect(result.status).toBe(0);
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
	const config = createRequire(import.meta.url).resolve(
		'@standard-config/oxlint-stylistic'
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
