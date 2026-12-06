// A searchable picker with a "None" option (FR-23), built on Radix Popover and cmdk.
import * as Popover from '@radix-ui/react-popover';
import { useQuery } from '@tanstack/react-query';
import { Command } from 'cmdk';
import { useEffect, useState } from 'react';
import type { FieldControlProps } from './Field';
import { Icon } from './Icon';

export type Option = { id: number; name: string; sub?: string | null };

type Props = FieldControlProps & {
  value: Option | null;
  onChange: (value: Option | null) => void;
  load: (q: string) => Promise<Option[]>;
  queryKey: unknown[];
  placeholder: string;
  searchLabel: string;
};

/** aria-required isn't allowed on a button, so the picker doesn't pass it on (axe aria-allowed-attr). */
function withoutAriaRequired(props: FieldControlProps) {
  const control = { ...props };
  delete control['aria-required'];
  return control;
}

export function RecordPicker({
  value,
  onChange,
  load,
  queryKey,
  placeholder,
  searchLabel,
  ...fieldProps
}: Props) {
  const control = withoutAriaRequired(fieldProps);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 150);
    return () => clearTimeout(t);
  }, [q]);
  const { data = [], isFetching } = useQuery({
    queryKey: [...queryKey, debounced],
    queryFn: () => load(debounced),
    enabled: open,
    placeholderData: (prev) => prev,
  });
  const choose = (option: Option | null) => {
    onChange(option);
    setOpen(false);
    setQ('');
  };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="input picker"
          aria-haspopup="listbox"
          aria-expanded={open}
          {...control}
        >
          {value ? <span>{value.name}</span> : <span className="placeholder">{placeholder}</span>}
          <Icon name="sortdown" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="picker-pop" align="start" sideOffset={4}>
          <Command shouldFilter={false} label={searchLabel}>
            <Command.Input
              value={q}
              onValueChange={setQ}
              placeholder="Type to search"
              aria-label={searchLabel}
            />
            <Command.List>
              <Command.Item value="__none" onSelect={() => choose(null)}>
                None
              </Command.Item>
              {data.map((o) => (
                <Command.Item key={o.id} value={String(o.id)} onSelect={() => choose(o)}>
                  <span>{o.name}</span>
                  {o.sub && <span className="sub">{o.sub}</span>}
                </Command.Item>
              ))}
              {!isFetching && data.length === 0 && debounced && (
                <div className="muted" style={{ padding: '.5rem' }}>
                  No matches.
                </div>
              )}
            </Command.List>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
