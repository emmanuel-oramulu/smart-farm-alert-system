import cors from "cors";
import express from "express";
import helmet from "helmet";

import appRouter from "./route.js";


export const app=express();


app.use(helmet());

app.use(cors());

app.use(
	express.json({
		limit: "32kb",
		strict: true,
	}),
);

app.use("/api/v1",appRouter);