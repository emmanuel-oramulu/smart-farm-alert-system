import webpush from "web-push";

webpush.setVapidDetails(
	"mailto:oramuluemmanuel294@gmail.com",
	process.env.VAPID_PUBLIC_KEY!,
	process.env.VAPID_PRIVATE_KEY!,
);

export default webpush;