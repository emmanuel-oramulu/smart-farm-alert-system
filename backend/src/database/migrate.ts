import { readdir,readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import db from "../config/database.js";

const MIGRATIONS_DIR=fileURLToPath(
	new URL("../../migrations/",import.meta.url),
);

async function runMigrations(): Promise<void> {
	const files=(await readdir(MIGRATIONS_DIR))
		.filter((file) => /^\d+_[a-z0-9_-]+\.sql$/i.test(file))
		.sort();

	console.info(`Found ${files.length} migration file(s).`);

	await db.transaction(async (client) => {
		await client.query("SELECT pg_advisory_xact_lock($1, $2)",[74123,1]);

		console.info("Migration lock acquired.");

		await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        migration_name VARCHAR(255) NOT NULL UNIQUE,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

		for(const file of files) {
			const existing=await client.query(
				`SELECT 1 FROM schema_migrations
         WHERE migration_name = $1`,
				[file],
			);

			if(existing.rowCount&&existing.rowCount>0) {
				console.info(`Already applied: ${file}`);
				continue;
			}

			const sql=await readFile(`${MIGRATIONS_DIR}/${file}`,"utf8");

			console.info(`Applying migration: ${file}`);

			await client.query(sql);

			await client.query(
				`INSERT INTO schema_migrations (migration_name)
         VALUES ($1)`,
				[file],
			);

			console.info(`Successfully applied: ${file}`);
		}
	});

	console.info("Database migrations completed.");
}

try {
	await runMigrations();
} catch(error) {
	console.error("Migration failed:",error);
	process.exitCode=1;
} finally {
	await db.close();
}