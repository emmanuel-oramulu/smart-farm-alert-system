import { z } from "zod";

const MAX_CLOCK_SKEW_MS=5*60*1000;

export const readingsSchema=z.object({
	farmId: z.uuid({
		error: (issue) =>
			issue.input===undefined? "farmId is required":"farmId must be a valid UUID",
	}),

	readAt: z.iso.datetime().refine(
		(value) => Date.parse(value)-Date.now()<=MAX_CLOCK_SKEW_MS,
		"readAt cannot be in the future"
	),

	soil: z.number("Soil is required")
		.min(0,"Soil moisture cannot be negative")
		.max(100,"Soil moisture cannot exceed 100%"),

	temp: z.number("Temperature is required")
		.min(-50,"Temperature is too low")
		.max(100,"Temperature is too high"),
});

export type Reading=z.infer<typeof readingsSchema>;

export const streamQuerySchema=z.object({ farmId: z.uuid() });

export type StreamQuery=z.infer<typeof streamQuerySchema>;

export const subscriptionSchema=z.object({
	farmId: z.uuid({
		error: (issue) =>
			issue.input===undefined? "farmId is required":"farmId must be a valid UUID"
	}),

	deviceId: z.uuid({
		error: (issue) =>
			issue.input===undefined? "deviceId is required":"deviceId must be a valid UUID"
	}),

	subs: z.object({
		endpoint: z.url({ protocol: /^https$/,error: "A valid push endpoint is required" }),

		expirationTime: z.number().nullable().default(null),

		keys: z.object({
			p256dh: z.string().min(1,"p256dh is required"),
			auth: z.string().min(1,"auth is required"),
		}),
	}),
});

export type PushSubscription=z.infer<typeof subscriptionSchema>;