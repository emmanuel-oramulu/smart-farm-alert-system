import { Router } from "express";
import { readingsSchema,streamQuerySchema,subscriptionSchema } from "./schema.js";
import { readings,stream,subscribe } from "./controller.js";
import { validate } from "./middleware/validate.js";

const router=Router();

router.get("/alerts/stream",validate(streamQuerySchema,"query"),stream);

router.post("/readings",validate(readingsSchema),readings);

router.post("/push-subscriptions",validate(subscriptionSchema),subscribe);

export default router;