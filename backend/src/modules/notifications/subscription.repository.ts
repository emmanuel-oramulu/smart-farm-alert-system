import db from "../../config/database.js";
import type { PushSubscription as PushSubscriptionInput } from "../../types.js";

class SubscriptionRepository {
	async saveSubscription(input: PushSubscriptionInput) {
		await db.query(
			`
			INSERT INTO push_subscriptions (
				farm_id,
				device_id,
				subs
			) VALUES ($1, $2, $3)
			ON CONFLICT ON CONSTRAINT push_subscriptions_farm_device_unique
			DO UPDATE SET subs = EXCLUDED.subs`,
			[
				input.farmId,
				input.deviceId,
				input.subs,
			]
		);
	}

	async getSubscriptionsByFarmId(farmId: string) {
		const subscriptions=await db.query<{
			id: string,
			subs: PushSubscriptionInput["subs"]
		}>(
			`SELECT id, subs FROM push_subscriptions WHERE farm_id = $1`,
			[farmId]
		);

		return subscriptions;
	}

	async deleteSubscription(subscriptionId: string) {
		await db.query(
			`DELETE FROM push_subscriptions WHERE id = $1`,
			[subscriptionId]
		);
	}
}

export default new SubscriptionRepository();