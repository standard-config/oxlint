import { defineConfig } from 'vite-plus';

export default defineConfig({
	pack: {
		deps: {
			alwaysBundle: [/^@standard-config\/utilities\//],
			neverBundle: true,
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
