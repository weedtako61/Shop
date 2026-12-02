import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import PricePreview from './PricePreview';

describe('PricePreview', () => {
  it('shows the discount percentage supplied by the API', () => {
    render(<PricePreview price="750" oldPrice="1000" discountPercent={25} pricingIsSaved />);
    expect(screen.getByText('Скидка 25%')).toBeInTheDocument();
  });

  it('does not calculate a percentage before the server has saved the prices', () => {
    render(<PricePreview price="750" oldPrice="1000" discountPercent={null} pricingIsSaved={false} />);
    expect(screen.getByText('Размер скидки рассчитает сервер после сохранения.')).toBeInTheDocument();
    expect(screen.queryByText(/Скидка \d+%/)).not.toBeInTheDocument();
  });
});
