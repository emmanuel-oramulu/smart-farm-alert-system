import alertStreamService from "../alerts/alert-stream.service.js";
import notificationService from "../notifications/notification.service.js";
import readingRepository from "./reading.repository.js";
import type { Reading,Severity } from "../../types.js";
import shouldNotify from "../notifications/should-notify.js";

class ReadingService {
	async processReading(reading: Reading) {
		const { alert,statusChanged,previousSeverity }=await readingRepository.saveReadingWithAlert(reading);

		const title="Smart Farm Alert";
		const body: string=alert.message;
		const url="/";

		if(shouldNotify(previousSeverity,alert.severity)) {
			notificationService
				.sendToFarm(reading.farmId,{ title,body,url })
				.catch((error) => console.error("Notification failed:",error));
		}

		if(statusChanged) alertStreamService.publish(reading.farmId,alert);

		return alert;
	}
}

export default new ReadingService();