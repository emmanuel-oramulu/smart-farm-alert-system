import { Pool } from "pg";
import type { PoolClient,QueryResultRow } from "pg";
import { env } from "./env.js";

const HEALTH_CHECK_TIMEOUT_MS=10_000;

class Database {
	private readonly pool: Pool;

	constructor() {
		this.pool=new Pool({
			connectionString: env.DATABASE_URL_UNPOOLED,

			connectionTimeoutMillis: HEALTH_CHECK_TIMEOUT_MS,

			max: 10,
			idleTimeoutMillis: 30_000,
		});

		this.pool.on("error",(error: Error) => {
			console.error("Unexpected PostgreSQL pool error:",error);
		});
	}

	async init(): Promise<void> {
		try {
			const { rows }=await this.pool.query<{
				current_time: string;
				database_version: string;
			}>(
				`SELECT
                NOW()::text AS current_time,
                version() AS database_version`
			);

			if(!rows[0]) {
				throw new Error("Database health check returned no results");
			}

			console.info("PostgreSQL connection initialized");

		} catch(error) {
			console.error("PostgreSQL initialization failed:",error);
			throw error;
		}
	}

	async query<T extends QueryResultRow=QueryResultRow>(
		text: string,
		params: unknown[]=[],
	): Promise<T[]> {
		const result=await this.pool.query<T>(text,params);
		return result.rows;
	}

	async transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
		const client=await this.pool.connect();
		let destroyClient=false;

		try {
			await client.query("BEGIN");

			const result=await fn(client);

			await client.query("COMMIT");

			return result;
		} catch(error) {
			try {
				await client.query("ROLLBACK");
			} catch(rollbackError) {
				destroyClient=true;

				console.error("PostgreSQL transaction rollback failed:",rollbackError);
			}

			throw error;
		} finally {
			client.release(destroyClient);
		}
	}

	async healthy(): Promise<boolean> {
		try {
			await this.pool.query("SELECT 1");
			return true;
		} catch {
			return false;
		}
	}

	async close(): Promise<void> {
		await this.pool.end();
	}
}

export default new Database();