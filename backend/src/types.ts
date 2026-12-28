import type { Reading } from "./schema.js";
export type { PushSubscription } from "./schema.js";

export type { Reading };

export type Severity="critical"|"warning"|"ok";

export interface Alert extends Reading {
	message: string;
	severity: Severity;
	triggeredAt: string;
}
