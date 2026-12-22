import AccountManagerProfilesWorkspace from "../../components/AccountManagerProfilesWorkspace";
import { BestForClientCard } from "../../components/AccountManagerAITools";

export default function AccountManagerViewRating() {
  return <AccountManagerProfilesWorkspace mode="rating" extra={<BestForClientCard />} />;
}
