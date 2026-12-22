# Project Documentation

See [`AGENTS.md`](../AGENTS.md) for project instructions and [supported scope](../AGENTS.md#supported-scope).

## Config Contract

### `defineConfig`

When core loads, it tries to resolve each supplemental package from its own installation. It skips packages it can’t resolve. If a package resolves but fails to import, the error propagates.

For example, suppose a pnpm workspace declares core at the root and React only in one workspace package. With default hoisting, `defineConfig` can apply React to every config that uses that core installation. With `hoist: false`, it can skip React for all of them, including the config in the package that declares React.

`defineConfig` starts with core’s default config and adds the default config of each supplemental package that resolved, in the order React then Stylistic. The caller’s configs follow in argument order. Later configs win.

Setting a top-level key to `undefined` removes it. Where Oxlint allows `null`, as in `{ jsPlugins: null }`, `defineConfig` keeps the key with that value.

Before merging top-level objects such as `rules`, `settings`, and `options`, `defineConfig` skips entries set to `undefined`. It preserves `undefined` in nested objects and arrays such as `overrides`.

Two objects at the same key merge one level deep, so a later rule setting or a plugin’s entry in `settings` replaces the whole earlier entry. Two arrays concatenate, keeping the last occurrence of each deeply equal value. The combined `plugins` array is sorted. In other cases the later value replaces the earlier one.

#### Top-Level Rules

`defineConfig` matches rule names exactly as the packages spell them (`plugin/rule`, including `eslint/`). Other spellings Oxlint accepts, such as bare names or the `@typescript-eslint/` alias for `typescript/`, take effect only at the top level.

The [Supplemental Configs](../README.md#supplemental-configs) table intentionally lists `react-you-might-not-need-an-effect` by its original name. The React config registers it as `react-effect` and uses that prefix in rule keys such as `react-effect/no-event-handler`.

For each matching name, the final setting in the caller’s merged `rules` determines what happens to package overrides.

| Caller’s Setting | Effect on Package Overrides |
| --- | --- |
| Absent after merging | Leaves the rule unchanged. |
| Disabled (`0`, `allow`, or `off`, alone or first in an array) | Removes the rule from every package override. |
| Enabled (any other defined setting) | Removes the rule where an override enables it and keeps it where an override disables it. |

An enabled top-level setting therefore applies to every file the package doesn’t exempt, even if the package normally enables the rule only for certain files. Supplying just a severity drops the package’s options for that rule.

For example, `{ rules: { 'eslint/no-debugger': undefined } }` leaves core’s `error` setting intact. If one config sets `vitest/no-focused-tests` to `off` and the next sets it to `undefined`, the rule stays `off` and `defineConfig` removes the test file warning. With `{ rules: undefined }` as the second config, `defineConfig` removes the entire top-level `rules` key and keeps the test file warning.

With `exactOptionalPropertyTypes`, TypeScript accepts `{ rules: undefined }`. Individual rules keep Oxlint’s types, so TypeScript rejects `{ rules: { 'vitest/no-focused-tests': undefined } }`. Omit that entry to keep the earlier setting.

The caller’s own `overrides` stay as written and take precedence over both the package overrides and the top-level settings. This also applies to [configs passed back to `defineConfig`](#override-precedence-in-composed-configs).

### File Classification

The [four glob sets](../packages/utilities/src/constants/index.ts) select overrides for config, JSX, test, and type definition files. A file gets each installed override whose globs it matches. Files that match none, such as `x.spec.ts` and `__tests__/x.ts`, get only the base rules.

For example, `x.test.ts` matches the test globs and `y.test-d.ts` matches both the test and type definition globs. `y.test-d.tsx` matches those two sets plus the JSX globs.

### Public Exports

The default and named exports of [core](../packages/oxlint/src/index.ts), [React](../packages/oxlint-react/src/index.ts), and [Stylistic](../packages/oxlint-stylistic/src/index.ts) are public. Each package exports its base config and file configs separately. Its default export combines them. Core also exports [`defineConfig`](#defineconfig), its alias `defineOxlintConfig`, and [`resolvePlugin`](#resolveplugin).

A file config contains only `rules`. It relies on the same package’s base or default config for plugin declarations. Callers can spread a file config into an `overrides` entry with their own `files` globs, as in [`oxlint.config.ts`](../oxlint.config.ts).

### `resolvePlugin`

`resolvePlugin(name, specifier)` returns a `jsPlugins` entry with the supplied name. It skips resolution for relative specifiers (`.`, `..`, or paths starting with `./` or `../`), leaving them unchanged for Oxlint to resolve from the config file.

For other specifiers, including absolute paths and `file:` URLs, the helper calls `import.meta.resolve`. Package specifiers resolve from the directory of the package that exports the helper. If the result is a `file:` URL that `fileURLToPath` can convert, the entry uses the absolute path without checking whether the file exists. If resolution or conversion fails, the entry keeps the original specifier for Oxlint to resolve.

### Rule Categories

Explicit rule settings, including `off`, take precedence over category settings even for `nursery` rules. Because of [**Rule coverage**](../AGENTS.md#rule-configuration), setting a stable category adds no rules from owned core plugins at the release’s Oxlint version.

Rules the configs leave undefined, including rules added in later Oxlint versions, follow the caller’s category settings or Oxlint’s defaults. By default, Oxlint enables `correctness` rules at `warn`.

The configs leave `nursery` rules undefined by default. When an unconfigured rule from an owned core plugin becomes stable, the [rule inventory](skills/inventory/references/oxlint-rule-inventory.md#interpret-findings) reports it as missing from the base config, prompting maintainers to evaluate it. Existing `nursery` settings are deliberate exceptions and need no repair.

## Accepted Limitations

- Caller settings must remain stable during a [`defineConfig`](#defineconfig) call. If a getter returns different values on successive reads, the top-level rules and package overrides can disagree.
- Core enables [type-aware linting](#type-aware-linting) even when no backend is installed, in which case Oxlint exits with an error.
- [Passing a package config, an earlier result, or a copy of either to `defineConfig`](#override-precedence-in-composed-configs) can remove rule entries from package overrides, change override order, preserve an override despite a later top-level setting, reset top-level settings, or restore a removed key.
- [Standalone supplemental configs](#standalone-supplemental-configs) can enable additional default warnings. When React can resolve core, its file overrides can replace the caller’s type restrictions.
- Stylistic’s test title check can mistake part of a package subpath for a second scoped package name. For example, it excludes both names in `@foo/bar/features:@baz/qux` from the 80-character limit.

## Architecture

### Core Package README

Only the [root README](../README.md) is edited directly. After formatting, the [pre-commit hook](../.hooks/pre-commit) overwrites [`packages/oxlint/README.md`](../packages/oxlint/README.md) with the staged root README and stages the copy.

### Core Unit Test Dependencies

Core declares `@standard-config/oxlint-react` and `@standard-config/oxlint-stylistic` as optional peers and intentionally leaves both out of `devDependencies`. Each supplemental package already declares core as an optional peer.

Core’s unit tests rely on the [workspace root](../package.json) to provide these two packages. Even the [`defineConfig` test](../packages/oxlint/src/define-config/index.test.ts) that mocks Stylistic by name uses the real `isResolvable` helper. Adding either package to core’s `devDependencies` wouldn’t remove that reliance because [the helper starts its search in utilities](#utilities-dependency-direction).

### Cross-Package Rule Ownership

Declaring a supplemental plugin makes individual rules available without transferring responsibility for its inventory. The rule inventory derives ownership from the [**Plugin declarations**](../AGENTS.md#rule-configuration) convention.

The [**React override**](../AGENTS.md#rule-configuration) depends on whether React can resolve `@standard-config/oxlint` from its own installation at import time. If it can’t, React neither adds the `typescript` plugin nor sets any `typescript/` rules.

If core resolves, `configReactBase` declares the `typescript` plugin. `configReactJSXFiles` sets `typescript/no-restricted-types` to core’s restrictions on `[]` and `object` while allowing `null`. `configReactTestFiles` turns the rule off. React’s default config applies the test file override after the JSX override, so the exemption covers all [test files](#file-classification), including those without JSX.

### Override Precedence in Composed Configs

`defineConfig` treats every argument as the caller’s config, regardless of its origin. The caller’s [top-level rule settings](#top-level-rules) determine which entries remain in package overrides. The caller’s overrides apply unchanged after the package overrides because even an exact copy can be a deliberate exception.

Passing a package config, an earlier result, or a copy of either can remove rule entries from any installed package’s file overrides, reset another package’s top-level settings, or change the order of overrides. The effects depend on which packages are installed and which overrides the input supplies.

For example, core’s default export and `configCoreBase` supply the same top-level settings. Only the default export includes core’s file overrides. Passing it to `defineConfig` preserves those overrides and moves them after any supplemental overrides.

- **Core alone.** Passing `configCoreBase` or a copy of it removes rules such as `vitest/consistent-test-it` and `vitest/expect-expect` from the test file override. It also removes `import/no-anonymous-default-export` from the config file override. Passing core’s default export produces the same config as `defineConfig()`.
- **With React.** Passing either config removes React’s JSX exception for `null` in `typescript/no-restricted-types`. The rule stays `off` in test files.
- **With Stylistic.** Passing either config resets rules such as `import/newline-after-import` and `unicorn/empty-brace-spaces` to `off`. It also removes Vitest rules, including `vitest/padding-around-test-blocks`, from Stylistic’s test file override.

An override from an earlier result can still take precedence over a later top-level setting. For example, passing the result of `defineConfig()` followed by a config that sets `vitest/no-focused-tests` to `error` or `off` leaves the test file warning in effect.

Passing the result of `defineConfig()` back on its own produces the same config. The same holds if the only customization was setting `vitest/no-focused-tests` to `off` or `error`. If the original call removed a top-level key with `undefined`, the result carries no record of that deletion. The package’s value for that key can return on the next call.

### Package Keywords

All three published packages intentionally include `xo` and `eslint-config-xo*` keywords to help XO users discover them on npm. These keywords don’t require a corresponding mention in the READMEs.

### Standalone Supplemental Configs

JavaScript and TypeScript configs can use either supplemental config on its own by re-exporting its default config or passing it to Oxlint’s `extends`. When callers assemble the [named exports](#public-exports) themselves, the limitations depend on which configs they include.

`@standard-config/oxlint-stylistic` enables `import`, `typescript`, `unicorn`, and `vitest` for selected rules. Without core’s explicit settings, Oxlint’s default `correctness` category enables additional rules at `warn`, including `vitest/no-disabled-tests`. Disabling the category would also suppress default warnings from other enabled plugins.

When `@standard-config/oxlint-react` can [resolve core](#cross-package-rule-ownership), its base config declares the `typescript` plugin even if the caller uses React alone. For a direct re-export, adding the plugin also enables its default `correctness` warnings. With `extends`, Oxlint already enables `typescript` when the main config omits `plugins`.

The base config alone leaves the caller’s top-level `typescript/no-restricted-types` setting intact. When core resolves, the JSX restriction and test exemption each replace that setting only for files matched by the corresponding override. React’s default config includes both overrides. Callers using the named exports choose which overrides to include.

### Utilities Dependency Direction

`@standard-config/utilities` is a private build dependency whose code is bundled into the config packages. Its `includesCoreConfig` helper probes for `@standard-config/oxlint` without requiring it. The positive unit test relies on the root’s core config installation. When a test executes the utility source, resolution starts from the helper’s location, so moving the test to another workspace package doesn’t remove that reliance. A reverse dependency from utilities to the core package is intentionally absent because it would create a workspace dependency cycle.

## Compatibility

### Config File Loading

Oxlint can reject a TypeScript config on a Node.js version that satisfies the package’s `engines.node` range. For example, in December 2026, Oxlint 1.97.0 on Node.js 22.17.1 loaded `oxlint.config.mjs` and rejected `oxlint.config.ts` even without these packages. The `.mjs` config is in [supported scope](../AGENTS.md#supported-scope). The `.ts` load error is outside it.

### Oxlint Version Support

The release’s Git tag is its version number without a `v` prefix. At that tag, `pnpm-lock.yaml` records the [guaranteed Oxlint version](../AGENTS.md#supported-scope) in the root project’s `devDependencies` entry for `oxlint`.

The [**Oxlint compatibility**](../AGENTS.md#rule-configuration) requirement accounts for enabled and disabled core rules because Oxlint must recognize every configured rule name. Its `^1.53.0` baseline for packages without core rules marks the release where `jsPlugins` support advanced from experimental to alpha.

### React Compiler Rule Coverage

In the Oxlint 1.79.0 evaluation, `react/preserve-manual-memoization` was upstream-recommended but produced no diagnostics on its documented incomplete `useMemo` dependency example, which `react/exhaustive-deps` covered. Its `off` setting reflects that result rather than disagreement with the rule’s intent.

### Type-Aware Linting

The core config intentionally sets `options.typeAware` to `true` regardless of whether a type-aware linting backend is installed. Oxlint requires a backend to run with this setting. The project accepts the [README installation instructions](../README.md#install) as sufficient guidance for meeting that prerequisite.

### TypeScript Compiler Options

The type-aware backend can reject a strict `tsconfig.json`. For example, in December 2026, Oxlint 1.97.0 with type-aware linting enabled reported `typescript(tsconfig-error)` for `baseUrl` even without these packages. That error falls outside [supported scope](../AGENTS.md#supported-scope).

When `strictNullChecks` is off, `typescript/no-unnecessary-boolean-literal-compare`, `typescript/no-useless-default-assignment`, and `typescript/prefer-nullish-coalescing` report the missing compiler option on each file they check. An explicit `strictNullChecks: false` has this effect even with `strict: true`. These diagnostics don’t occur with `strictNullChecks` enabled, an empty `tsconfig.json`, or no `tsconfig.json`.
