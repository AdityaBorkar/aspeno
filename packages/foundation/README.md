# @aspeno/foundation

Shared constants plus the Foundation domain module for the Aspen OS framework: polymorphic tenant reference data (contacts, addresses, integration connections, entities, payment methods, units of measure, labels, org branches, settings) and the `as const` enums every domain module shares.

## Overview

Every foundation entity is scoped to an owner via a `(entityType, entityId)` pair (`master_entity_type`: `organization` | `branch` | `connection` | `contact` | `entity` | `org_branch`).

`connection` is an **integration connection** to an external API/entity (not a business relationship). Credentials are stored in the platform `kvStore` (via `ctx.kvStore`) and referenced by `credentialRef`; workflows support endpoint `check` and credential `rotateCredential`. Business relationships are `contact` records with a `CONTACT_TYPE`.

**Package**: `@aspeno/foundation`
**Module name**: `"foundation"` (`p.foundation`)
**Tables**: 12 tenant tables (`master_` prefix + `org_branch`)
**Validation**: Zod for all input schemas

## Workflow groups

```ts
platform.foundation.addresses; // create, delete, get, list, update
platform.foundation.connections; // check, create, delete, get, list, rotateCredential, update
platform.foundation.contacts; // create, delete, get, list, remove, update
platform.foundation.entities; // create, delete, get, list, update
platform.foundation.labels; // apply, create, delete, get, list, listByLabel, remove, update
platform.foundation.orgBranches; // create, get, list, tree, update
platform.foundation.paymentMethods; // activate, create, deactivate, delete, get, list, setPrimary, update
platform.foundation.settings; // get, set
platform.foundation.unitsOfMeasure; // convert, create, delete, get, list, publish, retire, seed, setDefault, update, versions
```

All create/list operations take `entityType` + `entityId` for the polymorphic scope, except `contacts` where the scope is optional (omit both for global address-book entries). Every workflow declares its ACL via `.auth()` and announces mutations with `ctx.notify()`; reads are quiet.

## Quick Start

```ts
import { Foundation } from "@aspeno/foundation";
import { TenantPlatform } from "@aspeno/platform/server";

const foundation = Foundation.create(undefined);

const platform = TenantPlatform.create(config, [foundation]);

await platform.prepare();

// Org-scoped insurer contact
await platform.foundation.contacts.create({
	entityType: "organization",
	entityId: orgId,
	name: "ICICI Lombard",
	type: "insurer",
	email: "claims@icicilombard.com",
});

// Integration connection (credential stored in kvStore)
await platform.foundation.connections.create({
	entityType: "organization",
	entityId: orgId,
	name: "SeaweedFS Admin API",
	type: "api_key",
	baseUrl: "https://storage.example.com",
	credential: { apiKey: "..." },
});

await platform.foundation.connections.check({ id: connectionId });
await platform.foundation.connections.rotateCredential({
	id: connectionId,
	credential: { apiKey: "..." },
});
```

## Constants

Shared `as const` enums (branch types, contact types, UOM categories, channel types, note types, …) plus ISO 3166-1 country-code utilities — import from the package root:

```ts
import { ORG_BRANCH_TYPE, type OrgBranchType } from "@aspeno/foundation";
```

See the Fumadocs pages (`packages/foundation/docs/`) for the full reference.
