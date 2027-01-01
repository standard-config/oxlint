<p align="center">
    <a href="https://github.com/standard-config/oxlint">
        <img
            src="https://github.com/standard-config/.github/blob/main/.github/assets/standard-config-oxlint@3x.png?raw=true"
            width="500"
            alt=""
        />
    </a>
</p>

<h1 align="center">@standard&#8209;config/oxlint</h1>

<p align="center">Curated Oxlint config with sensible&nbsp;defaults.</p>

<p align="center">
    <a href="https://npmx.dev/package/@standard-config/oxlint"
        ><img
            src="https://img.shields.io/npm/v/%40standard-config%2Foxlint?style=flat-square"
            alt=""
    /></a>
    <a href="https://github.com/standard-config/oxlint/actions/workflows/test.yaml"
        ><img
            src="https://img.shields.io/github/actions/workflow/status/standard-config/oxlint/test.yaml?style=flat-square"
            alt=""
    /></a>
    <a href="https://codecov.io/github/standard-config/oxlint"
        ><img
            src="https://img.shields.io/codecov/c/github/standard-config/oxlint?style=flat-square"
            alt=""
    /></a>
</p>

<div>&nbsp;</div>

## Overview

Curated Oxlint config with sensible defaults. Designed as a careful, environment-agnostic baseline for writing better TypeScript. Comes with [supplemental configs](#supplemental-configs) that extend the core ruleset.

## Install

```sh
npm install --save-dev @standard-config/oxlint
```

```sh
pnpm add --save-dev @standard-config/oxlint
```

For [type-aware linting](https://oxc.rs/docs/guide/usage/linter/type-aware.html), make sure either `tsrs` or `oxlint-tsgolint` is installed alongside `oxlint`.

## Usage

Create your `oxlint.config.ts`:

```ts
import { defineConfig } from '@standard-config/oxlint';

export default defineConfig();
```

### Overrides

You can override the defaults by passing your own [config options](https://oxc.rs/docs/guide/usage/linter/config-file-reference.html).

```ts
import { defineConfig } from '@standard-config/oxlint';

export default defineConfig({
    rules: {
        'typescript/consistent-type-definitions': ['error', 'interface'],
    },
});
```

### Supplemental Configs

While **@standard-config/oxlint** relies only on Oxlint’s core rules, the supplemental config packages extend the baseline rule coverage with additional plugins, including [JS plugins](https://oxc.rs/docs/guide/usage/linter/js-plugins.html).

<table>
    <thead>
        <tr>
            <th
                align="left"
                width="500"
            >
                Package
            </th>
            <th
                align="left"
                width="200"
            >
                Core Plugins
            </th>
            <th
                align="left"
                width="300"
            >
                JS Plugins
            </th>
        </tr>
    </thead>
    <tbody>
        <tr>
            <th align="left">🟦 <a href="https://github.com/standard-config/oxlint/tree/main/packages/oxlint-react">@standard&#8209;config/oxlint&#8209;react</a></th>
            <td>
                <code>react</code>
                <br />
                <code>react&#8209;perf</code>
                <br />
                <code>jsx&#8209;a11y</code>
            </td>
            <td>
                <a href="https://eslint-react.xyz"><code>react&#8209;x</code></a>
                <br />
                <a href="https://github.com/nickjvandyke/eslint-plugin-react-you-might-not-need-an-effect"><code>react&#8209;you&#8209;might&#8209;not&#8209;need&#8209;an&#8209;effect</code></a>
            </td>
        </tr>
        <tr>
            <th align="left">🟦 <a href="https://github.com/standard-config/oxlint/tree/main/packages/oxlint-stylistic">@standard&#8209;config/oxlint&#8209;stylistic</a></th>
            <td><code>jsdoc</code></td>
            <td>
                <a href="https://eslint.style"><code>stylistic</code></a>
                <br />
                <a href="https://perfectionist.dev"><code>perfectionist</code></a>
            </td>
        </tr>
    </tbody>
</table>

<div>&nbsp;</div>

## FAQ

### How responsive is this config to new Oxlint releases?

The config follows Oxlint releases closely, evaluating new rules as they become available (or when they graduate from `nursery`). Most config updates have landed within a few hours of a new Oxlint release.

### Does this config require any specific TypeScript configuration?

No, it works with any strict `tsconfig.json`. For matching compiler defaults, pair it with [**@standard-config/tsconfig**](https://github.com/standard-config/tsconfig), though it is not required.

### Does this config enable any rule categories?

No. The config explicitly defines every stable rule for each core plugin it covers. Any [`categories`](https://oxc.rs/docs/guide/usage/linter/config-file-reference.html#categories) you set apply only to rules the config leaves undefined.

```ts
import { defineConfig } from '@standard-config/oxlint';

export default defineConfig({
    plugins: ['nextjs'],
    categories: {
        // This setting applies only to `nextjs/*` rules.
        correctness: 'error',
    },
});
```

### How do I enable a supplemental config package?

If you already [use the core config](#usage), there’s no need to modify `oxlint.config.ts`. Installed supplemental config packages are detected and applied automatically.

```ts
import { defineConfig } from '@standard-config/oxlint';

// This automatically includes any installed supplemental configs.
export default defineConfig();
```

### Can I use this config with Vite+?

Absolutely. In your `vite.config.ts`:

```ts
import { defineOxlintConfig } from '@standard-config/oxlint';
import { defineConfig } from 'vite-plus';

export default defineConfig({
    lint: defineOxlintConfig({
        rules: {
            // Override individual rules here.
        },
    }),
});
```

## Related

- [**@standard-config/prettier**](https://github.com/standard-config/prettier)
- [**@standard-config/tsconfig**](https://github.com/standard-config/tsconfig)

## License

MIT © [Dom Porada](https://dom.engineering)
