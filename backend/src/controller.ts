import { RequestHandler } from "express";
import alertStreamService from "./modules/alerts/alert-stream.service.js";
import subscriptionService from "./modules/notifications/subscription.service.js";
import readingService from "./modules/readings/reading.service.js";
import type { StreamQuery } from "./schema.js";
import type { Reading,PushSubscription } from "./types.js";


export const readings: RequestHandler=async (_req,res) => {
	const reading=res.locals.body as Reading;

	const alert=await readingService.processReading(reading);

	res.status(201).json({
		success: true,
		message: "Sensor reading received",
	});
};

export const stream: RequestHandler=(req,res) => {
	const { farmId }=res.locals.query as StreamQuery;

	res.setHeader("Content-Type","text/event-stream");
	res.setHeader("Cache-Control","no-cache");
	res.setHeader("Connection","keep-alive");

	res.flushHeaders();

	res.write(`data: ${JSON.stringify({
		message: "success"
	})}\n\n`);

	alertStreamService.addClient(farmId,res);

	req.on("close",() => {
		alertStreamService.removeClient(farmId,res);
		res.end();
	});
};

export const subscribe: RequestHandler=async (_req,res) => {
	const subscription=res.locals.body as PushSubscription;

	await subscriptionService.subscribe(subscription);

	return res.status(201).json({ success: true });
}