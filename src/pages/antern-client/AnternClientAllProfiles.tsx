import AccountManagerProfilesWorkspace from "../../components/AccountManagerProfilesWorkspace";

export default function AnternClientAllProfiles() {
  return (
    <AccountManagerProfilesWorkspace
      mode="all"
      actorName="Antern Client"
      scopePrefix="antern_client"
    />
  );
}
