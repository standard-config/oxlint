import { defineConfig, parseSync } from 'vite-plus';

const COVERAGE_DIRECTIVE =
	/^v8\s+ignore\s+(?:else|file|if|next(?:\s+\d+)?|start|stop)(?:\s*--\s*@preserve)?$/u;

export default defineConfig({
	test: {
		typecheck: {
			enabled: true,
		},
	},
	pack: {
		// Without this step, the bundler would keep coverage directives as
		// annotations or legal comments.
		plugins: [
			{
				name: 'omit-coverage-directives',
				transform: {
					filter: { code: /v8\s+ignore/ },
					handler(code, id, { magicString }) {
						const { comments } = parseSync(id, code);

						for (const { end, start, type, value } of comments) {
							const text =
								type === 'Block'
									? value.replaceAll(/^\*|\*$/gu, '')
									: value;

							if (!COVERAGE_DIRECTIVE.test(text.trim())) {
								continue;
							}

							// Preserve token boundaries and line breaks.
							const space = code
								.slice(start, end)
								.replaceAll(/\S/gu, ' ');
							magicString!.overwrite(start, end, space);
						}

						return { code: magicString };
					},
				},
			},
		],
		deps: {
			alwaysBundle: [/^@standard-config\/utilities\//],
			neverBundle: true,
		},
		dts: {
			tsc: {
				eager: true,
			},
		},
		entry: 'src/index.ts',
		failOnWarn: true,
		outputOptions: {
			comments: {
				annotation: true,
				jsdoc: false,
				legal: true,
			},
		},
		publint: true,
	},
});
