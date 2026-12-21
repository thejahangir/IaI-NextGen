import { useState } from 'react';
import { Link2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useList } from '../lib/jobs';
import { PanelError, PanelLoading } from './panelParts';
import { SearchableSelect } from './SearchableSelect';

interface ClientLogin {
  id: string;
  name: string;
  email: string;
  /** Empty when the login is not linked to a company. */
  companyId: string;
  /** What the client typed in their own profile. It is only a hint. */
  typedName: string;
}

async function fetchClientLogins(): Promise<ClientLogin[]> {
  const failed = new Error('The client logins could not be loaded. Check your connection and try again.');
  if (!supabase) throw failed;
  const [accounts, profiles] = await Promise.all([
    supabase.from('accounts').select('id, full_name, email').eq('role', 'Antern Client').order('full_name'),
    supabase.from('client_profiles').select('id, company_id, company_name'),
  ]);
  if (accounts.error || profiles.error) throw failed;
  const profileOf = new Map(profiles.data.map((p): [string, any] => [p.id, p]));
  const logins = accounts.data.map((a) => ({
    id: a.id,
    name: a.full_name,
    email: a.email,
    companyId: profileOf.get(a.id)?.company_id ?? '',
    typedName: profileOf.get(a.id)?.company_name ?? '',
  }));
  // Logins that still need a company come first.
  return logins.sort((a, b) => Number(Boolean(a.companyId)) - Number(Boolean(b.companyId)));
}

/** Connects client logins with their company. A client sees nothing until this is done. */
export default function ClientLogins({ companies }: { companies: { id: string; name: string }[] }) {
  const { items, loading, error, reload } = useList(fetchClientLogins);
  const waiting = items.filter((login) => !login.companyId).length;

  return (
    <section aria-labelledby="client-logins" className="bg-white p-6 rounded-3xl border border-border/50 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="client-logins" className="text-lg font-bold text-foreground flex items-center gap-2">
            <Link2 className="w-5 h-5 text-primary" aria-hidden="true" />
            Client logins
          </h3>
          <p className="text-sm text-muted-foreground mt-1">Choose the company of each client. They see the jobs and candidates of that company only.</p>
        </div>
        {waiting > 0 && (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold border bg-amber-50 text-amber-700 border-amber-200">
            {waiting} without a company
          </span>
        )}
      </div>
      <div className="mt-4">
        <PanelLoading show={loading && items.length === 0} text="Loading client logins..." />
        <PanelError error={error} onRetry={reload} />
        {!loading && !error && items.length === 0 && <p className="text-sm text-muted-foreground">No client has registered yet.</p>}
        <ul className="max-h-96 overflow-y-auto divide-y divide-border/50">
          {items.map((login) => (
            <ClientRow key={`${login.id}-${login.companyId}`} login={login} companies={companies} onSaved={reload} />
          ))}
        </ul>
      </div>
    </section>
  );
}

const NONE = 'none';

function ClientRow({ login, companies, onSaved }: { login: ClientLogin; companies: { id: string; name: string }[]; onSaved: () => void; key?: string }) {
  const [choice, setChoice] = useState(login.companyId);
  const [saving, setSaving] = useState(false);
  const companyId = choice === NONE ? '' : choice;
  const name = (id: string) => companies.find((c) => c.id === id)?.name ?? 'this company';

  const save = async () => {
    const question = companyId
      ? `${login.name} (${login.email}) will see all jobs, candidates and interviews of ${name(companyId)}. Continue?`
      : `${login.name} (${login.email}) will no longer see any data of ${name(login.companyId)}. Continue?`;
    if (!confirm(question)) return;
    setSaving(true);
    const { error } = await supabase.from('client_profiles').upsert({
      id: login.id,
      company_id: companyId || null,
      ...(companyId && { company_name: name(companyId) }),
    });
    setSaving(false);
    if (!error) onSaved();
  };

  return (
    <li className="flex flex-col md:flex-row md:items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-foreground break-words">{login.name}</p>
        <p className="text-xs text-muted-foreground break-all">{login.email}</p>
        {!login.companyId && login.typedName && <p className="text-xs text-muted-foreground">Says they work for {login.typedName}</p>}
      </div>
      <div className="flex items-center gap-2 pr-1">
        <SearchableSelect
          options={[...(login.companyId ? [{ value: NONE, label: 'No company' }] : []), ...companies.map((c) => ({ value: c.id, label: c.name }))]}
          value={choice}
          onChange={setChoice}
          placeholder="Choose a company"
          className="w-full md:w-64 h-[42px] rounded-xl"
        />
        <button
          type="button"
          onClick={save}
          disabled={saving || companyId === login.companyId}
          aria-label={`Save the company of ${login.name}`}
          className="min-h-9 py-1.5 px-4 text-sm shrink-0 rounded-xl bg-[#0085F7] hover:bg-[#0085F7]/90 text-white font-bold transition-colors disabled:bg-slate-100 disabled:text-slate-400"
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
    </li>
  );
}
