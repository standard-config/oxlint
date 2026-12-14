import type { TestContext } from 'node:test';
import type { RuleRegistry } from './inventory.ts';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import {
	copyFileSync,
	mkdirSync,
	mkdtempSync,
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
		`const config = {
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
			`const config = {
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

const createInventoryFixture = (t: TestContext): string => {
	const repositoryRoot = createTemporaryDirectory(t, 'inventory-');

	writePackageFixture(repositoryRoot, 'tracked', [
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
			'Usage: NODE_USE_ENV_PROXY=1 node .agents/skills/inventory/scripts/inventory.ts [--json] [--release-notes] [--tracked-only]'
		);
	});

	void test('documents exactly the options the parser accepts', async () => {
		const { stdout } = await run([SCRIPT_PATH, '--help']);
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

	void test('rejects unknown arguments with status 2', async () => {
		const result = await run([SCRIPT_PATH, '--foo']);

		assert.equal(result.status, 2);
		assert.equal(result.stdout, '');
		assert.equal(
			result.stderr,
			'Rule inventory failed: Unknown argument: --foo\n'
		);
	});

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

		const scriptPath = join(repositoryRoot, 'inventory.ts');

		writeFileSync(
			join(repositoryRoot, 'packages/tracked/src/config-base/index.ts'),
			"const config = { plugins: ['eslint', 'react'], rules: {} };\n"
		);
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

	void test('reads direct plugin entries alongside a conditional spread', () => {
		const config = parseConfigSource(`
		const config = {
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
			const config = {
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
			const config = { plugins, rules };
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
			const config = { ...base, ...override };
		`);

		assert.deepEqual(config, {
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
			const config = { rules: {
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
			const config = { rules: {
				...(selected ? { 'eslint/a': 'off' } : undefined),
				...(selected ? null : { 'eslint/b': 'off' }),
			} };
		`);

		assert.deepEqual(config.disabledRules, ['eslint/a', 'eslint/b']);
	});

	void test('reports an unresolved plugins array', () => {
		assert.throws(
			() =>
				parseConfigSource(
					"let plugins = ['eslint']; const config = { plugins };"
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
			const config = { rules: { 'eslint/no-debugger': selected ? 'warn' : 'off' } };
		`);

		assert.deepEqual(config.disabledRules, ['eslint/no-debugger']);
	});

	void test('reports rule maps and computed names that cannot be read statically', () => {
		assert.throws(
			() =>
				parseConfigSource(
					"const config = { rules: { [selected ? 'eslint/a' : 'eslint/b']: 'off' } };"
				),
			{
				message:
					"Cannot determine property name `[selected ? 'eslint/a' : 'eslint/b']` in the static inventory.",
			}
		);
		assert.throws(
			() =>
				parseConfigSource(
					'const config = { rules: { ...getRules() } };'
				),
			{
				message:
					'Cannot read `getRules()` as a local object literal for the static inventory.',
			}
		);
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
			`const config = {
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
			`const config = {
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
			"const config = { plugins: ['vitest'], rules: { 'eslint/no-broken': 'error' } };",
			"const config = { rules: { 'eslint/no-broken': 'warn' } };"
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
					'const plugins = [...plugins]; const config = { plugins };'
				),
			{ message: 'Cannot read a circular plugins array.' }
		);
	});

	void test('reports disabled borrowed rules in stylistic base and file overrides', (t) => {
		const root = createStylisticFixture(
			t,
			`const config = {
				plugins: ['eslint'],
				rules: { 'eslint/no-broken': 'allow', 'stylistic/custom': 'off' },
			};`,
			"const config = { rules: { 'eslint/no-broken': [0] } };"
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
			"const config = { plugins: ['eslint'] };",
			"const config = { rules: { 'eslint/no-broken': ['warn', { option: 'off' }] } };"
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
			"const config = { plugins: ['eslint'], rules: { '@typescript-eslint/custom/plugin-rule': 'off' } };",
			'const config = { rules: {} };'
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
			"const config = { plugins: ['eslint'] };",
			"let severity = 'off'; const config = { rules: { 'eslint/no-broken': severity } };"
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
			"const config = { plugins: ['eslint'] };",
			'const config = { plugins: getPlugins() };'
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
			"const config = { plugins: [...['typescript']] };"
		);
		writeFileSync(
			join(root, jsx),
			`const config = { rules: { ...(hasCore() ? { '${restricted}': ['error', {}] } : {}) } };`
		);
		writeFileSync(
			join(root, tests),
			`const config = { rules: { '${restricted}': 'off' } };`
		);
		writeFileSync(join(root, other), 'const config = { rules: {} };');

		assert.equal(buildInventory(options).hasErrors, false);

		writeFileSync(join(root, base), 'const config = { plugins: [] };');
		assert.deepEqual(
			buildInventory(options).packages[0]?.undeclaredRulePlugins,
			[
				{ configPath: jsx, rule: restricted },
				{ configPath: tests, rule: restricted },
			]
		);

		writeFileSync(
			join(root, base),
			`const config = { rules: { '${restricted}': 'error' } };`
		);
		writeFileSync(
			join(root, jsx),
			`const config = { rules: { '${restricted}': 'error', '@typescript-eslint/no-restricted-types': 'off', 'eslint/no-broken': 'warn' } };`
		);
		writeFileSync(
			join(root, other),
			`const config = { rules: { '${restricted}': 'warn' } };`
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
			{ message: 'The release note response was not a JSON object.' }
		);
	});

	void test('rejects release metadata without a Markdown body', async () => {
		await assert.rejects(
			fetchReleaseNotes('1.85.0', async () =>
				Promise.resolve(Response.json({}))
			),
			{
				message:
					'The release note response must contain a Markdown body or null.',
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

	void test('reports release API HTTP failures', async () => {
		await assert.rejects(
			fetchReleaseNotes('1.85.0', async () =>
				Promise.resolve(
					new Response(null, { status: 403, statusText: 'Forbidden' })
				)
			),
			{ message: 'Release note request failed with 403 Forbidden.' }
		);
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
					'Release note request failed with 403 Forbidden.',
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

	void test('limits the inventory to tracked packages and overrides', (t) => {
		const repositoryRoot = createInventoryFixture(t);

		const report = buildInventory({
			registry: DISCOVERY_REGISTRY,
			repositoryRoot,
			trackedPaths: new Set([
				'packages/tracked/package.json',
				'packages/tracked/src/config-base/index.ts',
				'packages/tracked/src/config-tracked/index.ts',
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
