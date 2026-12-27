import HiringNotificationsPage from "../../components/HiringNotificationsPage";
import { AnnouncementCard } from "../../components/SuperAdminAITools";

export default function SuperAdminNotifications() {
  return <HiringNotificationsPage role="superadmin" extra={(reload) => <AnnouncementCard onSent={reload} />} />;
}
