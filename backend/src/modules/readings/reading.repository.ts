import db from "../../config/database.js";
import type { Reading,Severity } from "../../types.js";
import { evaluate } from "./evaluate.js";

interface AlertInput {
	readingId: string;
	farmId: string;
	message: string;
	severity: Severity;
}

class Repository {
	async saveReading(input: Reading) {
		const rows=await db.query<{ id: string }>(
			`INSERT INTO readings (
				farm_id, 
				soil, temp, 
				read_at
			) VALUES ($1, $2, $3, $4)
			RETURNING id`,
			[
				input.farmId,
				input.soil,
				input.temp,
				input.readAt
			]
		);

		const row=rows[0];

		if(!row) throw new Error("Failed to create readings record.");

		return row.id;
	}

	async saveAlert(input: AlertInput) {
		await db.query(
			`INSERT INTO alerts (
				reading_id,
				farm_id,
				message,
				severity
			) VALUES ($1, $2, $3, $4)`,
			[
				input.readingId,
				input.farmId,
				input.message,
				input.severity
			]
		)
	}

	async saveReadingWithAlert(input: Reading) {
		return await db.transaction(async (client) => {
			const readingResult=await client.query<{ id: string }>(
				`INSERT INTO readings (
				farm_id, 
				soil, temp, 
				read_at
			) VALUES ($1, $2, $3, $4)
			RETURNING id`,
				[
					input.farmId,
					input.soil,
					input.temp,
					input.readAt
				]
			);

			const readingRow=readingResult.rows[0];

			if(!readingRow) {
				throw new Error("Failed to create readings record.");
			}

			const alertResult=await client.query<{ severity: Severity }>(`SELECT severity FROM alerts WHERE farm_id = $1 ORDER BY triggered_at DESC LIMIT 1`,[input.farmId]);

			const alertRow=alertResult.rows[0];

			const previousSeverity=alertRow?.severity;

			const alert=evaluate(input);

			await client.query(
				`INSERT INTO alerts (
				reading_id,
				farm_id,
				message,
				severity
			) VALUES ($1, $2, $3, $4)`,
				[
					readingRow.id,
					alert.farmId,
					alert.message,
					alert.severity
				]
			);

			const statusChanged=previousSeverity!==alert.severity;

			return { alert,statusChanged,previousSeverity };
		});
	}
}


export default new Repository();