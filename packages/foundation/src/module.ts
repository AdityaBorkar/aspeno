import type { Module, ModuleDefinition } from "@aspeno/platform/server";

import * as wf from "#/workflows";
import { defs } from "./definitions";

export type FoundationConfig = undefined;

export class Foundation implements Module<"foundation"> {
	static create(config: FoundationConfig): ModuleDefinition<"foundation"> {
		return {
			cleanup: () => {},
			initialize: () => new Foundation(config),
			prepare: () => defs,
		};
	}

	readonly $name = "foundation" as const;
	readonly $dependencies: readonly string[] = [];
	readonly $config: FoundationConfig;

	constructor(config: FoundationConfig) {
		this.$config = config;
	}

	readonly audit = wf.audit;

	readonly addresses = wf.addresses;

	readonly connections = wf.connections;

	readonly contacts = wf.contacts;

	readonly entities = wf.entities;

	readonly labels = wf.labels;

	readonly orgBranches = wf.orgBranches;

	readonly paymentMethods = wf.paymentMethods;

	readonly settings = wf.settings;

	readonly unitsOfMeasure = wf.unitsOfMeasure;
}
