import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import KeyChipInput from './KeyChipInput';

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
});
