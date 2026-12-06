import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { renderWithApp } from '../test-utils';
import { RecordPicker, type Option } from './RecordPicker';

beforeAll(() => {
  // jsdom has neither; Radix Popover and cmdk call them.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView = () => {};
});

const ORGANIZATIONS: Option[] = [
  { id: 1, name: 'Acme', sub: 'acme.com' },
  { id: 2, name: 'Globex', sub: null },
];

function searchOrganizations(q: string) {
  return Promise.resolve(
    ORGANIZATIONS.filter((o) => o.name.toLowerCase().includes(q.toLowerCase())),
  );
}

function Harness({
  initial,
  onChange,
}: {
  initial: Option | null;
  onChange: (o: Option | null) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <RecordPicker
      id="organization"
      aria-required
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
      load={searchOrganizations}
      queryKey={['organization-options']}
      placeholder="Choose an organization"
      searchLabel="Search organizations"
    />
  );
}

function setup(initial: Option | null = null) {
  const onChange = vi.fn();
  const user = userEvent.setup();
  renderWithApp(<Harness initial={initial} onChange={onChange} />);
  return {
    user,
    onChange,
    trigger: screen.getByRole('button', { name: /Choose an organization|Acme/ }),
  };
}

describe('RecordPicker', () => {
  it('FR-23 shows the placeholder, then the options with their detail when opened', async () => {
    const { user, trigger } = setup();
    expect(trigger).toHaveTextContent('Choose an organization');
    expect(trigger).not.toHaveAttribute('aria-required');
    await user.click(trigger);
    expect(await screen.findByRole('option', { name: /Acme/ })).toHaveTextContent('acme.com');
    expect(screen.getByRole('option', { name: 'Globex' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'None' })).toBeInTheDocument();
  });

  it('FR-23 searching narrows the options and choosing one shows it', async () => {
    const { user, onChange, trigger } = setup();
    await user.click(trigger);
    await user.type(screen.getByRole('combobox', { name: 'Search organizations' }), 'glo');
    await screen.findByRole('option', { name: 'Globex' }).then(async () => {
      await vi.waitFor(() =>
        expect(screen.queryByRole('option', { name: /Acme/ })).not.toBeInTheDocument(),
      );
    });
    await user.click(screen.getByRole('option', { name: 'Globex' }));
    expect(onChange).toHaveBeenCalledWith(ORGANIZATIONS[1]);
    expect(screen.getByRole('button', { name: 'Globex' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('FR-23 says when nothing matches', async () => {
    const { user, trigger } = setup();
    await user.click(trigger);
    await user.type(screen.getByRole('combobox', { name: 'Search organizations' }), 'zebra');
    expect(await screen.findByText('No matches.')).toBeInTheDocument();
  });

  it('FR-23 "None" clears the choice', async () => {
    const { user, onChange, trigger } = setup(ORGANIZATIONS[0]);
    expect(trigger).toHaveTextContent('Acme');
    await user.click(trigger);
    await user.click(await screen.findByRole('option', { name: 'None' }));
    expect(onChange).toHaveBeenCalledWith(null);
    expect(screen.getByRole('button', { name: 'Choose an organization' })).toBeInTheDocument();
  });
});
