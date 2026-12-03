import type { Module, ModuleDefinition } from "@aspeno/platform/server";

import * as wf from "#/workflows";
import { defs } from "./definitions";

export type ConsoleConfig = undefined;

export class Console implements Module<"console"> {
	static create(config: ConsoleConfig): ModuleDefinition<"console"> {
		return {
			cleanup: () => {},
			initialize: () => new Console(config),
			prepare: () => defs,
		};
	}

	readonly $name = "console" as const;
	readonly $dependencies: readonly string[] = [];
	readonly $config: ConsoleConfig;

	constructor(config: ConsoleConfig) {
		this.$config = config;
	}

	readonly organizations = wf.organizations;

	readonly storage = wf.storage;

	readonly contractors = wf.contractors;

	readonly users = wf.users;
}
