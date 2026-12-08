import { expect, test } from 'vite-plus/test';
import clone from './index.ts';

test('copies nested objects', () => {
	const object = { foo: { bar: 1 } };
	const result = clone(object);

	expect(result).toStrictEqual({ foo: { bar: 1 } });
	expect(result).not.toBe(object);
	expect(result.foo).not.toBe(object.foo);
});

test('maintains circular references', () => {
	const object: Record<string, unknown> = { foo: 1 };

	object.bar = object;

	const result = clone(object);

	expect(result).toStrictEqual({ foo: 1, bar: result });
	expect(result).not.toBe(object);
	expect(result.bar).toBe(result);
});

test('returns the original value when cloning fails', () => {
	const object = { foo: () => {} };

	expect(clone(object)).toBe(object);
});
