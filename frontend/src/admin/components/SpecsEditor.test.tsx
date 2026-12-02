import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import SpecsEditor from './SpecsEditor';

describe('SpecsEditor', () => {
  it('adds a row and disables add when the 30-row limit is reached', () => {
    const onChange = vi.fn();
    const { rerender } = render(<SpecsEditor value={[]} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /добавить характеристику/i }));
    expect(onChange).toHaveBeenCalledWith([{ key: '', value: '' }]);

    const rows = Array.from({ length: 30 }, (_, index) => ({
      key: `Ключ ${index}`,
      value: `Значение ${index}`,
    }));
    rerender(<SpecsEditor value={rows} onChange={onChange} />);
    expect(screen.getByRole('button', { name: /добавить характеристику/i })).toBeDisabled();
    expect(screen.getByText('30/30')).toBeInTheDocument();
  });

  it('shows validation feedback supplied by the product form', () => {
    render(<SpecsEditor value={[]} onChange={vi.fn()} error="Названия характеристик не должны повторяться." />);
    expect(screen.getByRole('alert')).toHaveTextContent('не должны повторяться');
  });
});
