# Project Documentation

See [`AGENTS.md`](../AGENTS.md) for project instructions.

## Accepted Limitations

- When a [composed config](#override-precedence-in-composed-configs) is passed back to `defineConfig`, an inner file override can keep a rule enabled after the outer config turns it off at the top level.
- [Standalone supplemental configs](#standalone-supplemental-configs) can enable additional default warnings. The React config also enforces core’s JSX type restrictions when it can resolve core locally.

## Architecture

### Cross-Package Rule Ownership

Declaring a supplemental plugin makes individual rules available without transferring responsibility for its inventory. The audit derives ownership from the [**Plugin declarations**](../AGENTS.md#rule-configuration) convention.

When used with core, the [**React override**](../AGENTS.md#rule-configuration) permits the `null` type in JSX files while retaining core’s other type restrictions. The later test-file override restores core’s `off` setting for JSX files that also match the test glob.

### Override Precedence in Composed Configs

When `defineConfig` receives the result of an earlier call, it treats the package overrides in that result as caller-supplied. If the earlier config sets `vitest/no-focused-tests` to `warn` for test files, a top-level `off` for that rule in the outer call leaves the warning in effect. A caller can write an override identical to a package override, so removing the rule from every matching override could erase a deliberate exception.

### Standalone Supplemental Configs

JavaScript and TypeScript configs can use either supplemental config on its own by re-exporting its default config or passing it to Oxlint’s `extends`. The following behaviors are accepted for standalone use.

`@standard-config/oxlint-stylistic` enables `import`, `unicorn`, and `vitest` for selected rules. Without core’s explicit settings, Oxlint’s default `correctness` category enables additional rules at `warn`, including `vitest/no-disabled-tests`. Disabling the category would also suppress default warnings from other enabled plugins.

`@standard-config/oxlint-react` checks at import time whether it can resolve `@standard-config/oxlint` from its installation. If core resolves, React adds the `typescript` plugin and enforces core’s restrictions on `[]` and `object` in non-test JSX files even when the consumer uses React alone. For a direct re-export, adding the plugin also enables its default `correctness` warnings. With `extends`, Oxlint already enables `typescript` when the main config omits `plugins`, but React still configures `typescript/no-restricted-types` for JSX only when core resolves.

### Utilities Dependency Direction

`@standard-config/utilities` is a private build dependency whose code is bundled into the config packages. Its `includesCoreConfig` helper probes for `@standard-config/oxlint` without requiring it. The positive unit test relies on the root’s core config installation. When a test executes the utility source, resolution starts from the helper’s location, so moving the test to another workspace package doesn’t remove that reliance. A reverse dependency from utilities to the core package is intentionally absent because it would create a workspace dependency cycle.

## Compatibility

### Node.js Engine Range

The root `engines.node` range intentionally declares the minimum supported Node.js major without mirroring narrower patch-level constraints from individual tools. pnpm and the invoked tools are expected to report when the installed Node.js release does not satisfy a tool’s more specific engine range.

The root `package.json` sets a newer Node.js minimum for development than the published configs set for consumers. The consumer minimum also applies to the [bundled utilities](#utilities-dependency-direction). The [**Node.js compatibility**](../AGENTS.md#compatibility) rule prevents the development runtime from becoming an accidental consumer requirement.

### Oxlint Version Support

The [**Oxlint compatibility**](../AGENTS.md#rule-configuration) requirement accounts for enabled and disabled core rules because Oxlint must recognize every configured rule name. Its `^1.53.0` baseline for packages without core rules marks the release where `jsPlugins` support advanced from experimental to alpha.

### React Compiler Rule Coverage

In the Oxlint 1.79.0 evaluation, `react/preserve-manual-memoization` was upstream-recommended but produced no diagnostics on its documented incomplete `useMemo` dependency example, which `react/exhaustive-deps` covered. Its `off` setting reflects that result rather than disagreement with the rule’s intent.

### Type-Aware Linting

The core config intentionally sets `options.typeAware` to `true` regardless of whether a type-aware linting backend is installed. Oxlint requires a backend to run with this setting. The project accepts the [README installation instructions](../README.md#install) as sufficient guidance for meeting that prerequisite.
