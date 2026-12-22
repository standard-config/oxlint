# Agent Instructions

| Source | Authority and Ownership |
| --- | --- |
| `AGENTS.md` | Defines project instructions, scope, and documentation authority. Applicable project instructions override global defaults. |
| Project-authored skill directories under [`.agents/skills/`](.agents/skills/) | Own delegated domain policy, workflows, validation, and reporting exceptions without contradicting applicable `AGENTS.md` instructions. |
| [`.agents/PROJECT.md`](.agents/PROJECT.md) | Consult the relevant sections for project constraints, durable facts, maintenance decisions, and rationale. This file doesn’t override agent instructions. |

## General

- **Disclosure:** The repository is public and open source.
- **Layout:** `packages/oxlint`, `packages/oxlint-react`, and `packages/oxlint-stylistic` publish the core, React, and stylistic Oxlint configs. `packages/utilities` contains the private `@standard-config/utilities` package, and `packages/tests` holds integration tests and fixtures.

## Defects

- **Contract:** Check the [config contract](.agents/PROJECT.md#config-contract) and [accepted limitations](.agents/PROJECT.md#accepted-limitations) first.
- **Defects:** Within the [supported scope](#supported-scope), treat behavior that contradicts a guarantee in the agent documentation or a statement in a README as a defect. Rule selection, severity, and options are matters of preference unless they contradict a documented policy.
- **Dependency workarounds:** Attribute a failure to a dependency only when the dependency alone reproduces it under the same settings. Do not work around upstream bugs locally. If a rule is disabled or its options change because Oxlint or a JS plugin misbehaves, document the case in `.agents/PROJECT.md` as in [React Compiler Rule Coverage](.agents/PROJECT.md#react-compiler-rule-coverage).

## Supported Scope

| Area | Support |
| --- | --- |
| Configs | Support [JavaScript and TypeScript Oxlint configs](.agents/PROJECT.md#config-file-loading) that load the packages with `import` or `import()`, and the `lint` option in Vite+. A JSON config can’t load these packages because its `extends` accepts only JSON files. |
| Environment | Each row assumes the environment meets the requirements of the tools in use (Oxlint, its type-aware backend, Vite+, Node.js, and the package manager). Outcomes [attributable to any of these tools alone](#defects) fall outside supported scope. |
| Installation | Support the default npm and pnpm layouts. `defineConfig` detects supplemental packages declared in the same `package.json` as core. [Detection across workspace packages](.agents/PROJECT.md#defineconfig) isn’t guaranteed. |
| **Node.js compatibility** | Keep the code each published package ships, including bundled code, compatible with its `engines.node` range. A supported Node.js version must also satisfy the ranges of the installed `oxlint` peer and the plugin dependencies of any supplemental configs in use. |
| Oxlint | Guarantee config behavior at the [Oxlint version the release was built against](.agents/PROJECT.md#oxlint-version-support). Elsewhere in the peer range, [**Oxlint compatibility**](#rule-configuration) guarantees only that Oxlint recognizes the configured rule names. |
| Platforms | CI runs on Linux. Manual checks cover macOS. Windows is supported but untested. |
| Rules | Statements about rule coverage and [categories](.agents/PROJECT.md#rule-categories) apply to stable rules. Oxlint’s `nursery` rules are experimental and outside these guarantees. |
| Type-aware linting | An [installed backend](.agents/PROJECT.md#type-aware-linting) is required. |
| TypeScript | In the [TypeScript FAQ](README.md#does-this-config-require-any-specific-typescript-configuration), “strict” means [`strictNullChecks` is on](.agents/PROJECT.md#typescript-compiler-options). |

## Audits

- **Dependency audits:** Exclude dependency installation directories and generated output from dependency audit findings by default.
- **Rule inventory:** By default, limit audits of `.agents/skills/inventory/scripts/` to checking whether the inventory behaves as documented in the agent instructions and skill references. Exclude its tests unless explicitly requested.

## Rule Configuration

- **Rule diagnostics:** Check a reported diagnostic in a minimal Oxlint config with the same rule, options, and relevant plugins.
- **Integration tests:** Run `pnpm build` before `pnpm test` because the integration tests import the built packages. Verify cross-package rule interactions and override precedence through Oxlint using representative files. Assert the relevant diagnostics and severities. When testing an exemption, include a case where the same rule reports a diagnostic.
- **Rule names:** Use the fully qualified `plugin/rule` name of each built-in rule from the installed Oxlint registry, with the plugin’s config spelling (for example, `eslint/no-shadow` and `jsx-a11y/alt-text`).
- **Config constants:** Keep named constants for globs and rule settings in `@standard-config/utilities/constants`. Keep constants used only by a helper in that helper’s module.
- **Rule coverage:** For the Oxlint version used to build the release, define every stable rule from each owned core plugin in the owning package’s base config, including disabled rules. Only `@standard-config/oxlint-stylistic` may select individual rules from another core plugin for its own ruleset. Configure each selected rule at warning or error severity.
- **React override:** `@standard-config/oxlint-react` may override core’s `typescript/no-restricted-types` in its JSX and test file configs only when it can resolve core. See the [cross-package ownership rationale](.agents/PROJECT.md#cross-package-rule-ownership).
- **Plugin declarations:** All core plugins in `@standard-config/oxlint-stylistic` are supplemental. In other packages, direct string entries in the base config’s `plugins` array declare owned core plugins and spreads declare supplemental plugins. See the [cross-package ownership rationale](.agents/PROJECT.md#cross-package-rule-ownership).
- **Oxlint compatibility:** Maintain each package’s `oxlint` peer dependency range at the earliest Oxlint version containing every core rule the package defines, including enabled and disabled rules. For a package that defines no core rules, maintain the compatibility baseline at `^1.53.0`. See the [version support rationale](.agents/PROJECT.md#oxlint-version-support).

## Release Notes

- **Severity:** Omit a rule’s severity unless the rule switches between `warn` and `error`.
- **Test files:** For a rule that also runs elsewhere, name the scope of any change in behavior confined to test files, as in “Disabled `<rule>` in test files.” This covers enabling the rule, disabling it, or changing its options, even alongside a general update. Omit overrides that preserve the previous behavior in tests by keeping the rule off or using looser options, even if the release adds those overrides. Leave the scope implicit for rules that run only in test files.
- **Rule behavior:** Describe what a rule does only for changes to an already enabled rule’s options, as in “Updated `<rule>` to `<new-behavior>`.”
