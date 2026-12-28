import type { Reading,Alert } from "../../types.js"
import { thresholds } from "./thresholds.js";

const {
	soilDry,
	soilVeryDry,
	tempHot
}=thresholds;


export function evaluate(reading: Reading): Alert {
	const triggeredAt=new Date().toISOString();

	if(reading.soil<soilVeryDry) {
		return {
			message: "Soil very dry. Water your farm now.",
			severity: "critical",
			triggeredAt,
			...reading,
		}
	} else if(reading.soil<soilDry&&reading.temp>=tempHot) {
		return {
			message: "Soil dry and hot. Water this evening.",
			severity: "warning",
			triggeredAt,
			...reading,
		}
	} else if(reading.soil<soilDry) {
		return {
			message: "Soil dry. Water your farm today.",
			severity: "warning",
			triggeredAt,
			...reading,
		}
	} else {
		return {
			message: "Your soil has enough water now. No need to water.",
			severity: "ok",
			triggeredAt,
			...reading
		}
	}
}