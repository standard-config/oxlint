# Agent Instructions

| Source | Authority and Ownership |
| --- | --- |
| `AGENTS.md` | Defines project instructions, scope, and documentation authority. Applicable project instructions override global defaults. |
| Project-authored skill directories under [`.agents/skills/`](.agents/skills/) | Own delegated domain policy, workflows, validation, and reporting exceptions without contradicting applicable `AGENTS.md` instructions. |
| [`.agents/PROJECT.md`](.agents/PROJECT.md) | Consult the relevant sections for project constraints, durable facts, maintenance decisions, and rationale. This file doesn’t override agent instructions. |

## General

- **Disclosure:** The repository is public and open source.
- **Layout:** `packages/oxlint`, `packages/oxlint-react`, and `packages/oxlint-stylistic` publish the core, React, and stylistic Oxlint configs. `packages/utilities` contains the private `@standard-config/utilities` package, and `packages/tests` holds integration tests and fixtures.
- **Accepted limitations:** When the project chooses to leave a known shortfall in observable behavior, record it as an [accepted limitation](.agents/PROJECT.md#accepted-limitations). Name the affected inputs or conditions and link to any details documented elsewhere.

## Compatibility

- **Node.js compatibility:** Keep the code each published package ships, including bundled code, compatible with the Node.js range in that package’s `package.json`. See the [engine range rationale](.agents/PROJECT.md#nodejs-engine-range).

## Rule Configuration

- **Rule diagnostics:** Check a reported diagnostic in a minimal Oxlint config with the same rule, options, and relevant plugins.
- **Rule names:** Use the fully qualified `plugin/rule` name of each built-in rule from the installed Oxlint registry, with the plugin’s config spelling (for example, `eslint/no-shadow` and `jsx-a11y/alt-text`).
- **Rule coverage:** Define every stable rule from each owned core plugin in the owning package’s base config, including disabled rules. Only `@standard-config/oxlint-stylistic` may select individual rules from another core plugin for its own ruleset. Configure each selected rule at warning or error severity.
- **React override:** `@standard-config/oxlint-react` may override core’s `typescript/no-restricted-types` in its JSX and test-file configs. See the [cross-package ownership rationale](.agents/PROJECT.md#cross-package-rule-ownership).
- **Plugin declarations:** All core plugins in `@standard-config/oxlint-stylistic` are supplemental. In other packages, direct string entries in the base config’s `plugins` array declare owned core plugins and spreads declare supplemental plugins. See the [cross-package ownership rationale](.agents/PROJECT.md#cross-package-rule-ownership).
- **Oxlint compatibility:** Maintain each package’s `oxlint` peer dependency range at the earliest Oxlint version containing every core rule the package defines, including enabled and disabled rules. For a package that defines no core rules, maintain the compatibility baseline at `^1.53.0`. See the [version support rationale](.agents/PROJECT.md#oxlint-version-support).
