import subscriptionRepository from "./subscription.repository.js";
import type { PushSubscription as PushSubscriptionInput } from "../../types.js";

class SubscriptionService {
	async subscribe(input: PushSubscriptionInput) {
		await subscriptionRepository.saveSubscription(input);
	}
}

export default new SubscriptionService();