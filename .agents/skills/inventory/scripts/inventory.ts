import type { Stats } from 'node:fs';
import type TypeScript from 'typescript';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import process from 'node:process';

const RELEASE_TIMEOUT_MS = 15_000;

const SCRIPT_DIRECTORY = import.meta.dirname;

export const OPTIONS = [
	'--help',
	'--json',
	'--release-notes',
	'--tracked-only',
] as const;

let syntaxChecker: TypeScript.Program;
let ts: typeof TypeScript;

// Load TypeScript on demand so the CLI can report a missing installation.
export const loadTypeScript = async (): Promise<void> => {
	const module = await import('typescript');

	ts = module.default;

	// Check syntax without loading imports or ambient types.
	syntaxChecker = ts.createProgram([], { noLib: true, types: [] });
};

// Find the repository root by searching upward from the given path.
const findRepositoryRoot = (startPath: string): string => {
	let currentPath = resolve(startPath);

	while (true) {
		if (
			lstatSync(join(currentPath, 'packages'), {
				throwIfNoEntry: false,
			}) &&
			existsSync(join(currentPath, 'pnpm-workspace.yaml'))
		) {
			return currentPath;
		}

		const parentPath = dirname(currentPath);

		if (parentPath === currentPath) {
			throw new Error(
				`Could not find the repository root above ${startPath}.`
			);
		}

		currentPath = parentPath;
	}
};

// Resolve Oxlint on demand so the CLI can report a missing installation.
const resolveOxlintBinPath = (): string =>
	join(
		dirname(createRequire(import.meta.url).resolve('oxlint/package.json')),
		'bin',
		'oxlint'
	);

type CliOptions = {
	help: boolean;
	json: boolean;
	releaseNotes: boolean;
	trackedOnly: boolean;
};

type ConfigSource = {
	configuredRules: string[];
	declaredPlugins: string[];
	directPlugins: string[];
	disabledRules: string[];
	rules: string[];
	unresolvedSeverities: string[];
};

type InventoryOptions = {
	registry: RuleRegistry;
	repositoryRoot: string;
	trackedPaths?: ReadonlySet<string>;
	version: string;
};

type PackageFiles = {
	baseConfigPath: string;
	overrideConfigPaths: string[];
	packageJsonPath: string;
	packagePath: string;
};

type RuleLocation = {
	configPath: string;
	rule: string;
};

type PackageInventory = {
	configuredStableRuleCount: number;
	disabledBorrowedRules: RuleLocation[];
	missingBaseRulesForOverrides: RuleLocation[];
	missingStableRules: string[];
	ownedPlugins: string[];
	packageName: string;
	packagePath: string;
	stableRuleCount: number;
	undeclaredRulePlugins: RuleLocation[];
	unexpectedBorrowedRules: RuleLocation[];
	unrecognizedOwnedPlugins: string[];
	unsupportedConfiguredRules: RuleLocation[];
};

type ReleaseNotes = {
	body: string;
	url: string;
};

export type InventoryReport = {
	hasErrors: boolean;
	packages: PackageInventory[];
	registry: {
		nurseryRuleCount: number;
		stableRuleCount: number;
		totalRuleCount: number;
	};
	releaseUrl: string;
	version: string;
};

export type RegistryRule = {
	category: string;
	name: string;
	source: string;
};

export type RuleRegistry = {
	categoryCounts: Record<string, number>;
	rules: RegistryRule[];
	totalRuleCount: number;
};

export class RegistryFormatError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'RegistryFormatError';
	}
}

// Check for an object, excluding arrays and `null`.
const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

// Use forward slashes and strip a leading `./` from a repository path.
const normalizeRepositoryRelativePath = (path: string): string =>
	path.replaceAll('\\', '/').replace(/^\.\/+/, '');

// Return the path relative to the repository root, using forward slashes.
const getRepositoryRelativePath = (
	repositoryRoot: string,
	path: string
): string => normalizeRepositoryRelativePath(relative(repositoryRoot, path));

// Oxlint accepts these aliases for built-in plugins.
const PLUGIN_ALIASES = new Map([
	['@typescript-eslint', 'typescript'],
	['deepscan', 'oxc'],
	['import-x', 'import'],
	['jsx-a11y-x', 'jsx-a11y'],
	['jsx_a11y', 'jsx-a11y'],
	['jsx_a11y-x', 'jsx-a11y'],
	['react-hooks', 'react'],
	['react_hooks', 'react'],
	['react_perf', 'react-perf'],
	['typescript-eslint', 'typescript'],
	['typescript_eslint', 'typescript'],
]);

// Normalize npm plugin names and resolve aliases for built-in Oxlint plugins.
const normalizePluginName = (plugin: string): string => {
	const name = plugin
		.replace(/^(@[^/]+)\/(?:eslint|oxlint)-plugin$/, '$1')
		.replace(/^(@[^/]+\/)?(?:eslint|oxlint)-plugin-/, '$1');
	return PLUGIN_ALIASES.get(name) ?? name;
};

// Return the declared plugin prefix, including scoped package names.
const getRuleSource = (rule: string): string => {
	const separator = rule.startsWith('@')
		? rule.lastIndexOf('/')
		: rule.indexOf('/');
	return separator === -1 ? '' : rule.slice(0, separator);
};

// Accept core plugin prefixes, aliases, and the empty prefix for bare rules.
const isCoreRuleSource = (
	source: string,
	registrySources: ReadonlySet<string>
): boolean => {
	if (!source) {
		return true;
	}

	const plugin = normalizePluginName(source);
	return registrySources.has(
		plugin === '@next' || plugin === '@next/next' ? 'nextjs' : plugin
	);
};

// Read a statically known property name.
const getPropertyName = (
	name: TypeScript.PropertyName,
	variables: ReadonlyMap<string, TypeScript.Expression>
): string => {
	if (ts.isComputedPropertyName(name)) {
		const key = resolveExpression(name.expression, variables);

		if (ts.isStringLiteralLike(key) || ts.isNumericLiteral(key)) {
			return key.text;
		}
	}

	if (
		ts.isIdentifier(name) ||
		ts.isNumericLiteral(name) ||
		ts.isStringLiteralLike(name)
	) {
		return name.text;
	}

	throw new Error(
		`Cannot determine property name \`${name.getText()}\` in the static inventory.`
	);
};

// Strip parentheses and type-only syntax to expose the underlying expression.
const unwrapExpression = (
	expression: TypeScript.Expression
): TypeScript.Expression => {
	let currentExpression = expression;

	while (
		ts.isAsExpression(currentExpression) ||
		ts.isNonNullExpression(currentExpression) ||
		ts.isParenthesizedExpression(currentExpression) ||
		ts.isSatisfiesExpression(currentExpression) ||
		ts.isTypeAssertionExpression(currentExpression)
	) {
		currentExpression = currentExpression.expression;
	}

	return currentExpression;
};

// Map local constant bindings to their declared initializers.
const collectVariables = (
	sourceFile: TypeScript.SourceFile
): Map<string, TypeScript.Expression> => {
	const variables = new Map<string, TypeScript.Expression>();

	for (const statement of sourceFile.statements) {
		if (
			!ts.isVariableStatement(statement) ||
			/* oxlint-disable-next-line eslint/no-bitwise */
			!(statement.declarationList.flags & ts.NodeFlags.Const)
		) {
			continue;
		}

		for (const declaration of statement.declarationList.declarations) {
			if (ts.isIdentifier(declaration.name) && declaration.initializer) {
				variables.set(declaration.name.text, declaration.initializer);
			}
		}
	}

	return variables;
};

// Follow local references, stopping at unknown names or cycles.
const resolveExpression = (
	expression: TypeScript.Expression,
	variables: ReadonlyMap<string, TypeScript.Expression>,
	seenIdentifiers = new Set<string>()
): TypeScript.Expression => {
	const unwrappedExpression = unwrapExpression(expression);

	if (ts.isConditionalExpression(unwrappedExpression)) {
		const condition = resolveExpression(
			unwrappedExpression.condition,
			variables,
			new Set(seenIdentifiers)
		);

		if (
			condition.kind === ts.SyntaxKind.TrueKeyword ||
			condition.kind === ts.SyntaxKind.FalseKeyword
		) {
			const branch =
				condition.kind === ts.SyntaxKind.TrueKeyword
					? unwrappedExpression.whenTrue
					: unwrappedExpression.whenFalse;
			return resolveExpression(branch, variables, seenIdentifiers);
		}
	}

	if (!ts.isIdentifier(unwrappedExpression)) {
		return unwrappedExpression;
	}

	if (seenIdentifiers.has(unwrappedExpression.text)) {
		return unwrappedExpression;
	}

	const initializer = variables.get(unwrappedExpression.text);

	if (!initializer) {
		return unwrappedExpression;
	}

	seenIdentifiers.add(unwrappedExpression.text);
	return resolveExpression(initializer, variables, seenIdentifiers);
};

// Spreads declare plugins without transferring ownership of their rules.
const collectPlugins = (
	expression: TypeScript.Expression,
	variables: ReadonlyMap<string, TypeScript.Expression>,
	declared: Set<string>,
	direct?: Set<string>,
	seen = new Set<TypeScript.Expression>()
): void => {
	const plugins = resolveExpression(expression, variables);

	if (seen.has(plugins)) {
		throw new Error('Cannot read a circular plugins array.');
	}

	seen.add(plugins);

	if (ts.isConditionalExpression(plugins)) {
		collectPlugins(
			plugins.whenTrue,
			variables,
			declared,
			direct,
			new Set(seen)
		);
		collectPlugins(plugins.whenFalse, variables, declared, direct, seen);
		return;
	}

	if (!ts.isArrayLiteralExpression(plugins)) {
		throw new Error(
			'Cannot read the plugins array. Use a local array literal.'
		);
	}

	for (const element of plugins.elements) {
		const resolvedElement = unwrapExpression(element);

		if (ts.isStringLiteralLike(resolvedElement)) {
			const name = normalizePluginName(resolvedElement.text);
			declared.add(name);
			direct?.add(name);
		} else if (ts.isSpreadElement(resolvedElement)) {
			collectPlugins(
				resolvedElement.expression,
				variables,
				declared,
				undefined,
				new Set(seen)
			);
		} else {
			throw new Error(
				'Cannot read the plugins array. Use direct string entries or spreads.'
			);
		}
	}
};

// Find possible scalar severities, following only the first value of each rule
// tuple. An empty spread can leave the severity to a later element.
const getRuleSeverities = (
	setting: TypeScript.Expression,
	variables: ReadonlyMap<string, TypeScript.Expression>,
	ancestors = new Set<TypeScript.Expression>()
): Array<TypeScript.Expression | undefined> => {
	const value = resolveExpression(setting, variables);

	if (ancestors.has(value)) {
		// A circular tuple has an unknown severity, even inside a spread.
		return [value];
	}

	const seen = new Set(ancestors).add(value);

	if (ts.isConditionalExpression(value)) {
		return [
			...getRuleSeverities(value.whenTrue, variables, seen),
			...getRuleSeverities(value.whenFalse, variables, seen),
		];
	}

	if (ts.isArrayLiteralExpression(value)) {
		const candidates: Array<TypeScript.Expression | undefined> = [];

		for (const element of value.elements) {
			if (!ts.isSpreadElement(element)) {
				return [
					...candidates,
					...getRuleSeverities(element, variables, seen),
				];
			}

			const spread = getRuleSeverities(
				element.expression,
				variables,
				seen
			);
			candidates.push(
				...spread.filter((candidate) => candidate !== undefined)
			);

			if (!spread.includes(undefined)) {
				return candidates;
			}
		}

		candidates.push(undefined);
		return candidates;
	}

	return [value];
};

type RuleSeverity = 'disabled' | 'enabled' | 'unknown';

// Classify a literal severity as enabled, disabled, or unknown.
const classifySeverity = (
	severity: TypeScript.Expression | undefined
): RuleSeverity => {
	if (!severity) {
		return 'unknown';
	}

	if (ts.isStringLiteralLike(severity)) {
		if (severity.text === 'allow' || severity.text === 'off') {
			return 'disabled';
		}
		return ['deny', 'error', 'warn'].includes(severity.text)
			? 'enabled'
			: 'unknown';
	}

	let value = severity;
	let sign = 1;

	while (
		ts.isPrefixUnaryExpression(value) &&
		(value.operator === ts.SyntaxKind.PlusToken ||
			value.operator === ts.SyntaxKind.MinusToken)
	) {
		if (value.operator === ts.SyntaxKind.MinusToken) {
			sign = -sign;
		}

		value = unwrapExpression(value.operand);
	}

	if (!ts.isNumericLiteral(value)) {
		return 'unknown';
	}

	const numeric = sign * Number(value.text);

	if (numeric === 0) {
		return 'disabled';
	}
	return numeric === 1 || numeric === 2 ? 'enabled' : 'unknown';
};

// `undefined` marks a branch where the property is absent.
type ObjectProperties = Map<string, Set<TypeScript.Expression | undefined>>;

// Apply spreads and property assignments in source order. When a condition is
// unknown, keep the possible values from both branches.
const collectObjectProperties = (
	expression: TypeScript.Expression,
	variables: ReadonlyMap<string, TypeScript.Expression>,
	entries: ObjectProperties,
	ancestors = new Set<TypeScript.Expression>()
): void => {
	const value = resolveExpression(expression, variables);

	if (ancestors.has(value)) {
		return;
	}

	const seen = new Set(ancestors).add(value);

	if (ts.isConditionalExpression(value)) {
		const whenTrue = new Map(entries);
		collectObjectProperties(value.whenTrue, variables, whenTrue, seen);
		collectObjectProperties(value.whenFalse, variables, entries, seen);

		const names = new Set([...whenTrue.keys(), ...entries.keys()]);

		for (const name of names) {
			const left = whenTrue.get(name) ?? new Set([undefined]);
			const right = entries.get(name) ?? new Set([undefined]);
			entries.set(name, left.union(right));
		}
		return;
	}

	// These literal spread operands have no enumerable properties.
	if (
		(ts.isIdentifier(value) && value.text === 'undefined') ||
		value.kind === ts.SyntaxKind.NullKeyword ||
		value.kind === ts.SyntaxKind.TrueKeyword ||
		value.kind === ts.SyntaxKind.FalseKeyword ||
		ts.isNumericLiteral(value) ||
		(ts.isStringLiteralLike(value) && value.text === '') ||
		(ts.isArrayLiteralExpression(value) && value.elements.length === 0)
	) {
		return;
	}

	if (!ts.isObjectLiteralExpression(value)) {
		throw new Error(
			`Cannot read \`${value.getText()}\` as a local object literal for the static inventory.`
		);
	}

	for (const property of value.properties) {
		if (ts.isSpreadAssignment(property)) {
			collectObjectProperties(
				property.expression,
				variables,
				entries,
				seen
			);
			continue;
		}

		if (
			!ts.isPropertyAssignment(property) &&
			!ts.isShorthandPropertyAssignment(property)
		) {
			throw new Error(
				`Cannot read \`${property.name.getText()}\` as a static property assignment.`
			);
		}

		const name = getPropertyName(property.name, variables);

		const setting = ts.isPropertyAssignment(property)
			? property.initializer
			: property.name;
		entries.set(name, new Set([setting]));
	}
};

// Keep all possible severities for diagnostics. A rule counts toward coverage
// only if every branch sets a known severity.
const getRuleSettings = (
	expression: TypeScript.Expression | undefined,
	variables: ReadonlyMap<string, TypeScript.Expression>
): Map<string, Set<RuleSeverity | undefined>> => {
	const raw: ObjectProperties = new Map();

	if (expression) {
		collectObjectProperties(expression, variables, raw);
	}

	const settings = new Map<string, Set<RuleSeverity | undefined>>();

	for (const [name, values] of raw) {
		const severities = new Set<RuleSeverity | undefined>();

		for (const value of values) {
			if (!value) {
				severities.add(undefined);
				continue;
			}

			for (const severity of getRuleSeverities(value, variables)) {
				severities.add(classifySeverity(severity));
			}
		}

		settings.set(name, severities);
	}
	return settings;
};

// Count competing default exports even when only one is an expression.
const isConfigExport = (statement: TypeScript.Statement): boolean => {
	if (ts.isExportDeclaration(statement)) {
		const { exportClause, isTypeOnly } = statement;

		if (!exportClause || isTypeOnly) {
			return false;
		}

		if (ts.isNamespaceExport(exportClause)) {
			return exportClause.name.text === 'default';
		}

		return exportClause.elements.some(
			(entry) => !entry.isTypeOnly && entry.name.text === 'default'
		);
	}

	if (
		ts.isClassDeclaration(statement) ||
		ts.isFunctionDeclaration(statement)
	) {
		return (
			statement.modifiers?.some(
				(modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword
			) ?? false
		);
	}

	return ts.isExportAssignment(statement);
};

// Read direct plugin entries and rule settings without evaluating the config.
export const parseConfigSource = (
	sourceText: string,
	fileName = 'config.ts'
): ConfigSource => {
	const sourceFile = ts.createSourceFile(
		fileName,
		sourceText,
		ts.ScriptTarget.Latest,
		true,
		ts.ScriptKind.TS
	);
	const [error] = syntaxChecker.getSyntacticDiagnostics(sourceFile);

	if (error) {
		const { character, line } = sourceFile.getLineAndCharacterOfPosition(
			error.start
		);
		const message = ts.flattenDiagnosticMessageText(
			error.messageText,
			'\n'
		);

		throw new Error(
			`Syntax error at ${line + 1}:${character + 1}. ${message}`
		);
	}

	const [assignment, other] = sourceFile.statements.filter(isConfigExport);

	if (
		!assignment ||
		other !== undefined ||
		!ts.isExportAssignment(assignment) ||
		assignment.isExportEquals
	) {
		throw new Error('Expected one `export default` expression.');
	}

	const variables = collectVariables(sourceFile);
	const configExpression = resolveExpression(
		assignment.expression,
		variables
	);

	if (!ts.isObjectLiteralExpression(configExpression)) {
		throw new Error(
			'Cannot resolve the default export to a local object literal.'
		);
	}

	const properties: ObjectProperties = new Map();
	collectObjectProperties(configExpression, variables, properties);
	const declaredPlugins = new Set<string>();
	const directPlugins = new Set<string>();

	for (const plugins of properties.get('plugins') ?? []) {
		if (plugins) {
			collectPlugins(plugins, variables, declaredPlugins, directPlugins);
		}
	}

	const disabledRules = new Set<string>();
	const rules = new Set<string>();
	const unresolvedSeverities = new Set<string>();

	let configuredRules: Set<string> | undefined;

	for (const ruleMap of properties.get('rules') ?? []) {
		const configured = new Set<string>();

		for (const [name, severities] of getRuleSettings(ruleMap, variables)) {
			rules.add(name);

			if (severities.has('disabled')) {
				disabledRules.add(name);
			} else if (severities.has('unknown')) {
				unresolvedSeverities.add(name);
			}

			if (!severities.has(undefined) && !severities.has('unknown')) {
				configured.add(name);
			}
		}

		configuredRules =
			configuredRules?.intersection(configured) ?? configured;
	}

	return {
		configuredRules: [...(configuredRules ?? [])].toSorted(),
		declaredPlugins: [...declaredPlugins].toSorted(),
		directPlugins: [...directPlugins].toSorted(),
		disabledRules: [...disabledRules].toSorted(),
		rules: [...rules].toSorted(),
		unresolvedSeverities: [...unresolvedSeverities].toSorted(),
	};
};

// Read a rule from its registry row, skipping table headers and separators.
const parseRegistryTableRow = (
	line: string,
	category: string,
	lineNumber: number
): RegistryRule | undefined => {
	if (!line.startsWith('|')) {
		return undefined;
	}

	const cells = line
		.split('|')
		.slice(1, -1)
		.map((cell) => cell.trim());

	if (
		cells[0] === 'Rule name' ||
		cells[0] === undefined ||
		/^-+$/.test(cells[0])
	) {
		return undefined;
	}

	if (cells.length !== 5 || !cells[0] || !cells[1]) {
		throw new RegistryFormatError(
			`Unexpected rule table row at line ${lineNumber}: ${line}`
		);
	}

	return {
		category,
		name: cells[0],
		source: cells[1].replaceAll('_', '-'),
	};
};

// Parse and validate the Markdown registry emitted by the installed Oxlint.
export const parseRuleRegistry = (output: string): RuleRegistry => {
	const categoryCounts = new Map<string, number>();
	const parsedCategoryCounts = new Map<string, number>();
	const rules: RegistryRule[] = [];
	let currentCategory: string | undefined;
	let declaredTotal: number | undefined;

	for (const [lineIndex, rawLine] of output.split(/\r?\n/).entries()) {
		const line = rawLine.trimEnd();
		const categoryMatch = /^## (.+?) \((\d+)\)$/.exec(line);
		const totalMatch = /^Total: (\d+)$/.exec(line);

		if (categoryMatch) {
			const [, category, categoryCount] = categoryMatch;

			if (!category || !categoryCount) {
				throw new RegistryFormatError(
					`Unexpected category heading at line ${String(lineIndex + 1)}.`
				);
			}

			currentCategory = category;
			categoryCounts.set(currentCategory, Number(categoryCount));
			continue;
		}

		if (totalMatch?.[1]) {
			declaredTotal = Number(totalMatch[1]);
			continue;
		}

		if (!currentCategory) {
			continue;
		}

		const rule = parseRegistryTableRow(
			line,
			currentCategory,
			lineIndex + 1
		);

		if (!rule) {
			continue;
		}

		rules.push(rule);
		parsedCategoryCounts.set(
			currentCategory,
			(parsedCategoryCounts.get(currentCategory) ?? 0) + 1
		);
	}

	if (categoryCounts.size === 0) {
		throw new RegistryFormatError('No Oxlint rule categories were found.');
	}

	if (declaredTotal === undefined) {
		throw new RegistryFormatError(
			'The Oxlint registry did not declare a total.'
		);
	}

	for (const [category, expectedCount] of categoryCounts) {
		const parsedCount = parsedCategoryCounts.get(category) ?? 0;

		if (parsedCount !== expectedCount) {
			throw new RegistryFormatError(
				`Category ${category} declared ${expectedCount} rules but ${parsedCount} were parsed.`
			);
		}
	}

	if (rules.length !== declaredTotal) {
		throw new RegistryFormatError(
			`The registry declared ${declaredTotal} rules but ${rules.length} were parsed.`
		);
	}

	const ruleKeys = new Set<string>();

	for (const rule of rules) {
		const ruleKey = `${rule.source}/${rule.name}`;

		if (ruleKeys.has(ruleKey)) {
			throw new RegistryFormatError(
				`Duplicate registry rule: ${ruleKey}.`
			);
		}

		ruleKeys.add(ruleKey);
	}

	return {
		categoryCounts: Object.fromEntries(categoryCounts),
		rules,
		totalRuleCount: declaredTotal,
	};
};

type CommandResult = {
	error: Error | undefined;
	status: number | undefined;
	stderr: string;
	stdout: string;
};

type RunCommand = (
	command: string,
	arguments_: string[],
	cwd: string
) => CommandResult;

// Run a command and capture its output, exit status, and any launch error.
const runCommand: RunCommand = (command, arguments_, cwd) => {
	const result = spawnSync(command, arguments_, {
		cwd,
		encoding: 'utf8',
	});

	return {
		error: result.error,
		status: result.status ?? undefined,
		stderr: result.stderr,
		stdout: result.stdout,
	};
};

// List the files Git tracks under `packages`, relative to the repository root.
export const resolveTrackedPaths = (
	repositoryRoot: string,
	execute: RunCommand = runCommand
): ReadonlySet<string> => {
	const result = execute(
		'git',
		['ls-files', '-z', '--', 'packages'],
		repositoryRoot
	);

	if (result.error) {
		throw new Error(
			`Could not execute Git through PATH while resolving tracked package paths: ${result.error.message}. Ensure Git is available through PATH and retry.`,
			{ cause: result.error }
		);
	}

	if (result.status !== 0) {
		const detail = [result.stderr, result.stdout]
			.filter(Boolean)
			.join('\n')
			.trim();
		const detailSuffix = detail ? `:\n${detail}` : '.';

		throw new Error(
			`Could not resolve tracked package paths with \`git ls-files -z -- packages\`. Git exited with status ${String(result.status)}${detailSuffix}\nRun the inventory from a valid Git checkout and retry.`
		);
	}

	return new Set(
		result.stdout
			.split('\0')
			.filter(Boolean)
			.map(normalizeRepositoryRelativePath)
	);
};

type RunOxlint = (arguments_: string[]) => string;

// Use the empty inventory config to read the rule registry without loading
// project configs or their build outputs.
const runOxlint: RunOxlint = (arguments_) => {
	const result = spawnSync(
		process.execPath,
		[
			resolveOxlintBinPath(),
			'--config',
			join(SCRIPT_DIRECTORY, 'inventory.oxlintrc.json'),
			...arguments_,
		],
		{
			cwd: findRepositoryRoot(SCRIPT_DIRECTORY),
			encoding: 'utf8',
			env: {
				...process.env,
				FORCE_COLOR: '0',
				NO_COLOR: '1',
			},
		}
	);

	if (result.error) {
		throw new Error(`Could not execute Oxlint: ${result.error.message}`, {
			cause: result.error,
		});
	}

	if (result.status !== 0) {
		const detail = [result.stderr, result.stdout]
			.filter(Boolean)
			.join('\n')
			.trim();

		throw new Error(
			`Oxlint exited with status ${String(result.status)}${detail ? `:\n${detail}` : '.'}`
		);
	}

	return result.stdout;
};

// Extract the installed version from Oxlint’s CLI output.
const parseOxlintVersion = (output: string): string => {
	const version = /\d+\.\d+\.\d+(?:-[\w.-]+)?/.exec(output)?.[0];

	if (!version) {
		throw new Error(
			`Could not parse the installed Oxlint version from: ${output}`
		);
	}

	return version;
};

// Read the rule registry from `oxlint --rules --format=default`.
export const resolveRuleRegistry = (
	execute: RunOxlint = runOxlint
): RuleRegistry => parseRuleRegistry(execute(['--rules', '--format=default']));

// Prefix config parse errors with the path relative to the repository root.
const readConfigSource = (
	repositoryRoot: string,
	configPath: string
): ConfigSource => {
	const source = readFileSync(configPath, 'utf8');

	try {
		return parseConfigSource(source, configPath);
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		const relativeConfigPath = getRepositoryRelativePath(
			repositoryRoot,
			configPath
		);

		throw new Error(`${relativeConfigPath}: ${message}`, { cause: error });
	}
};

// Read the `name` string from a package manifest.
const readPackageName = (packagePath: string): string => {
	const packageJson: unknown = JSON.parse(readFileSync(packagePath, 'utf8'));

	if (!isRecord(packageJson) || typeof packageJson.name !== 'string') {
		throw new Error(`Could not read a package name from ${packagePath}.`);
	}

	return packageJson.name;
};

// Check each component because `lstat` follows links in parent directories.
const findInventoryEntry = (
	repositoryRoot: string,
	path: string
): Stats | undefined => {
	let current = repositoryRoot;

	for (const part of relative(repositoryRoot, dirname(path)).split(sep)) {
		current = join(current, part);
		const entry = lstatSync(current, { throwIfNoEntry: false });

		if (entry?.isSymbolicLink()) {
			throw new Error(
				`Unexpected symbolic link at ${getRepositoryRelativePath(repositoryRoot, current)}`
			);
		}

		if (!entry?.isDirectory()) {
			return undefined;
		}
	}

	return lstatSync(path, { throwIfNoEntry: false });
};

// Require a regular file once discovery selects a manifest or config.
const checkInventoryFile = (
	repositoryRoot: string,
	path: string,
	entry: Stats
): void => {
	if (entry.isSymbolicLink()) {
		throw new Error(
			`Unexpected symbolic link at ${getRepositoryRelativePath(repositoryRoot, path)}`
		);
	}

	if (!entry.isFile()) {
		throw new Error(
			`Expected a regular file at ${getRepositoryRelativePath(repositoryRoot, path)}`
		);
	}
};

// Let each discovery mode decide how to handle missing files.
const hasInventoryFile = (repositoryRoot: string, path: string): boolean => {
	const entry = findInventoryEntry(repositoryRoot, path);

	if (!entry) {
		return false;
	}

	checkInventoryFile(repositoryRoot, path, entry);

	return true;
};

// Find package manifests, base configs, and overrides in the working tree.
const discoverFilesystemPackageFiles = (
	repositoryRoot: string
): PackageFiles[] => {
	const packagesPath = join(repositoryRoot, 'packages');
	const packageFiles: PackageFiles[] = [];

	if (lstatSync(packagesPath).isSymbolicLink()) {
		throw new Error('Unexpected symbolic link at packages');
	}

	const packageNames = readdirSync(packagesPath).toSorted((left, right) =>
		left.localeCompare(right)
	);

	for (const packageName of packageNames) {
		const packagePath = join(packagesPath, packageName);
		const packageJsonPath = join(packagePath, 'package.json');
		const sourcePath = join(packagePath, 'src');
		const baseConfigPath = join(sourcePath, 'config-base', 'index.ts');
		const manifest = findInventoryEntry(repositoryRoot, packageJsonPath);

		if (!manifest || !hasInventoryFile(repositoryRoot, baseConfigPath)) {
			continue;
		}

		checkInventoryFile(repositoryRoot, packageJsonPath, manifest);

		const overrideConfigPaths = readdirSync(sourcePath)
			.filter(
				(name) =>
					name.startsWith('config-') &&
					name !== 'config-base' &&
					name !== 'config-default'
			)
			.map((name) => join(sourcePath, name, 'index.ts'))
			.filter((path) => hasInventoryFile(repositoryRoot, path))
			.toSorted();

		packageFiles.push({
			baseConfigPath,
			overrideConfigPaths,
			packageJsonPath,
			packagePath,
		});
	}

	return packageFiles;
};

// Find package manifests, base configs, and overrides among Git-tracked paths.
const discoverTrackedPackageFiles = (
	repositoryRoot: string,
	trackedPaths: ReadonlySet<string>
): PackageFiles[] => {
	const normalizedTrackedPaths = new Set(
		[...trackedPaths].map(normalizeRepositoryRelativePath)
	);
	const packageNames = new Set<string>();

	for (const trackedPath of normalizedTrackedPaths) {
		const [packagesDirectory, packageName, fileName, ...remainingSegments] =
			trackedPath.split('/');

		if (
			packagesDirectory === 'packages' &&
			packageName &&
			fileName === 'package.json' &&
			remainingSegments.length === 0
		) {
			packageNames.add(packageName);
		}
	}

	const packageFiles: PackageFiles[] = [];

	for (const packageName of [...packageNames].toSorted()) {
		const packageRelativePath = `packages/${packageName}`;
		const packageJsonRelativePath = `${packageRelativePath}/package.json`;
		const baseConfigRelativePath = `${packageRelativePath}/src/config-base/index.ts`;

		if (!normalizedTrackedPaths.has(baseConfigRelativePath)) {
			continue;
		}

		const overrideConfigPaths = [...normalizedTrackedPaths]
			.filter((trackedPath) => {
				const [
					packagesDirectory,
					candidatePackageName,
					sourceDirectory,
					configDirectory,
					fileName,
					...remainingSegments
				] = trackedPath.split('/');

				return (
					packagesDirectory === 'packages' &&
					candidatePackageName === packageName &&
					sourceDirectory === 'src' &&
					configDirectory?.startsWith('config-') &&
					configDirectory !== 'config-base' &&
					configDirectory !== 'config-default' &&
					fileName === 'index.ts' &&
					remainingSegments.length === 0
				);
			})
			.map((trackedPath) => join(repositoryRoot, trackedPath))
			.toSorted();

		const baseConfigPath = join(repositoryRoot, baseConfigRelativePath);
		const packageJsonPath = join(repositoryRoot, packageJsonRelativePath);

		for (const path of [
			packageJsonPath,
			baseConfigPath,
			...overrideConfigPaths,
		]) {
			if (!hasInventoryFile(repositoryRoot, path)) {
				throw new Error(
					`Missing tracked file at ${getRepositoryRelativePath(repositoryRoot, path)}`
				);
			}
		}

		packageFiles.push({
			baseConfigPath,
			overrideConfigPaths,
			packageJsonPath,
			packagePath: join(repositoryRoot, packageRelativePath),
		});
	}

	return packageFiles;
};

// Find package files in the working tree, using only tracked paths if supplied.
const discoverPackageFiles = (
	repositoryRoot: string,
	trackedPaths?: ReadonlySet<string>
): PackageFiles[] =>
	trackedPaths === undefined
		? discoverFilesystemPackageFiles(repositoryRoot)
		: discoverTrackedPackageFiles(repositoryRoot, trackedPaths);

// Check whether Oxlint lists the rule in its nursery category.
const isNurseryRule = (rule: RegistryRule): boolean =>
	rule.category.toLowerCase() === 'nursery';

// Check rule coverage and settings against each package’s plugin ownership.
export const buildInventory = ({
	registry,
	repositoryRoot,
	trackedPaths,
	version,
}: InventoryOptions): InventoryReport => {
	const registryRuleKeys = new Set(
		registry.rules.map((rule) => `${rule.source}/${rule.name}`)
	);
	const registrySources = new Set(registry.rules.map((rule) => rule.source));
	const stableRules = registry.rules.filter((rule) => !isNurseryRule(rule));
	const packageInventories: PackageInventory[] = [];

	for (const {
		baseConfigPath,
		overrideConfigPaths,
		packageJsonPath,
		packagePath,
	} of discoverPackageFiles(repositoryRoot, trackedPaths)) {
		const baseConfig = readConfigSource(repositoryRoot, baseConfigPath);
		const packageName = readPackageName(packageJsonPath);
		const isStylistic = packageName === '@standard-config/oxlint-stylistic';
		const ownedPlugins = baseConfig.directPlugins;
		const ownedPluginSet = new Set(ownedPlugins);
		const ownedStableRules = stableRules.filter((rule) =>
			ownedPluginSet.has(rule.source)
		);
		const missingStableRules = ownedStableRules
			.map((rule) => `${rule.source}/${rule.name}`)
			.filter((rule) => !baseConfig.configuredRules.includes(rule))
			.toSorted();
		const missingBaseRulesForOverrides: RuleLocation[] = [];
		const unsupportedConfiguredRules: RuleLocation[] = [];
		const disabledBorrowedRules: RuleLocation[] = [];
		const undeclaredRulePlugins: RuleLocation[] = [];
		const unexpectedBorrowedRules: RuleLocation[] = [];
		const configs = [baseConfigPath, ...overrideConfigPaths];

		for (const configPath of configs) {
			const config =
				configPath === baseConfigPath
					? baseConfig
					: readConfigSource(repositoryRoot, configPath);

			const relativeConfigPath = getRepositoryRelativePath(
				repositoryRoot,
				configPath
			);
			const permitsReactTypeOverride =
				packageName === '@standard-config/oxlint-react' &&
				(configPath ===
					join(packagePath, 'src/config-jsx-files/index.ts') ||
					configPath ===
						join(packagePath, 'src/config-test-files/index.ts'));

			for (const rule of config.rules) {
				const source = getRuleSource(rule);

				if (!registryRuleKeys.has(rule)) {
					if (isCoreRuleSource(source, registrySources)) {
						unsupportedConfiguredRules.push({
							configPath: relativeConfigPath,
							rule,
						});
					}
					continue;
				}

				if (!ownedPluginSet.has(source)) {
					const allowed =
						isStylistic ||
						(permitsReactTypeOverride &&
							rule === 'typescript/no-restricted-types');

					if (!allowed) {
						unexpectedBorrowedRules.push({
							configPath: relativeConfigPath,
							rule,
						});
						continue;
					}

					if (!baseConfig.declaredPlugins.includes(source)) {
						undeclaredRulePlugins.push({
							configPath: relativeConfigPath,
							rule,
						});
					}

					if (isStylistic) {
						if (config.disabledRules.includes(rule)) {
							disabledBorrowedRules.push({
								configPath: relativeConfigPath,
								rule,
							});
						} else if (config.unresolvedSeverities.includes(rule)) {
							throw new Error(
								`Cannot determine the severity of borrowed rule \`${rule}\` in ${relativeConfigPath}.`
							);
						}
					}
				}

				if (
					configPath !== baseConfigPath &&
					ownedPluginSet.has(source) &&
					!baseConfig.configuredRules.includes(rule)
				) {
					missingBaseRulesForOverrides.push({
						configPath: relativeConfigPath,
						rule,
					});
				}
			}
		}

		const unrecognizedOwnedPlugins = ownedPlugins.filter(
			(plugin) => !registrySources.has(plugin)
		);

		packageInventories.push({
			configuredStableRuleCount:
				ownedStableRules.length - missingStableRules.length,
			disabledBorrowedRules,
			missingBaseRulesForOverrides,
			missingStableRules,
			ownedPlugins,
			packageName,
			packagePath: getRepositoryRelativePath(repositoryRoot, packagePath),
			stableRuleCount: ownedStableRules.length,
			undeclaredRulePlugins,
			unexpectedBorrowedRules,
			unrecognizedOwnedPlugins,
			unsupportedConfiguredRules,
		});
	}

	const nurseryRuleCount = registry.rules.filter(isNurseryRule).length;
	const hasErrors = packageInventories.some(
		(packageInventory) =>
			packageInventory.disabledBorrowedRules.length > 0 ||
			packageInventory.missingBaseRulesForOverrides.length > 0 ||
			packageInventory.missingStableRules.length > 0 ||
			packageInventory.undeclaredRulePlugins.length > 0 ||
			packageInventory.unexpectedBorrowedRules.length > 0 ||
			packageInventory.unrecognizedOwnedPlugins.length > 0 ||
			packageInventory.unsupportedConfiguredRules.length > 0
	);

	return {
		hasErrors,
		packages: packageInventories,
		registry: {
			nurseryRuleCount,
			stableRuleCount: registry.totalRuleCount - nurseryRuleCount,
			totalRuleCount: registry.totalRuleCount,
		},
		releaseUrl: getDefaultReleaseUrl(version),
		version,
	};
};

// Return the GitHub release page for the given Oxlint version.
export const getDefaultReleaseUrl = (version: string): string =>
	`https://github.com/oxc-project/oxc/releases/tag/oxlint_v${encodeURIComponent(version)}`;

// Fetch the release notes and their GitHub URL for the given Oxlint version.
export const fetchReleaseNotes = async (
	version: string,
	request: typeof fetch = fetch
): Promise<ReleaseNotes> => {
	const releaseApiUrl = `https://api.github.com/repos/oxc-project/oxc/releases/tags/oxlint_v${encodeURIComponent(version)}`;
	const response = await request(releaseApiUrl, {
		headers: {
			'Accept': 'application/vnd.github+json',
			'User-Agent': 'standard-config-oxlint-rule-inventory',
			'X-GitHub-Api-Version': '2022-11-28',
		},
		signal: AbortSignal.timeout(RELEASE_TIMEOUT_MS),
	});

	if (!response.ok) {
		const { headers, status, statusText } = response;

		if (
			(status === 403 || status === 429) &&
			headers.get('x-ratelimit-remaining') === '0'
		) {
			const message = `GitHub API rate limit exceeded (HTTP ${String(status)})`;
			const reset = headers.get('x-ratelimit-reset') ?? '';
			const resetAt = new Date(Number(reset) * 1000);

			if (/^\d+$/u.test(reset) && !Number.isNaN(resetAt.getTime())) {
				throw new Error(
					`${message}. The limit resets on ${resetAt.toUTCString()}`
				);
			}

			throw new Error(message);
		}

		const httpStatus = `${String(status)} ${statusText}`.trimEnd();

		throw new Error(`GitHub returned HTTP ${httpStatus}`);
	}

	const responseBody: unknown = await response.json();

	if (!isRecord(responseBody)) {
		throw new Error('Expected a JSON object from the GitHub API');
	}

	if (responseBody.body !== null && typeof responseBody.body !== 'string') {
		throw new Error('Expected the release `body` to be a string or `null`');
	}

	return {
		body: responseBody.body ?? '',
		url:
			typeof responseBody.html_url === 'string'
				? responseBody.html_url
				: getDefaultReleaseUrl(version),
	};
};

// Validate every argument so `--help` cannot hide an unknown flag.
const parseCliOptions = (arguments_: string[]): CliOptions => {
	const options: CliOptions = {
		help: false,
		json: false,
		releaseNotes: false,
		trackedOnly: false,
	};

	for (const argument of arguments_) {
		const option = OPTIONS.find((candidate) => candidate === argument);

		if (option === undefined) {
			throw new Error(`Unknown argument: ${argument}`);
		}

		switch (option) {
			case '--help':
				options.help = true;
				break;

			case '--json':
				options.json = true;
				break;

			case '--release-notes':
				options.releaseNotes = true;
				break;

			case '--tracked-only':
				options.trackedOnly = true;
				break;
		}
	}

	return options;
};

// List the findings under their label, or say that the check found no gaps.
const formatIssueList = (
	label: string,
	issues: string[],
	output: string[]
): void => {
	if (issues.length === 0) {
		output.push(`  ${label}: no gaps`);
		return;
	}

	output.push(`  ${label}:`);

	for (const issue of issues) {
		output.push(`    ${issue}`);
	}
};

// Format the registry totals and each package’s findings as a text report.
const formatInventory = (report: InventoryReport): string => {
	const output = [
		'Oxlint rule inventory',
		`Installed version: ${report.version}`,
		`Registry: ${String(report.registry.totalRuleCount)} total, ${String(report.registry.stableRuleCount)} stable, ${String(report.registry.nurseryRuleCount)} nursery excluded`,
		`Expected release URL: ${report.releaseUrl}`,
	];

	for (const packageInventory of report.packages) {
		output.push(
			'',
			`${packageInventory.packageName} (${packageInventory.packagePath})`,
			`  Owned core plugins: ${packageInventory.ownedPlugins.join(', ') || 'none'}`,
			`  Stable core rules: ${String(packageInventory.configuredStableRuleCount)}/${String(packageInventory.stableRuleCount)} configured`
		);
		formatIssueList(
			'Stable-rule inventory',
			packageInventory.missingStableRules,
			output
		);
		formatIssueList(
			'Base/override parity',
			packageInventory.missingBaseRulesForOverrides.map(
				(issue) => `${issue.rule} (${issue.configPath})`
			),
			output
		);
		formatIssueList(
			'Disabled borrowed rules',
			packageInventory.disabledBorrowedRules.map(
				(issue) => `${issue.rule} (${issue.configPath})`
			),
			output
		);
		formatIssueList(
			'Borrowed rules with undeclared plugins',
			packageInventory.undeclaredRulePlugins.map(
				(issue) => `${issue.rule} (${issue.configPath})`
			),
			output
		);
		formatIssueList(
			'Unexpected borrowed rules',
			packageInventory.unexpectedBorrowedRules.map(
				(issue) => `${issue.rule} (${issue.configPath})`
			),
			output
		);
		formatIssueList(
			'Non-canonical or unsupported core rules',
			packageInventory.unsupportedConfiguredRules.map(
				(issue) => `${issue.rule} (${issue.configPath})`
			),
			output
		);
		formatIssueList(
			'Unrecognized owned core plugins',
			packageInventory.unrecognizedOwnedPlugins,
			output
		);
	}

	return `${output.join('\n')}\n`;
};

// Load Oxlint’s registry and run the rule inventory.
const runInventory = (trackedOnly: boolean): InventoryReport => {
	const repositoryRoot = findRepositoryRoot(SCRIPT_DIRECTORY);
	const version = parseOxlintVersion(runOxlint(['--version']));
	const registry = resolveRuleRegistry();
	const trackedPaths = trackedOnly
		? resolveTrackedPaths(repositoryRoot)
		: undefined;

	return buildInventory({
		registry,
		repositoryRoot,
		...(trackedPaths === undefined ? {} : { trackedPaths }),
		version,
	});
};

// Print the inventory in the requested format and signal findings on exit.
const main = async (): Promise<void> => {
	const options = parseCliOptions(process.argv.slice(2));

	if (options.help) {
		process.stdout.write(
			[
				'Usage: NODE_USE_ENV_PROXY=1 node .agents/skills/inventory/scripts/inventory.ts [--help] [--json] [--release-notes] [--tracked-only]',
				'',
				'Audit Oxlint core rule coverage, base/override parity, and borrowed rule settings.',
				'',
				'  --help           Print plain-text help and exit after validating all arguments.',
				'  --json           Print machine-readable audit output.',
				'  --release-notes  Fetch release notes. Failures are non-fatal.',
				'  --tracked-only   Restrict package and override discovery to Git-tracked working tree files.',
				'',
				'Exit statuses:',
				'  0  No findings, or help was displayed.',
				'  1  The inventory reports findings.',
				'  2  Invalid arguments or a failed inventory, reported on standard error after `Rule inventory failed:`.',
				'',
			].join('\n')
		);
		return;
	}

	await loadTypeScript();

	const report = runInventory(options.trackedOnly);
	let releaseNotes: ReleaseNotes | undefined;
	let releaseNotesError: string | undefined;

	if (options.releaseNotes) {
		try {
			releaseNotes = await fetchReleaseNotes(report.version);
		} catch (error) {
			releaseNotesError =
				error instanceof Error ? error.message : String(error);
		}
	}

	if (options.json) {
		process.stdout.write(
			`${JSON.stringify(
				{
					report,
					releaseNotes,
					releaseNotesError,
				},
				undefined,
				2
			)}\n`
		);
	} else {
		process.stdout.write(formatInventory(report));

		if (releaseNotes) {
			process.stdout.write(
				`\nRelease notes\nURL: ${releaseNotes.url}\n\n${releaseNotes.body.trim()}\n`
			);
		} else if (releaseNotesError) {
			process.stderr.write(
				`\nFailed to fetch release notes:\n\n${releaseNotesError}\n\nThe report uses the installed Oxlint rule registry\n`
			);
		}
	}

	if (report.hasErrors) {
		process.exitCode = 1;
	}
};

if (import.meta.main) {
	try {
		await main();
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		process.stderr.write(`Rule inventory failed: ${message}\n`);
		process.exitCode = 2;
	}
}
