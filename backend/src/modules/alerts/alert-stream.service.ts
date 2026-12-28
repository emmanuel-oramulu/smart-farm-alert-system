import type { Response } from "express";
import type { Alert } from "../../types.js";

class AlertStreamService {
	private clients=new Map<string,Set<Response>>();

	addClient(farmId: string,res: Response) {
		let responses=this.clients.get(farmId);

		if(!responses) {
			responses=new Set<Response>();
		}

		responses.add(res);
		this.clients.set(farmId,responses);
	}

	removeClient(farmId: string,res: Response) {
		const responses=this.clients.get(farmId);

		if(!responses) return;

		responses.delete(res);

		if(responses.size===0) this.clients.delete(farmId);
	}

	publish(farmId: string,alert: Alert) {
		const responses=this.clients.get(farmId);

		if(!responses) return;

		responses.forEach(res => {
			try {
				res.write(`data: ${JSON.stringify(alert)}\n\n`);
			} catch(error) {
				console.error("Unable to publish to",error);
				this.removeClient(farmId,res)
			}
		});
	}
}

export default new AlertStreamService();