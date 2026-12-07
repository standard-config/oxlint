import { expect, test } from 'vite-plus/test';
import isResolvable from './index.ts';

test('resolves an installed package', () => {
	expect(isResolvable('oxlint')).toBe(true);
});

test('rejects a missing package', () => {
	expect(isResolvable('foo')).toBe(false);
});
