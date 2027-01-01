<p align="center">
    <a href="https://github.com/standard-config/oxlint">
        <img
            src="https://github.com/standard-config/.github/blob/main/.github/assets/standard-config-oxlint@3x.png?raw=true"
            width="500"
            alt=""
        />
    </a>
</p>

<h1 align="center">@standard&#8209;config/oxlint&#8209;stylistic</h1>

<p align="center">Curated Oxlint config with sensible stylistic&nbsp;defaults.</p>

<p align="center">
    <a href="https://npmx.dev/package/@standard-config/oxlint-stylistic"
        ><img
            src="https://img.shields.io/npm/v/%40standard-config%2Foxlint-stylistic?style=flat-square"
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

Supplemental config for [**@standard-config/oxlint**](https://github.com/standard-config/oxlint), with rules from Oxlint’s built-in `jsdoc` plugin, [ESLint Stylistic](https://eslint.style), and [Perfectionist](https://perfectionist.dev).

## Install

```sh
npm install --save-dev @standard-config/oxlint-stylistic
```

```sh
pnpm add --save-dev @standard-config/oxlint-stylistic
```

## Usage

If you already [use the core config](https://github.com/standard-config/oxlint#usage), there’s no need to modify `oxlint.config.ts`. Installed supplemental config packages are detected and applied automatically.

```ts
import { defineConfig } from '@standard-config/oxlint';

// This automatically includes `@standard-config/oxlint-stylistic`.
export default defineConfig();
```

## Related

- [**@standard-config/prettier**](https://github.com/standard-config/prettier)
- [**@standard-config/tsconfig**](https://github.com/standard-config/tsconfig)

## License

MIT © [Dom Porada](https://dom.engineering)
