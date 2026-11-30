import React, { useEffect, useMemo, useState } from 'react';
import { Battery, Disc, Droplet, Filter, Sparkles, Wind, Wrench } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { inventoryApi } from '../../api/autopulse';
import { useAuth } from '../../context/AuthContext';
import { InventoryItem } from '../../types';
import { ProductCard } from './ProductCard';

interface ProductCatalogEntry {
  key: string;
  title: string;
  description: string;
  icon: LucideIcon;
  keywords: string[];
}

const PRODUCT_CATALOG: ReadonlyArray<ProductCatalogEntry> = [
  {
    key: 'engine-oil',
    title: 'Engine Oil',
    description:
      'Lubricants used during scheduled oil changes and routine engine servicing.',
    icon: Droplet,
    keywords: ['oil'],
  },
  {
    key: 'oil-filters',
    title: 'Oil Filters',
    description:
      'Replacement filters that keep contaminants out of the engine lubrication system.',
    icon: Filter,
    keywords: ['oil filter', 'filter'],
  },
  {
    key: 'air-filters',
    title: 'Air Filters',
    description:
      'Clean air filtration parts that support efficient engine performance.',
    icon: Wind,
    keywords: ['air filter'],
  },
  {
    key: 'brake-pads',
    title: 'Brake Pads',
    description:
      'Friction components tracked for brake inspections and replacement jobs.',
    icon: Disc,
    keywords: ['brake', 'pad'],
  },
  {
    key: 'batteries',
    title: 'Batteries',
    description:
      'Vehicle batteries monitored for testing, replacement, and warranty work.',
    icon: Battery,
    keywords: ['battery'],
  },
  {
    key: 'spark-plugs',
    title: 'Spark Plugs',
    description:
      'Ignition parts used in tune-ups and preventive maintenance appointments.',
    icon: Sparkles,
    keywords: ['spark plug', 'plug'],
  },
];

export const ProductsSection: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const canViewInventory =
    user?.role === 'TECHNICIAN' || user?.role === 'WORKSHOP_MANAGER';
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [inventoryLoaded, setInventoryLoaded] = useState(false);
  const [inventoryFailed, setInventoryFailed] = useState(false);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    if (!canViewInventory) {
      setItems([]);
      setInventoryFailed(false);
      setInventoryLoaded(true);
      return;
    }

    let active = true;
    setInventoryLoaded(false);
    setInventoryFailed(false);
    inventoryApi
      .list({ limit: 100 })
      .then((response) => {
        if (active) {
          setItems(response.data.filter((item) => item.isActive));
        }
      })
      .catch(() => {
        if (active) {
          setItems([]);
          setInventoryFailed(true);
        }
      })
      .finally(() => {
        if (active) {
          setInventoryLoaded(true);
        }
      });

    return () => {
      active = false;
    };
  }, [authLoading, canViewInventory]);

  const cards = useMemo(() => {
    const usedItemIds = new Set<number>();

    const coreCards = PRODUCT_CATALOG.map((entry) => {
      const match = items.find(
        (item) =>
          !usedItemIds.has(item.itemId) &&
          entry.keywords.some((keyword) =>
            item.itemName.toLowerCase().includes(keyword),
          ),
      );

      if (match) {
        usedItemIds.add(match.itemId);
      }

      return {
        key: entry.key,
        title: entry.title,
        description: entry.description,
        icon: entry.icon,
        catalogName: match?.itemName,
        unitCost: match?.unitCost,
        stock: match
          ? { quantity: match.quantityInStock, unit: match.unitOfMeasure }
          : undefined,
      };
    });

    const additionalCards = items
      .filter((item) => !usedItemIds.has(item.itemId))
      .slice(0, 6)
      .map((item) => ({
        key: `catalog-${item.itemId}`,
        title: item.itemName,
        description:
          item.description?.trim() ||
          `Active workshop inventory item in the ${item.category} category.`,
        icon: Wrench,
        catalogName: item.itemName,
        unitCost: item.unitCost,
        stock: { quantity: item.quantityInStock, unit: item.unitOfMeasure },
      }));

    return [...coreCards, ...additionalCards];
  }, [items]);

  const inventoryStatus = authLoading
    ? 'Checking your workshop access...'
    : !canViewInventory
      ? 'The cards below show representative parts categories. Live stock levels and workshop unit costs are available to technicians and workshop managers after sign-in.'
      : inventoryFailed
        ? 'Live inventory could not be loaded. Please try again later.'
        : !inventoryLoaded
          ? 'Loading live workshop inventory...'
          : items.length === 0
            ? 'No active inventory items were found in the catalog.'
            : 'Live inventory values shown for your staff role.';

  return (
    <section
      id="products"
      className="landing-section landing-products"
      aria-labelledby="products-heading"
    >
      <div className="landing-products__inner">
        <header className="landing-products__header">
          <span className="landing-section__eyebrow">Workshop Inventory</span>
          <h2 id="products-heading">Parts and supplies, neatly tracked</h2>
          <p>
            AutoPulse keeps the workshop&apos;s spare parts and consumables organized
            so servicing stays on schedule.
          </p>
          <div className="products-notice" role="note">
            <strong>Internal catalog, not a storefront.</strong>
            <span>
              These items are tracked for workshop use. AutoPulse does not provide a
              customer cart or checkout.
            </span>
          </div>
          <p className="landing-products__status" role="status">
            {inventoryStatus}
          </p>
        </header>

        <div className="landing-products__grid">
          {cards.map((card) => (
            <ProductCard
              key={card.key}
              title={card.title}
              description={card.description}
              icon={card.icon}
              catalogName={card.catalogName}
              unitCost={card.unitCost}
              stock={card.stock}
              accessRestricted={!canViewInventory && !authLoading}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
