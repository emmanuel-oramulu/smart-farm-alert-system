import type { RequestHandler } from "express";
import type { z } from "zod";

type Source="body"|"query"|"params";

export const validate=
	(schema: z.ZodType,source: Source="body"): RequestHandler =>
		(req,res,next) => {
			const result=schema.safeParse(req[source]);

			if(!result.success) {
				res.status(400).json({
					success: false,
					message: "Invalid request",
					errors: result.error.issues.map((issue) => ({
						field: issue.path.join(".")||source,
						message: issue.message,
					})),
				});
				return;
			}

			res.locals[source]=result.data;
			next();
		};