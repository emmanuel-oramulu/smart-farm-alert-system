import "dotenv/config";
import { promisify } from "node:util";
import type { Express } from "express";
import { app } from "./app.js";
import db from "./config/database.js";

const PORT=Number(process.env.PORT)||2027;


async function boot(): Promise<void> {
	try {
		await db.init();
		const server=app.listen(PORT,"0.0.0.0",() => {
			console.log(`Smart Farm Alert running on port ${PORT}`);
		});

		const closeServer=promisify(server.close.bind(server));

		let shuttingDown=false;

		async function shutdown(signal: string): Promise<void> {
			if(shuttingDown) return;
			shuttingDown=true;

			console.info(`Received ${signal}; shutting down gracefully.`);

			const forceExit=setTimeout(() => {
				console.error("Graceful shutdown timed out.");
				process.exit(1);
			},10_000);

			try {
				await closeServer();

				console.info("HTTP server closed.");

				await db.close();

				console.info("PostgreSQL connection pool closed.");

				process.exitCode=0;
				process.exit(0);
			} catch(error) {
				console.error("Shutdown failed:",error);
				process.exitCode=1;
			} finally {
				clearTimeout(forceExit);
			}
		}

		process.on("SIGINT",() => void shutdown("SIGINT"));
		process.on("SIGTERM",() => void shutdown("SIGTERM"));
	} catch(error) {
		console.error("Failed to start server:",error);
		try {
			await db.close();
		} catch(closeError) {
			console.error("Database cleanup failed:",closeError);
		}

		process.exitCode=1;
	}
}

await boot();