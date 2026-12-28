import type { Severity } from "../../types.js";

export default function shouldNotify(previous: Severity|undefined,next: Severity): boolean {
	if((previous===undefined||previous==="ok")&&next!=="ok") return true;
	if(previous==="warning"&&(next==="critical"||next==="ok")) return true;
	if(previous==="critical"&&next==="ok") return true;

	return false;
}