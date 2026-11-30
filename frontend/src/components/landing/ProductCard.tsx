import React from 'react';
import type { LucideIcon } from 'lucide-react';

const CURRENCY_FORMATTER = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
});

interface ProductCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  catalogName?: string;
  unitCost?: number;
  stock?: { quantity: number; unit: string };
  accessRestricted?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  title,
  description,
  icon: Icon,
  catalogName,
  unitCost,
  stock,
  accessRestricted,
}) => (
  <article className="product-card">
    <div className="product-card__visual" aria-hidden="true">
      <span className="product-card__visual-ring" />
      <Icon size={34} strokeWidth={1.7} />
    </div>
    <div className="product-card__body">
      <h3 className="product-card__title">{title}</h3>
      <p className="product-card__description">{description}</p>
      {catalogName && (
        <p className="product-card__catalog">Catalog item: {catalogName}</p>
      )}
      {accessRestricted && (
        <p className="product-card__restricted">
          Live stock and unit cost are visible to workshop staff after sign-in.
        </p>
      )}
      {(unitCost !== undefined || stock) && (
        <div className="product-card__meta">
          {unitCost !== undefined && (
            <span>
              Workshop unit cost
              <strong>{CURRENCY_FORMATTER.format(unitCost)}</strong>
            </span>
          )}
          {stock && (
            <span>
              In stock
              <strong>
                {stock.quantity} {stock.unit}
              </strong>
            </span>
          )}
        </div>
      )}
    </div>
  </article>
);
