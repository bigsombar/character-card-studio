import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import KeyChipInput from './KeyChipInput';

function ControlledKeys({ initial, ...props }) {
    const [value, setValue] = useState(initial);
    return <KeyChipInput {...props} onChange={setValue} value={value} />;
}

describe('KeyChipInput', () => {
    it('adds pasted comma-separated keys and removes duplicates', () => {
        const onChange = vi.fn();
        render(<KeyChipInput label="Primary keys" onChange={onChange} value={['court']} />);

        const input = screen.getByRole('textbox', { name: 'Primary keys' });
        fireEvent.change(input, { target: { value: 'law, Law, verdict' } });
        fireEvent.keyDown(input, { key: 'Enter' });

        expect(onChange).toHaveBeenCalledWith(['court', 'law', 'verdict']);
    });

    it('keeps commas inside regex patterns', () => {
        const onChange = vi.fn();
        render(<KeyChipInput label="Patterns" onChange={onChange} regex value={[]} />);

        const input = screen.getByRole('textbox', { name: 'Patterns' });
        fireEvent.change(input, { target: { value: '^a{1,3}$' } });
        fireEvent.keyDown(input, { key: 'Enter' });

        expect(onChange).toHaveBeenCalledWith(['^a{1,3}$']);
    });

    it('reports invalid regex patterns without blocking the field', () => {
        render(<KeyChipInput label="Patterns" onChange={() => {}} regex value={['^a$', '([']} />);

        expect(screen.getByText('1 key is not a valid regular expression.')).toBeInTheDocument();
        expect(screen.getByRole('textbox', { name: 'Patterns' })).toBeEnabled();
    });

    it('removes the last key with Backspace on an empty input', () => {
        const onChange = vi.fn();
        render(<KeyChipInput label="Primary keys" onChange={onChange} value={['one', 'two']} />);

        const input = screen.getByRole('textbox', { name: 'Primary keys' });
        fireEvent.keyDown(input, { key: 'Backspace' });

        expect(onChange).toHaveBeenCalledWith(['one']);
    });

    it('labels each remove control and keeps the chip itself out of the tab order', () => {
        const onChange = vi.fn();
        render(<KeyChipInput label="Primary keys" onChange={onChange} value={['fourth floor', 'office']} />);

        const remove = screen.getByRole('button', { name: 'Remove key fourth floor' });
        expect(remove).toHaveAttribute('type', 'button');
        expect(screen.getAllByRole('button')).toHaveLength(2);

        const chipRoot = remove.closest('.MuiChip-root');
        expect(chipRoot).toHaveAttribute('tabindex', '-1');
        expect(chipRoot).not.toHaveAttribute('role');

        fireEvent.click(remove);
        expect(onChange).toHaveBeenCalledWith(['office']);
    });

    it('names regex removal as a pattern', () => {
        render(<KeyChipInput label="Patterns" onChange={() => {}} regex value={['^a$']} />);

        expect(screen.getByRole('button', { name: 'Remove pattern ^a$' })).toBeInTheDocument();
    });

    it('moves keyboard focus after removal to the next chip and then the input', async () => {
        const user = userEvent.setup();
        render(<ControlledKeys initial={['one', 'two']} label="Primary keys" />);

        screen.getByRole('button', { name: 'Remove key one' }).focus();
        await user.keyboard('{Enter}');
        expect(screen.queryByRole('button', { name: 'Remove key one' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Remove key two' })).toHaveFocus();

        await user.keyboard(' ');
        expect(screen.getByRole('textbox', { name: 'Primary keys' })).toHaveFocus();
    });
});
