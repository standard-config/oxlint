import type { TestContext } from 'node:test';
import type { RuleRegistry } from './inventory.ts';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import {
	copyFileSync,
	mkdirSync,
	mkdtempSync,
	renameSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { describe, mock, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
	buildInventory,
	fetchReleaseNotes,
	getDefaultReleaseUrl,
	loadTypeScript,
	OPTIONS,
	parseConfigSource,
	parseRuleRegistry,
	RegistryFormatError,
	resolveRuleRegistry,
	resolveTrackedPaths,
} from './inventory.ts';

await loadTypeScript();

const VALID_REGISTRY = `## Correctness (2)
Code that is outright wrong or useless.
| Rule name | Source | Default | Enabled? | Fixable? |
| --------- | ------ | ------- | -------- | -------- |
| no-broken | eslint | ✅ | ✅ | |
| use-label | jsx_a11y | | | |

## Nursery (1)
New lints that are still under development.
| Rule name | Source | Default | Enabled? | Fixable? |
| --------- | ------ | ------- | -------- | -------- |
| experimental | eslint | | | |

Default: 1
Total: 3
`;

const DISCOVERY_REGISTRY: RuleRegistry = {
	categoryCounts: {
		Correctness: 1,
	},
	rules: [
		{
			category: 'Correctness',
			name: 'no-broken',
			source: 'eslint',
		},
	],
	totalRuleCount: 1,
};

const writePackageFixture = (
	repositoryRoot: string,
	packageDirectory: string,
	overrideDirectories: string[],
	packageName = `@test/${packageDirectory}`
): void => {
	const packagePath = join(repositoryRoot, 'packages', packageDirectory);
	const baseConfigPath = join(packagePath, 'src', 'config-base');

	mkdirSync(baseConfigPath, { recursive: true });
	writeFileSync(
		join(packagePath, 'package.json'),
		`${JSON.stringify({ name: packageName })}\n`
	);
	writeFileSync(
		join(baseConfigPath, 'index.ts'),
		`export default {
	plugins: ['eslint'],
	rules: {
		'eslint/no-broken': 'error',
	},
};
`
	);

	for (const overrideDirectory of overrideDirectories) {
		const overridePath = join(packagePath, 'src', overrideDirectory);

		mkdirSync(overridePath, { recursive: true });
		writeFileSync(
			join(overridePath, 'index.ts'),
			`export default {
	rules: {
		'eslint/${overrideDirectory}': 'error',
	},
};
`
		);
	}
};

const createTemporaryDirectory = (t: TestContext, prefix: string): string => {
	const directory = mkdtempSync(join(tmpdir(), prefix));

	t.after(() => {
		rmSync(directory, { force: true, recursive: true });
	});

	return directory;
};

const TRACKED_PATHS = new Set([
	'packages/tracked/package.json',
	'packages/tracked/src/config-base/index.ts',
	'packages/tracked/src/config-tracked/index.ts',
]);

const createInventoryFixture = (t: TestContext): string => {
	const repositoryRoot = createTemporaryDirectory(t, 'inventory-');

	writePackageFixture(repositoryRoot, 'tracked', [
		'config-default',
		'config-tracked',
		'config-untracked',
	]);
	writePackageFixture(repositoryRoot, 'untracked', [
		'config-untracked-package',
	]);

	return repositoryRoot;
};

const assertRegistryFormatError = (
	callback: () => unknown,
	message: string
): void => {
	assert.throws(callback, (error: unknown) => {
		assert.ok(error instanceof RegistryFormatError);
		assert.equal(error.message, message);
		return true;
	});
};

const STYLISTIC_BASE_PATH = 'packages/example/src/config-base/index.ts';

const STYLISTIC_OVERRIDE_PATH = 'packages/example/src/config-tests/index.ts';

const createStylisticFixture = (
	t: TestContext,
	baseSource: string,
	overrideSource: string
): string => {
	const root = createTemporaryDirectory(t, 'audit-stylistic-rules-');

	writePackageFixture(
		root,
		'example',
		['config-tests'],
		'@standard-config/oxlint-stylistic'
	);
	writePackageFixture(root, 'oxlint-stylistic', []);
	writeFileSync(join(root, STYLISTIC_BASE_PATH), baseSource);
	writeFileSync(join(root, STYLISTIC_OVERRIDE_PATH), overrideSource);

	return root;
};

type Result = { status: number | null; stderr: string; stdout: string };

const SCRIPT_PATH = fileURLToPath(new URL('inventory.ts', import.meta.url));

const copyInventoryScript = (repositoryRoot: string): string => {
	const scriptPath = join(repositoryRoot, 'inventory.ts');

	copyFileSync(SCRIPT_PATH, scriptPath);
	copyFileSync(
		new URL('inventory.oxlintrc.json', import.meta.url),
		join(repositoryRoot, 'inventory.oxlintrc.json')
	);
	symlinkSync(
		fileURLToPath(new URL('../../../../node_modules', import.meta.url)),
		join(repositoryRoot, 'node_modules'),
		'junction'
	);
	writeFileSync(
		join(repositoryRoot, 'pnpm-workspace.yaml'),
		'packages: []\n'
	);

	return scriptPath;
};

const run = async (params: ReadonlyArray<string>): Promise<Result> =>
	new Promise((resolve, reject) => {
		const child = spawn(process.execPath, params);
		let stderr = '';
		let stdout = '';

		child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
			stderr += chunk;
		});
		child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
			stdout += chunk;
		});
		child.on('error', reject);
		child.on('close', (status) => {
			resolve({ status, stderr, stdout });
		});
	});

void describe('inventory', { concurrency: true }, () => {
	void test('documents the proxy-aware invocation in CLI help', async () => {
		const result = await run([SCRIPT_PATH, '--help']);

		assert.equal(result.status, 0);
		assert.equal(result.stderr, '');
		assert.equal(
			result.stdout.split('\n')[0],
			'Usage: NODE_USE_ENV_PROXY=1 node .agents/skills/inventory/scripts/inventory.ts [--help] [--json] [--release-notes] [--tracked-only]'
		);
	});

	void test('lists every option in plain text without running commands or fetching notes', async () => {
		const preload = `
			import childProcess from 'node:child_process';
			import { syncBuiltinESMExports } from 'node:module';

			childProcess.spawnSync = () => process.exit(1);
			globalThis.fetch = () => process.exit(1);
			syncBuiltinESMExports();
		`;
		const { status, stderr, stdout } = await run([
			'--import',
			`data:text/javascript,${encodeURIComponent(preload)}`,
			SCRIPT_PATH,
			'--json',
			'--help',
			'--release-notes',
		]);

		assert.equal(status, 0);
		assert.equal(stderr, '');

		const [usage = '', ...lines] = stdout.split('\n');
		const usageOptions = [...usage.matchAll(/\[(--[a-z-]+)\]/g)].map(
			([, option]) => option
		);
		const documented = lines
			.filter((line) => line.startsWith('  --'))
			.map((line) => line.trim().split(/\s+/)[0]);

		assert.deepEqual(usageOptions, [...OPTIONS]);
		assert.deepEqual(documented, [...OPTIONS]);
	});

	for (const params of [
		['--foo'],
		['--foo', '--help'],
		['--help', '--foo'],
	]) {
		void test(`rejects \`${params.join(' ')}\` with status 2`, async () => {
			const result = await run([SCRIPT_PATH, ...params]);

			assert.equal(result.status, 2);
			assert.equal(result.stdout, '');
			assert.equal(
				result.stderr,
				'Rule inventory failed: Unknown argument: --foo\n'
			);
		});
	}

	void test('parses and validates the Oxlint rule registry', () => {
		assert.deepEqual(parseRuleRegistry(VALID_REGISTRY), {
			categoryCounts: {
				Correctness: 2,
				Nursery: 1,
			},
			rules: [
				{
					category: 'Correctness',
					name: 'no-broken',
					source: 'eslint',
				},
				{
					category: 'Correctness',
					name: 'use-label',
					source: 'jsx-a11y',
				},
				{
					category: 'Nursery',
					name: 'experimental',
					source: 'eslint',
				},
			],
			totalRuleCount: 3,
		});
	});

	void test('rejects output without registry categories', () => {
		assertRegistryFormatError(
			() => parseRuleRegistry(''),
			'No Oxlint rule categories were found.'
		);
	});

	void test('rejects a registry category count mismatch', () => {
		assertRegistryFormatError(
			() =>
				parseRuleRegistry(
					VALID_REGISTRY.replace('Correctness (2)', 'Correctness (3)')
				),
			'Category Correctness declared 3 rules but 2 were parsed.'
		);
	});

	void test('rejects a registry total mismatch', () => {
		assertRegistryFormatError(
			() =>
				parseRuleRegistry(
					VALID_REGISTRY.replace('Total: 3', 'Total: 4')
				),
			'The registry declared 4 rules but 3 were parsed.'
		);
	});

	void test('requests the Oxlint rule registry with an explicit output format', () => {
		const execute = mock.fn((_params: string[]) => VALID_REGISTRY);

		const registry = resolveRuleRegistry(execute);

		assert.equal(execute.mock.callCount(), 1);
		assert.deepEqual(execute.mock.calls[0]?.arguments, [
			['--rules', '--format=default'],
		]);
		assert.equal(registry.totalRuleCount, 3);
	});

	void test('finds installed rules without running the project config or using build outputs', async (t) => {
		const repositoryRoot = createInventoryFixture(t);
		const scriptPath = copyInventoryScript(repositoryRoot);

		writeFileSync(
			join(repositoryRoot, 'packages/tracked/src/config-base/index.ts'),
			"export default { plugins: ['eslint', 'react'], rules: {} };\n"
		);
		writeFileSync(
			join(repositoryRoot, 'oxlint.config.ts'),
			'throw new Error("Project config must not execute");\n'
		);

		const result = await run([scriptPath]);

		assert.equal(result.stderr, '');
		assert.equal(result.status, 1);
		assert.match(
			result.stdout,
			/Registry: \d+ total, \d+ stable, \d+ nursery excluded/
		);
		assert.match(result.stdout, /@test\/tracked \(packages\/tracked\)/);
		assert.match(result.stdout, /eslint\/eqeqeq/);
		assert.match(result.stdout, /react\/jsx-key/);
	});

	void test('reports syntax errors even when the config object is valid', async (t) => {
		const repositoryRoot = createInventoryFixture(t);
		const scriptPath = copyInventoryScript(repositoryRoot);
		const path = 'packages/tracked/src/config-base/index.ts';

		writeFileSync(
			join(repositoryRoot, path),
			"export default { plugins: ['eslint'], rules: {} };\nconst foo = ;\n"
		);

		const result = await run([scriptPath]);

		assert.equal(result.status, 2);
		assert.equal(result.stdout, '');
		assert.equal(
			result.stderr,
			`Rule inventory failed: ${path}: Syntax error at 2:13. Expression expected.\n`
		);
	});

	void test('requires a single default export expression', () => {
		for (const source of [
			'const config = {};',
			'export = {};',
			'export default {}; export default class Foo {}',
			'export default {}; export default function foo() {}',
			'export default {}; export default {};',
			"export default {}; export * as default from './foo';",
			'const foo = {}; export default {}; export { foo as default };',
		]) {
			assert.throws(
				() => parseConfigSource(source),
				{ message: 'Expected one `export default` expression.' },
				source
			);
		}
	});

	void test('names the file when the default export cannot be resolved', (t) => {
		const root = createStylisticFixture(
			t,
			'export default {};',
			'const config = {}; export default build(config);'
		);

		assert.throws(
			() =>
				buildInventory({
					registry: DISCOVERY_REGISTRY,
					repositoryRoot: root,
					version: '1.0.0',
				}),
			{
				message: `${STYLISTIC_OVERRIDE_PATH}: Cannot resolve the default export to a local object literal.`,
			}
		);
	});

	void test('reads direct plugin entries alongside a conditional spread', () => {
		const config = parseConfigSource(`
		export default {
			plugins: [
				'react',
				...(includesCoreConfig() ? ['typescript'] as const : []),
			],
			rules: {
				'react/button-has-type': 'error',
				...(includesCoreConfig()
					? { 'typescript/no-restricted-types': 'off' }
					: {}),
			},
		};
	`);

		assert.deepEqual(config, {
			configuredRules: ['react/button-has-type'],
			declaredPlugins: ['react', 'typescript'],
			directPlugins: ['react'],
			disabledRules: ['typescript/no-restricted-types'],
			rules: ['react/button-has-type', 'typescript/no-restricted-types'],
			unresolvedSeverities: [],
		});
	});

	void test('recognizes disabled severities in rule settings and ignores rule options', () => {
		const { disabledRules } = parseConfigSource(`
			const disabled = 0 as const;
			export default {
				rules: {
					'eslint/a': 'allow',
					'eslint/b': [disabled, { option: true }],
					'eslint/c': enabled ? 'warn' : ['off'],
					'eslint/d': ['error', { option: 'off' }],
					'eslint/e': ['warn', 0],
					'eslint/f': 2,
				},
			};
		`);

		assert.deepEqual(disabledRules, ['eslint/a', 'eslint/b', 'eslint/c']);
	});

	void test('reads the final severity across local spreads and shorthand properties', () => {
		const config = parseConfigSource(`
			const empty = [] as const;
			const off = ['off'] as const;
			const plugins = ['eslint'];
			const defaults = { 'eslint/a': 'off', 'eslint/b': 'off', 'eslint/c': 'warn' };
			const rules = {
				...defaults,
				'eslint/a': 'warn',
				...(selected ? { 'eslint/b': 'warn', 'eslint/c': 'off' } : {}),
				'eslint/d': [...off],
				'eslint/e': [...empty, 0],
				'eslint/f': [...(selected ? ['error'] : empty), 'off'],
			};
			export const settings = { plugins, rules };
			export { rules };
			export default settings;
		`);

		assert.deepEqual(config.directPlugins, ['eslint']);
		assert.deepEqual(config.disabledRules, [
			'eslint/b',
			'eslint/c',
			'eslint/d',
			'eslint/e',
			'eslint/f',
		]);
	});

	void test('reads the last plugins and rules properties across config spreads', () => {
		const config = parseConfigSource(`
			const base = { plugins: ['eslint'], rules: { 'eslint/a': 'off' } };
			const override = { plugins: ['typescript'], rules: { 'typescript/b': 'warn' } };
			export default { ...base, ...override };
		`);

		assert.deepEqual(config, {
			configuredRules: ['typescript/b'],
			declaredPlugins: ['typescript'],
			directPlugins: ['typescript'],
			disabledRules: [],
			rules: ['typescript/b'],
			unresolvedSeverities: [],
		});
	});

	void test('recognizes signed zero and evaluates literal boolean conditions', () => {
		const config = parseConfigSource(`
			const selected = true;
			export default { rules: {
				'eslint/a': -0,
				'eslint/b': [+0],
				'eslint/c': selected ? 'warn' : 'off',
				'eslint/d': [...(false ? ['off'] : []), 'error'],
				...(selected ? {} : { 'eslint/e': 'off' }),
			} };
		`);

		assert.deepEqual(config.rules, [
			'eslint/a',
			'eslint/b',
			'eslint/c',
			'eslint/d',
		]);
		assert.deepEqual(config.disabledRules, ['eslint/a', 'eslint/b']);
	});

	void test('allows empty spread operands in conditional rule maps', () => {
		const config = parseConfigSource(`
			export default { rules: {
				...(selected ? { 'eslint/a': 'off' } : undefined),
				...(selected ? null : { 'eslint/b': 'off' }),
			} };
		`);

		assert.deepEqual(config.disabledRules, ['eslint/a', 'eslint/b']);
	});

	void test('reports circular rule tuples as unresolved', () => {
		const config = parseConfigSource(`
			const direct = [direct];
			const spread = [...spread];
			export default { rules: {
				'eslint/a': direct,
				'eslint/b': spread,
			} };
		`);

		assert.deepEqual(config.unresolvedSeverities, ['eslint/a', 'eslint/b']);
		assert.deepEqual(config.configuredRules, []);
	});

	void test('reports an unresolved plugins array', () => {
		assert.throws(
			() =>
				parseConfigSource(
					"let plugins = ['eslint']; export default { plugins };"
				),
			{
				message:
					'Cannot read the plugins array. Use a local array literal.',
			}
		);
	});

	void test('checks both branches when a condition uses a mutable binding', () => {
		const config = parseConfigSource(`
			let selected = true;
			selected = false;
			export default { rules: { 'eslint/no-debugger': selected ? 'warn' : 'off' } };
		`);

		assert.deepEqual(config.disabledRules, ['eslint/no-debugger']);
	});

	void test('reports rule maps and computed names that cannot be read statically', () => {
		assert.throws(
			() =>
				parseConfigSource(
					"export default { rules: { [selected ? 'eslint/a' : 'eslint/b']: 'off' } };"
				),
			{
				message:
					"Cannot determine property name `[selected ? 'eslint/a' : 'eslint/b']` in the static inventory.",
			}
		);
		assert.throws(
			() =>
				parseConfigSource(
					'export default { rules: { ...getRules() } };'
				),
			{
				message:
					'Cannot read `getRules()` as a local object literal for the static inventory.',
			}
		);
	});

	void test('requires a base setting on every branch for coverage and override parity', (t) => {
		const root = createTemporaryDirectory(t, 'audit-rule-settings-');
		const base = 'packages/example/src/config-base/index.ts';
		const override = 'packages/example/src/config-tests/index.ts';
		const rule = 'eslint/no-broken';

		writePackageFixture(root, 'example', ['config-tests']);
		writeFileSync(
			join(root, override),
			"export default { rules: { 'eslint/no-broken': 'warn' } };"
		);

		for (const properties of [
			"rules: { 'eslint/no-broken': undefined }",
			"rules: { 'eslint/no-broken': selected ? 'off' : undefined }",
			"rules: { ...(selected ? { 'eslint/no-broken': 'error' } : {}) }",
			"rules: selected ? {} : { 'eslint/no-broken': 'off' }",
			"...(selected ? { rules: { 'eslint/no-broken': 'warn' } } : {})",
		]) {
			writeFileSync(
				join(root, base),
				`export default { plugins: ['eslint'], ${properties} };`
			);
			const report = buildInventory({
				registry: DISCOVERY_REGISTRY,
				repositoryRoot: root,
				version: '1.0.0',
			});
			const [entry] = report.packages;

			assert.ok(entry);
			assert.equal(report.hasErrors, true, properties);
			assert.equal(entry.configuredStableRuleCount, 0, properties);
			assert.deepEqual(entry.missingStableRules, [rule], properties);
			assert.deepEqual(
				entry.missingBaseRulesForOverrides,
				[{ configPath: override, rule }],
				properties
			);
		}
	});

	void test('counts rules with a known severity after all spreads and assignments', () => {
		const config = parseConfigSource(`
			const missing = undefined;
			export default { rules: {
				'eslint/a': 'off',
				'eslint/b': missing,
				'eslint/c': selected ? 'error' : 'off',
				...(selected ? { 'eslint/a': 'warn', 'eslint/d': missing } : {}),
				'eslint/d': 'off',
			} };
		`);

		assert.deepEqual(config.configuredRules, [
			'eslint/a',
			'eslint/c',
			'eslint/d',
		]);
	});

	void test('reports bare and aliased IDs without crediting them toward coverage', (t) => {
		const root = createTemporaryDirectory(t, 'audit-canonical-rules-');
		const base = 'packages/example/src/config-base/index.ts';
		const override = 'packages/example/src/config-tests/index.ts';
		const registry: RuleRegistry = {
			categoryCounts: { Style: 3 },
			rules: [
				{ category: 'Style', name: 'no-shadow', source: 'eslint' },
				{ category: 'Style', name: 'array-type', source: 'typescript' },
				{ category: 'Style', name: 'padding', source: 'vitest' },
			],
			totalRuleCount: 3,
		};

		writePackageFixture(root, 'example', ['config-tests']);
		writeFileSync(
			join(root, base),
			`export default {
			plugins: ['eslint', 'typescript'],
			rules: {
				'@typescript-eslint/array-type': 'warn',
				'no-shadow': 'off',
				'padding': 'warn',
				'typescript/no-shadow': 'error',
				'stylistic/no-shadow': 'error',
			},
		};`
		);
		writeFileSync(
			join(root, override),
			`export default {
			rules: {
				'eslint/no-shadow': 'error',
				...(selected ? { 'eslint-plugin-typescript/array-type': 'off' } : {}),
				'typescript/array-type': 'warn',
			},
		};`
		);

		const report = buildInventory({
			registry,
			repositoryRoot: root,
			version: '1.0.0',
		});
		const [entry] = report.packages;

		assert.ok(entry);
		assert.equal(report.hasErrors, true);
		assert.equal(entry.configuredStableRuleCount, 0);
		assert.deepEqual(entry.missingStableRules, [
			'eslint/no-shadow',
			'typescript/array-type',
		]);
		assert.deepEqual(entry.missingBaseRulesForOverrides, [
			{ configPath: override, rule: 'eslint/no-shadow' },
			{ configPath: override, rule: 'typescript/array-type' },
		]);
		assert.deepEqual(entry.unsupportedConfiguredRules, [
			{ configPath: base, rule: '@typescript-eslint/array-type' },
			{ configPath: base, rule: 'no-shadow' },
			{ configPath: base, rule: 'padding' },
			{ configPath: base, rule: 'typescript/no-shadow' },
			{
				configPath: override,
				rule: 'eslint-plugin-typescript/array-type',
			},
		]);
	});

	void test('derives the exact GitHub release URL', () => {
		assert.equal(
			getDefaultReleaseUrl('1.77.0'),
			'https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.77.0'
		);
	});

	void test('reports borrowed rules missing their plugin in the base config', (t) => {
		const root = createStylisticFixture(
			t,
			"export default { plugins: [...['vitest']], rules: { 'eslint/no-broken': 'error' } };",
			"export default { rules: { 'eslint/no-broken': 'warn' } };"
		);
		const report = buildInventory({
			registry: DISCOVERY_REGISTRY,
			repositoryRoot: root,
			version: '1.0.0',
		});

		assert.equal(report.hasErrors, true);
		assert.deepEqual(report.packages[0]?.undeclaredRulePlugins, [
			{ configPath: STYLISTIC_BASE_PATH, rule: 'eslint/no-broken' },
			{ configPath: STYLISTIC_OVERRIDE_PATH, rule: 'eslint/no-broken' },
		]);
	});

	void test('rejects circular plugin spreads', () => {
		assert.throws(
			() =>
				parseConfigSource(
					'const plugins = [...plugins]; export default { plugins };'
				),
			{ message: 'Cannot read a circular plugins array.' }
		);
	});

	void test('reports missing stable rules from plugins Stylistic declares directly', (t) => {
		const root = createStylisticFixture(
			t,
			"export default { plugins: ['jsdoc', ...['eslint']], rules: { 'jsdoc/require-param': 'off' } };",
			"export default { rules: { 'eslint/no-broken': 'error' } };"
		);
		const report = buildInventory({
			registry: {
				categoryCounts: { Correctness: 3 },
				rules: [
					...DISCOVERY_REGISTRY.rules,
					{
						category: 'Correctness',
						name: 'require-param',
						source: 'jsdoc',
					},
					{
						category: 'Correctness',
						name: 'require-returns',
						source: 'jsdoc',
					},
				],
				totalRuleCount: 3,
			},
			repositoryRoot: root,
			version: '1.0.0',
		});

		assert.equal(report.hasErrors, true);
		assert.deepEqual(report.packages[0]?.ownedPlugins, ['jsdoc']);
		assert.deepEqual(report.packages[0]?.missingStableRules, [
			'jsdoc/require-returns',
		]);
		assert.deepEqual(report.packages[0]?.disabledBorrowedRules, []);
		assert.deepEqual(report.packages[0]?.missingBaseRulesForOverrides, []);
	});

	void test('reports borrowed rules disabled in the default export', (t) => {
		const root = createStylisticFixture(
			t,
			`const config = {
				plugins: [...['eslint']],
				rules: { 'eslint/no-broken': 'error' },
			};
			export default { ...config, rules: { 'eslint/no-broken': 'off' } };`,
			'const config = { rules: {} }; export default config;'
		);

		const report = buildInventory({
			registry: DISCOVERY_REGISTRY,
			repositoryRoot: root,
			version: '1.0.0',
		});

		assert.equal(report.hasErrors, true);
		assert.deepEqual(report.packages[0]?.disabledBorrowedRules, [
			{ configPath: STYLISTIC_BASE_PATH, rule: 'eslint/no-broken' },
		]);
	});

	void test('reports disabled borrowed rules in stylistic base and file overrides', (t) => {
		const root = createStylisticFixture(
			t,
			`export default {
				plugins: [...['eslint']],
				rules: { 'eslint/no-broken': 'allow', 'stylistic/custom': 'off' },
			};`,
			"export default { rules: { 'eslint/no-broken': [0] } };"
		);

		const report = buildInventory({
			registry: DISCOVERY_REGISTRY,
			repositoryRoot: root,
			version: '1.0.0',
		});

		assert.equal(report.hasErrors, true);
		assert.deepEqual(report.packages[0]?.ownedPlugins, []);
		assert.deepEqual(report.packages[1]?.ownedPlugins, ['eslint']);
		assert.deepEqual(report.packages[0]?.disabledBorrowedRules, [
			{ configPath: STYLISTIC_BASE_PATH, rule: 'eslint/no-broken' },
			{ configPath: STYLISTIC_OVERRIDE_PATH, rule: 'eslint/no-broken' },
		]);
	});

	void test('doesn’t treat `off` in borrowed rule options as disabling the rule', (t) => {
		const root = createStylisticFixture(
			t,
			"export default { plugins: [...['eslint']] };",
			"export default { rules: { 'eslint/no-broken': ['warn', { option: 'off' }] } };"
		);

		const report = buildInventory({
			registry: DISCOVERY_REGISTRY,
			repositoryRoot: root,
			version: '1.0.0',
		});

		assert.equal(report.hasErrors, false);
	});

	void test('ignores disabled rules from scoped JS plugins in stylistic configs', (t) => {
		const root = createStylisticFixture(
			t,
			"export default { plugins: [...['eslint']], rules: { '@typescript-eslint/custom/plugin-rule': 'off' } };",
			'export default { rules: {} };'
		);

		const report = buildInventory({
			registry: {
				categoryCounts: { Correctness: 2 },
				rules: [
					...DISCOVERY_REGISTRY.rules,
					{
						category: 'Correctness',
						name: 'no-explicit-any',
						source: 'typescript',
					},
				],
				totalRuleCount: 2,
			},
			repositoryRoot: root,
			version: '1.0.0',
		});

		assert.equal(report.hasErrors, false);
	});

	void test('rejects a borrowed rule whose severity can’t be determined', (t) => {
		const root = createStylisticFixture(
			t,
			"export default { plugins: [...['eslint']] };",
			"let severity = 'off'; export default { rules: { 'eslint/no-broken': severity } };"
		);

		assert.throws(
			() =>
				buildInventory({
					registry: DISCOVERY_REGISTRY,
					repositoryRoot: root,
					version: '1.0.0',
				}),
			{
				message: `Cannot determine the severity of borrowed rule \`eslint/no-broken\` in ${STYLISTIC_OVERRIDE_PATH}.`,
			}
		);
	});

	void test('reports the repository-relative config path when `plugins` is a function call', (t) => {
		const root = createStylisticFixture(
			t,
			"export default { plugins: ['eslint'] };",
			'export default { plugins: getPlugins() };'
		);

		assert.throws(
			() =>
				buildInventory({
					registry: DISCOVERY_REGISTRY,
					repositoryRoot: root,
					version: '1.0.0',
				}),
			{
				message: `${STYLISTIC_OVERRIDE_PATH}: Cannot read the plugins array. Use a local array literal.`,
			}
		);
	});

	void test('limits React’s borrowed rule exception to its JSX and test-file overrides', (t) => {
		const root = createTemporaryDirectory(t, 'audit-react-rules-');
		const restricted = 'typescript/no-restricted-types';
		const base = 'packages/react/src/config-base/index.ts';
		const jsx = 'packages/react/src/config-jsx-files/index.ts';
		const tests = 'packages/react/src/config-test-files/index.ts';
		const other = 'packages/react/src/config-other/index.ts';
		const options = {
			repositoryRoot: root,
			registry: {
				categoryCounts: { Correctness: 2 },
				rules: [
					...DISCOVERY_REGISTRY.rules,
					{
						category: 'Correctness',
						name: 'no-restricted-types',
						source: 'typescript',
					},
				],
				totalRuleCount: 2,
			},
			version: '1.0.0',
		};

		writePackageFixture(
			root,
			'react',
			['config-jsx-files', 'config-other', 'config-test-files'],
			'@standard-config/oxlint-react'
		);
		writeFileSync(
			join(root, base),
			"export default { plugins: [...['typescript']] };"
		);
		writeFileSync(
			join(root, jsx),
			`export default { rules: { ...(hasCore() ? { '${restricted}': ['error', {}] } : {}) } };`
		);
		writeFileSync(
			join(root, tests),
			`export default { rules: { '${restricted}': 'off' } };`
		);
		writeFileSync(join(root, other), 'export default { rules: {} };');

		assert.equal(buildInventory(options).hasErrors, false);

		writeFileSync(join(root, base), 'export default { plugins: [] };');
		assert.deepEqual(
			buildInventory(options).packages[0]?.undeclaredRulePlugins,
			[
				{ configPath: jsx, rule: restricted },
				{ configPath: tests, rule: restricted },
			]
		);

		writeFileSync(
			join(root, base),
			`export default { rules: { '${restricted}': 'error' } };`
		);
		writeFileSync(
			join(root, jsx),
			`export default { rules: { '${restricted}': 'error', '@typescript-eslint/no-restricted-types': 'off', 'eslint/no-broken': 'warn' } };`
		);
		writeFileSync(
			join(root, other),
			`export default { rules: { '${restricted}': 'warn' } };`
		);

		const report = buildInventory(options);

		assert.equal(report.hasErrors, true);
		assert.deepEqual(report.packages[0]?.unsupportedConfiguredRules, [
			{
				configPath: jsx,
				rule: '@typescript-eslint/no-restricted-types',
			},
		]);
		assert.deepEqual(report.packages[0]?.unexpectedBorrowedRules, [
			{ configPath: base, rule: restricted },
			{ configPath: jsx, rule: 'eslint/no-broken' },
			{ configPath: other, rule: restricted },
		]);

		writeFileSync(
			join(root, 'packages/react/package.json'),
			JSON.stringify({ name: '@test/other' })
		);

		const [foreign] = buildInventory(options).packages;

		assert.deepEqual(
			foreign?.unexpectedBorrowedRules.filter(
				({ configPath }) => configPath === tests
			),
			[{ configPath: tests, rule: restricted }]
		);
	});

	void test('fetches release Markdown from the GitHub API without decoding HTML entities', async () => {
		const body = '# Oxlint\n- Keep `<Thing>` &amp; unchanged\n';
		const url =
			'https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.85.0';
		const request = mock.fn<typeof fetch>(async (_input, options) => {
			assert.ok(options?.signal instanceof AbortSignal);
			assert.equal(options.signal.aborted, false);

			return Promise.resolve(Response.json({ body, html_url: url }));
		});

		const notes = await fetchReleaseNotes('1.85.0', request);
		const [input, init] = request.mock.calls[0]?.arguments ?? [];

		assert.equal(request.mock.callCount(), 1);
		assert.equal(
			input,
			'https://api.github.com/repos/oxc-project/oxc/releases/tags/oxlint_v1.85.0'
		);
		assert.deepEqual(init?.headers, {
			'Accept': 'application/vnd.github+json',
			'User-Agent': 'standard-config-oxlint-rule-inventory',
			'X-GitHub-Api-Version': '2022-11-28',
		});
		assert.deepEqual(notes, { body, url });
	});

	void test('accepts an empty release and falls back to its human-readable URL', async () => {
		assert.deepEqual(
			await fetchReleaseNotes('1.85.0', async () =>
				Promise.resolve(Response.json({ body: null }))
			),
			{
				body: '',
				url: 'https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.85.0',
			}
		);
	});

	void test('rejects a release API response that is not an object', async () => {
		await assert.rejects(
			fetchReleaseNotes('1.85.0', async () =>
				Promise.resolve(Response.json(null))
			),
			{ message: 'Expected a JSON object from the GitHub API' }
		);
	});

	void test('rejects release metadata without a `body` field', async () => {
		await assert.rejects(
			fetchReleaseNotes('1.85.0', async () =>
				Promise.resolve(Response.json({}))
			),
			{
				message: 'Expected the release `body` to be a string or `null`',
			}
		);
	});

	void test('rejects an HTML response instead of scraping a release page', async () => {
		await assert.rejects(
			fetchReleaseNotes('1.85.0', async () =>
				Promise.resolve(new Response('<html>Release page</html>'))
			),
			SyntaxError
		);
	});

	void test('includes the HTTP status text when GitHub provides it', async () => {
		await assert.rejects(
			fetchReleaseNotes('1.85.0', async () =>
				Promise.resolve(
					new Response(null, { status: 403, statusText: 'Forbidden' })
				)
			),
			{ message: 'GitHub returned HTTP 403 Forbidden' }
		);
	});

	for (const { remaining, status } of [
		{ remaining: '2', status: 403 },
		{ remaining: '0', status: 404 },
	]) {
		void test(`reports HTTP ${String(status)} without a rate limit warning when ${remaining} requests remain`, async () => {
			const response = new Response(null, {
				headers: { 'x-ratelimit-remaining': remaining },
				status,
			});

			await assert.rejects(
				fetchReleaseNotes('1.85.0', async () =>
					Promise.resolve(response)
				),
				{
					message: `GitHub returned HTTP ${String(status)}`,
				}
			);
		});
	}

	void test('reports when the GitHub API rate limit resets after HTTP 429', async () => {
		const response = new Response(null, {
			headers: {
				'x-ratelimit-remaining': '0',
				'x-ratelimit-reset': '1798817458',
			},
			status: 429,
		});

		await assert.rejects(
			fetchReleaseNotes('1.85.0', async () => Promise.resolve(response)),
			{
				message:
					'GitHub API rate limit exceeded (HTTP 429). The limit resets on Fri, 01 Jan 2027 15:30:58 GMT',
			}
		);
	});

	void test('reports rate limit errors even when the reset time is missing or invalid', async () => {
		for (const reset of [undefined, '1.5', '99999999999999']) {
			const headers = new Headers({ 'x-ratelimit-remaining': '0' });

			if (reset !== undefined) {
				headers.set('x-ratelimit-reset', reset);
			}

			const response = new Response(null, { headers, status: 403 });

			await assert.rejects(
				fetchReleaseNotes('1.85.0', async () =>
					Promise.resolve(response)
				),
				{ message: 'GitHub API rate limit exceeded (HTTP 403)' }
			);
		}
	});

	void test('preserves release request network failures', async () => {
		const error = new TypeError('fetch failed');

		await assert.rejects(
			fetchReleaseNotes('1.85.0', async () => Promise.reject(error)),
			(caughtError) => caughtError === error
		);
	});

	for (const { expectedFields, preload, title } of [
		{
			expectedFields: {
				releaseNotes: {
					body: '# Oxlint\n',
					url: 'https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.85.0',
				},
			},
			preload:
				"globalThis.fetch = () => Promise.resolve(Response.json({ body: '# Oxlint\\n', html_url: 'https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.85.0' }));",
			title: 'includes successful release notes in the JSON envelope',
		},
		{
			expectedFields: {
				releaseNotesError:
					'GitHub API rate limit exceeded (HTTP 403). The limit resets on Fri, 01 Jan 2027 15:30:58 GMT',
			},
			preload:
				"globalThis.fetch = () => Promise.resolve(new Response(null, { headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1798817458' }, status: 403 }));",
			title: 'includes the GitHub rate limit reset time in the JSON report after HTTP 403',
		},
		{
			expectedFields: {
				releaseNotesError: 'GitHub returned HTTP 403 Forbidden',
			},
			preload:
				"globalThis.fetch = () => Promise.resolve(new Response(null, { status: 403, statusText: 'Forbidden' }));",
			title: 'preserves the inventory report and exit status when the release API fails',
		},
	]) {
		void test(title, async () => {
			const params = [SCRIPT_PATH, '--json', '--tracked-only'];
			const [baseline, result] = await Promise.all([
				run(params),
				run([
					'--import',
					`data:text/javascript,${encodeURIComponent(preload)}`,
					...params,
					'--release-notes',
				]),
			]);

			assert.notEqual(baseline.status, null);
			assert.equal(result.status, baseline.status);

			const baselineOutput: unknown = JSON.parse(baseline.stdout);

			assert.ok(
				typeof baselineOutput === 'object' && baselineOutput !== null
			);
			assert.deepEqual(Object.keys(baselineOutput), ['report']);
			assert.deepEqual(JSON.parse(result.stdout) as unknown, {
				...baselineOutput,
				...expectedFields,
			});
		});
	}

	for (const path of [
		'packages',
		'packages/tracked',
		'packages/tracked/src',
		'packages/tracked/src/config-base',
		'packages/tracked/src/config-tracked',
		...TRACKED_PATHS,
	].toSorted()) {
		void test(`rejects a symbolic link at \`${path}\``, (t) => {
			const repositoryRoot = createInventoryFixture(t);
			const link = join(repositoryRoot, path);
			const target = join(repositoryRoot, 'untracked');

			renameSync(link, target);
			symlinkSync(target, link, TRACKED_PATHS.has(path) ? 'file' : 'dir');

			for (const scope of [{}, { trackedPaths: TRACKED_PATHS }]) {
				assert.throws(
					() =>
						buildInventory({
							registry: DISCOVERY_REGISTRY,
							repositoryRoot,
							version: '1.0.0',
							...scope,
						}),
					{ message: `Unexpected symbolic link at ${path}` }
				);
			}
		});
	}

	void test('rejects a missing tracked manifest', (t) => {
		const repositoryRoot = createInventoryFixture(t);
		const path = 'packages/tracked/package.json';

		rmSync(join(repositoryRoot, path));

		assert.throws(
			() =>
				buildInventory({
					registry: DISCOVERY_REGISTRY,
					repositoryRoot,
					trackedPaths: TRACKED_PATHS,
					version: '1.0.0',
				}),
			{ message: `Missing tracked file at ${path}` }
		);
	});

	void test('limits the inventory to tracked packages and overrides', (t) => {
		const repositoryRoot = createInventoryFixture(t);

		const report = buildInventory({
			registry: DISCOVERY_REGISTRY,
			repositoryRoot,
			trackedPaths: new Set([
				...TRACKED_PATHS,
				'packages/tracked/src/config-default/index.ts',
			]),
			version: '1.0.0',
		});

		assert.deepEqual(
			report.packages.map(({ packageName }) => packageName),
			['@test/tracked']
		);

		const [trackedPackage] = report.packages;

		assert.ok(trackedPackage);
		assert.deepEqual(trackedPackage.unsupportedConfiguredRules, [
			{
				configPath: 'packages/tracked/src/config-tracked/index.ts',
				rule: 'eslint/config-tracked',
			},
		]);
	});

	void test('skips invalid manifests in packages without a base config', (t) => {
		const repositoryRoot = createInventoryFixture(t);
		const packagePath = join(repositoryRoot, 'packages', 'helper');

		mkdirSync(join(repositoryRoot, 'packages/other/package.json'), {
			recursive: true,
		});
		mkdirSync(packagePath);
		symlinkSync(
			join(repositoryRoot, 'packages/tracked/package.json'),
			join(packagePath, 'package.json'),
			'file'
		);

		const report = buildInventory({
			registry: DISCOVERY_REGISTRY,
			repositoryRoot,
			version: '1.0.0',
		});

		assert.deepEqual(
			report.packages.map(({ packageName }) => packageName),
			['@test/tracked', '@test/untracked']
		);
	});

	void test('rejects a directory in place of a config during filesystem discovery', (t) => {
		const repositoryRoot = createInventoryFixture(t);
		const path = 'packages/tracked/src/config-tracked/index.ts';

		rmSync(join(repositoryRoot, path));
		mkdirSync(join(repositoryRoot, path));

		assert.throws(
			() =>
				buildInventory({
					registry: DISCOVERY_REGISTRY,
					repositoryRoot,
					version: '1.0.0',
				}),
			{ message: `Expected a regular file at ${path}` }
		);
	});

	void test('discovers packages and overrides from the filesystem by default', (t) => {
		const repositoryRoot = createInventoryFixture(t);

		const report = buildInventory({
			registry: DISCOVERY_REGISTRY,
			repositoryRoot,
			version: '1.0.0',
		});

		assert.deepEqual(
			report.packages.map(({ packageName }) => packageName),
			['@test/tracked', '@test/untracked']
		);

		const trackedPackage = report.packages.find(
			({ packageName }) => packageName === '@test/tracked'
		);

		assert.ok(trackedPackage);
		assert.deepEqual(
			trackedPackage.unsupportedConfiguredRules.map(
				({ configPath }) => configPath
			),
			[
				'packages/tracked/src/config-tracked/index.ts',
				'packages/tracked/src/config-untracked/index.ts',
			]
		);
	});

	void test('resolves NUL-delimited tracked paths through Git on `PATH`', () => {
		const execute = mock.fn(
			(_command: string, _params: string[], _cwd: string) => ({
				error: undefined,
				status: 0,
				stderr: '',
				stdout: './packages/tracked/package.json\0packages\\tracked\\src\\config-base\\index.ts\0',
			})
		);

		const trackedPaths = resolveTrackedPaths('/repository', execute);

		assert.equal(execute.mock.callCount(), 1);
		assert.deepEqual(execute.mock.calls[0]?.arguments, [
			'git',
			['ls-files', '-z', '--', 'packages'],
			'/repository',
		]);
		assert.deepEqual(
			[...trackedPaths],
			[
				'packages/tracked/package.json',
				'packages/tracked/src/config-base/index.ts',
			]
		);
	});

	void test('fails closed when Git cannot resolve tracked paths', () => {
		const execute = mock.fn(() => ({
			error: undefined,
			status: 128,
			stderr: 'fatal: not a git repository',
			stdout: '',
		}));

		assert.throws(() => resolveTrackedPaths('/repository', execute), {
			message:
				'Could not resolve tracked package paths with `git ls-files -z -- packages`. Git exited with status 128:\nfatal: not a git repository\nRun the inventory from a valid Git checkout and retry.',
		});
		assert.equal(execute.mock.callCount(), 1);
	});
});
