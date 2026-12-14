import type {
	AllowWarnDeny,
	DummyRuleMap,
	ExternalPluginEntry,
	OxlintConfig,
	OxlintOverride,
} from 'oxlint';

type BaseConfig = Omit<
	OxlintConfig,
	'categories' | 'files' | 'ignorePatterns' | 'jsPlugins' | 'overrides'
> &
	Required<Pick<OxlintConfig, 'plugins' | 'rules'>>;

export type OxlintConfigBaseEntry = BaseConfig & {
	jsPlugins: ExternalPluginEntry[];
};

export type OxlintConfigCoreBaseEntry = BaseConfig &
	Required<Pick<OxlintConfig, 'env' | 'options' | 'settings'>>;

export type OxlintConfigDefaultEntry<Base extends OxlintConfig> = Base &
	OxlintConfig & {
		overrides: OxlintOverride[];
	};

export type OxlintConfigOverrideEntry = Omit<
	OxlintOverride,
	'categories' | 'files' | 'jsPlugins' | 'plugins'
> &
	Required<Pick<OxlintOverride, 'rules'>>;

export type OxlintConfigGlobSet = OxlintOverride['files'];

export type OxlintConfigPluginEntry = Exclude<ExternalPluginEntry, string>;

export type OxlintRuleSettings<T extends keyof DummyRuleMap> = Extract<
	DummyRuleMap[T],
	readonly [AllowWarnDeny, unknown, ...unknown[]]
>[1];

export type StandardConfig = {
	[Key in keyof OxlintConfig]?: OxlintConfig[Key] | undefined;
};
