# Oxlint Rule Inventory

Use the bundled read-only [`scripts/inventory.ts`](../scripts/inventory.ts) to check Oxlint core rule coverage, base/override parity, and borrowed rule settings. Interpret verified findings under repository policy and follow the repair workflow when explicitly authorized.

## Prepare Checkout

At the start of each audit or repair, refresh the checkout and install its dependencies before selecting the inventory workflow.

1. Inspect the current branch, its configured upstream, and local changes. From the repository root, run `git pull --ff-only --no-autostash` against that upstream, preserving local work.
2. Reload applicable instructions and skill files changed by the pull. Run `pnpm install --frozen-lockfile` with the repository’s prescribed pnpm version and normal lifecycle scripts, even when dependencies are already installed. This synchronizes dependencies with the pulled lockfile without selecting dependency upgrades.

When the user explicitly asks to keep the current checkout at its existing revision or prohibits pulling, skip only the pull and still run the frozen install. Skip installation only when the user explicitly prohibits installation or all preparation. Report any resulting freshness limitation.

If a required pull has no configured upstream or either required command cannot complete, report the preparation problem and stop before running the detector. Don’t switch branches, stash local work, or rewrite history to make preparation succeed.

Complete preparation once per invocation. Detector reruns during repair and validation use the prepared checkout.

## Select Inventory Workflow

- For an audit or inspection without an explicit change request, [choose inventory inputs](#choose-inventory-inputs), run the read-only detector, inspect the evidence, interpret findings, and report them. After preparation, keep the audit read-only. Don’t enter repair or update snapshots. Stop after reporting findings.
- An explicit request to repair, fix, update, or otherwise modify the inventory uses the [repair workflow](repair-workflow.md), even when described as an audit, review, or inspection. Treat auditing in a mixed audit-and-repair request as the discovery phase of that workflow.

Detector findings alone never grant permission to enter repair.

## Choose Inventory Inputs

For standalone audits and inspections, exclude ignored and untracked paths by default. Apply narrower user exclusions throughout. Access controls, credential protection, higher-priority read restrictions, and required approvals always apply. Selecting a path never authorizes changes.

Classify a path as **tracked** if Git tracks it or it’s a directory containing tracked files. Otherwise, classify it as **ignored** if Git ignores it, or **untracked** if it doesn’t.

- **Named paths:** Select each named path. For a directory, also select descendants with the same classification.
- **Path categories:** Select tracked and untracked paths in an expressly requested group within the requested scope. Ignored matches require an expressly requested category of ignored paths, such as dependency installation directories or generated output. Choosing an inventory check doesn’t select a path category.

Explicit selection overrides the corresponding Git status defaults. Retain every other non-secret default exclusion unless the user names the excluded path itself or expressly selects its path category. Naming an ancestor directory alone doesn’t lift an exclusion on a descendant.

Selecting a symbolic link doesn’t select its target. Dereference it only when the request or applicable policy requires the target.

## Run Inventory Checks

The detector checks each direct subdirectory of `packages/` that contains both `package.json` and `src/config-base/index.ts`. It reads other `src/config-*/index.ts` files as overrides, except for `src/config-default/index.ts`. With `--tracked-only`, only Git-tracked paths qualify. The detector reads their working tree contents.

1. From the repository root, run the canonical detector in the selected mode.
    - For a standalone audit or inspection with default scope, run `NODE_USE_ENV_PROXY=1 node .agents/skills/inventory/scripts/inventory.ts --tracked-only --release-notes`.
    - For explicitly scoped audits, use a detector mode only when its complete input set is authorized. The detector has no path selector. Omitting `--tracked-only` includes matching ignored and untracked files under `packages`. If neither mode fits the authorized scope and security exclusions, report the limitation and stop rather than widening the audit or entering repair.
    - For repairs, use the [repair inventory invocation](repair-workflow.md#run-repair-inventory).
    - Add `--json` for machine-readable output on stdout. The JSON object contains `report` and, when release notes are requested, either `releaseNotes` or `releaseNotesError`. Exit codes are unchanged.
    - With `--help`, the detector validates all arguments, prints plain-text help to stdout even with `--json`, and exits with code `0` without running the inventory or fetching release notes. Unknown arguments still produce exit code `2`.
2. Classify the result according to the selected workflow.
    - Exit code `0` with a complete report means the inventory is clean.
    - Exit code `1` with a complete report means the inventory completed with findings. Report them in an audit, or continue into repair in the explicit repair workflow.
    - Exit code `2`, with a `Rule inventory failed:` diagnostic on standard error, means the invocation failed, the Oxlint output format was incompatible, or parsing failed. In an audit, inspect and report the failure without modifying repository files. An explicitly authorized repair follows [Repair Verified Findings](repair-workflow.md#repair-verified-findings) before changing configs.

The inventory matches configured built-in rule names exactly against the installed Oxlint registry, using hyphens for underscores in the registry’s plugin column. The detector reads the registry using a [bundled empty config](../scripts/inventory.oxlintrc.json), without loading project configs or requiring package build outputs.

The raw registry’s `Enabled?` column reflects the bundled empty config, not package policy. The detector ignores that column and reads configured rules directly from package source files.

Each config must have one `export default` expression that resolves to a local object literal. The detector reads object and tuple literals, local constant initializers, spreads, and conditional expressions without executing the config. For an unresolved condition in a spread or setting, it considers both branches. Diagnostics name the affected file when the detector cannot resolve the default export or read a property or `plugins` array. They also name the file when the severity of a borrowed Stylistic rule is unclear. Values assembled through mutation or other executable logic require separate inspection.

Release notes provide context only. Request them only on the initial run through `--release-notes`, which makes the detector query the unauthenticated GitHub API at `api.github.com`. A release fetch warning doesn’t invalidate an otherwise complete offline audit.

## Interpret Findings

For stable-rule coverage and base/override parity, a base rule counts only when the detector can identify an explicit severity on every possible branch. The detector evaluates unresolved conditions independently, so it can report a gap when two separate spreads cover complementary cases. An explicit `off` counts. A missing setting or a value of `undefined` leaves the rule to Oxlint’s defaults or category settings.

- `Stable-rule inventory` reports supported non-`nursery` rules absent from an owning package’s base config.
- `Base/override parity` reports owned core rules used by an override but absent from that package’s base config.
- `Borrowed rules with undeclared plugins` reports permitted rules whose plugin is absent from the package’s base config. The detector counts plugins from either branch of a conditional spread. Check that the plugin and its rules apply under the same conditions.
- `Disabled borrowed rules` reports explicit disabled severities (`off`, `allow`, or `0`, including the first element in a rule options array) on individual built-in rules selected by `@standard-config/oxlint-stylistic`. See [**Rule coverage**](../../../../AGENTS.md#rule-configuration).
- `Unexpected borrowed rules` reports built-in rules configured by a package that does not own their plugin, except where [**Rule coverage** or **React override**](../../../../AGENTS.md#rule-configuration) permits their use.
- `Non-canonical or unsupported core rules` reports bare names, built-in aliases, and rules absent from their specified built-in plugin. Each finding preserves the name from the config. See [**Rule names**](../../../../AGENTS.md#rule-configuration).
- `Unrecognized owned core plugins` can indicate an Oxlint source rename, a missing identifier normalization, or a removed plugin.
- Owned core plugin inference follows [cross-package rule ownership](../../../../.agents/PROJECT.md#cross-package-rule-ownership).
- JavaScript plugin rules are excluded from stable completeness and core parity.

## Validate and Report

For an audit, report only findings after inspecting and interpreting the available evidence. If there are no findings, state that the inventory is clean. Don’t list checks without findings, add a separate audit details section, or run repair validation.

For a repair, group remaining findings or completed repairs by package and check. Summarize release note context separately, and state the installed Oxlint version, excluded `nursery` count, edited files, and commands actually validated.
