import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface ServiceCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  workshopName?: string;
  onBook: () => void;
  sessionLoading: boolean;
}

export const ServiceCard: React.FC<ServiceCardProps> = ({
  title,
  description,
  icon: Icon,
  workshopName,
  onBook,
  sessionLoading,
}) => (
  <article className="service-card">
    <span className="service-card__icon" aria-hidden="true">
      <Icon size={26} strokeWidth={1.9} />
    </span>
    <h3 className="service-card__title">{title}</h3>
    <p className="service-card__description">{description}</p>
    {workshopName && (
      <p className="service-card__catalog">
        <span className="service-card__catalog-dot" aria-hidden="true" />
        In workshop catalog: {workshopName}
      </p>
    )}
    <button
      type="button"
      className="service-card__cta"
      onClick={onBook}
      disabled={sessionLoading}
      aria-label={`Book ${title}`}
    >
      {workshopName ? 'Book this service' : 'Book a Service'}
      <ArrowUpRight size={16} aria-hidden="true" />
    </button>
  </article>
);
