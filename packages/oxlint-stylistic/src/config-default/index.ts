import type { OxlintConfigDefaultEntry } from '@standard-config/utilities/types';
import {
	GLOB_SET_CONFIG_FILES,
	GLOB_SET_JSX_FILES,
	GLOB_SET_TEST_FILES,
} from '@standard-config/utilities/constants';
import configStylisticBase from '../config-base/index.ts';
import configStylisticConfigFiles from '../config-config-files/index.ts';
import configStylisticJSXFiles from '../config-jsx-files/index.ts';
import configStylisticTestFiles from '../config-test-files/index.ts';

/**
 * This config combines the base stylistic rules with file-specific overrides.
 */
const config: OxlintConfigDefaultEntry<typeof configStylisticBase> =
	structuredClone({
		...configStylisticBase,
		overrides: [
			{
				files: GLOB_SET_JSX_FILES,
				...configStylisticJSXFiles,
			},
			{
				files: GLOB_SET_TEST_FILES,
				...configStylisticTestFiles,
			},
			{
				files: GLOB_SET_CONFIG_FILES,
				...configStylisticConfigFiles,
			},
		],
	});

export default config;
