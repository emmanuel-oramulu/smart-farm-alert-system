import { WebPushError } from "web-push";
import subscriptionRepository from "./subscription.repository.js";
import webpush from "../../config/web-push.js";

class NotificationService {
	async sendToFarm(
		farmId: string,
		alert: {
			title: string,
			body: string,
			url: string,
		}
	) {
		const subscriptions=await subscriptionRepository.getSubscriptionsByFarmId(farmId);

		const payload=JSON.stringify(alert);

		const results=await Promise.allSettled(
			subscriptions.map(
				async (subscription) => {
					try {
						await webpush.sendNotification(subscription.subs,payload);
					} catch(error) {
						if(
							error instanceof WebPushError&&
							(error.statusCode===404||error.statusCode===410)
						) {
							await subscriptionRepository.deleteSubscription(subscription.id);
							return;
						}

						console.error("Push notification failed:",{
							subscriptionId: subscription.id,
							farmId,
							statusCode: error instanceof WebPushError? error.statusCode:undefined,
							message: error instanceof Error? error.message:String(error),
						});
					}
				}
			)
		);
	}
}

export default new NotificationService();