// "Find a deal, contact or company", focused with `/` (FR-5).
import { useQuery } from '@tanstack/react-query';
import { Command } from 'cmdk';
import { forwardRef, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  api,
  type ContactPage,
  type DealPage,
  type OrganizationRow,
  type Page,
} from '../../lib/api';
import { Icon } from '../../ui/Icon';

export const GlobalSearch = forwardRef<HTMLInputElement>(function GlobalSearch(_props, ref) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 200);
    return () => clearTimeout(t);
  }, [q]);
  const { data } = useQuery({
    queryKey: ['global-search', debounced],
    enabled: debounced.length > 0,
    queryFn: async () => {
      const query = { q: debounced, page_size: 5 };
      const [deals, contacts, orgs] = await Promise.all([
        api<DealPage>('/deals', { query }),
        api<ContactPage>('/contacts', { query }),
        api<Page<OrganizationRow>>('/organizations', { query }),
      ]);
      return { deals: deals.items, contacts: contacts.items, orgs: orgs.items };
    },
  });
  const go = (to: string) => {
    setQ('');
    navigate(to);
  };
  const empty = data && !data.deals.length && !data.contacts.length && !data.orgs.length;
  return (
    <Command
      className="global-search"
      shouldFilter={false}
      label="Search deals, contacts and organizations"
    >
      <Icon name="search" />
      <Command.Input
        ref={ref}
        className="input"
        value={q}
        onValueChange={setQ}
        placeholder="Find a deal, contact or company"
        aria-label="Find a deal, contact or company"
        onKeyDown={(e) => {
          if (e.key === 'Escape') setQ('');
        }}
      />
      <kbd aria-hidden="true">/</kbd>
      {/* The list is always in the page, so the input's aria-controls points at something; it's hidden when empty. */}
      <Command.List hidden={!(q.trim() && data)}>
        {q.trim() && data && (
          <>
            {empty && (
              <div className="muted" style={{ padding: '.5rem' }}>
                No results found.
              </div>
            )}
            {data.deals.length > 0 && (
              <Command.Group heading="Deals">
                {data.deals.map((d) => (
                  <Command.Item
                    key={`d${d.id}`}
                    value={`d${d.id}`}
                    onSelect={() => go(`/deals/${d.id}`)}
                  >
                    <span>{d.name}</span>
                    <span className="muted">{d.organization_name}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}
            {data.contacts.length > 0 && (
              <Command.Group heading="Contacts">
                {data.contacts.map((c) => (
                  <Command.Item
                    key={`c${c.id}`}
                    value={`c${c.id}`}
                    onSelect={() => go(`/contacts/${c.id}`)}
                  >
                    <span>{c.name}</span>
                    <span className="muted">{c.organization_name}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}
            {data.orgs.length > 0 && (
              <Command.Group heading="Organizations">
                {data.orgs.map((o) => (
                  <Command.Item
                    key={`o${o.id}`}
                    value={`o${o.id}`}
                    onSelect={() => go(`/organizations/${o.id}`)}
                  >
                    <span>{o.name}</span>
                    <span className="muted">{o.industry}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}
          </>
        )}
      </Command.List>
    </Command>
  );
});
