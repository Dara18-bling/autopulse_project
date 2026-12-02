import React from 'react';
import { ArrowUpRight } from 'lucide-react';

interface ServiceCardProps {
  title: string;
  description: string;
  image: string;
  duration: number;
  price: number;
  onImageError: (event: React.SyntheticEvent<HTMLImageElement>) => void;
  onBook: () => void;
  sessionLoading: boolean;
}

export const ServiceCard: React.FC<ServiceCardProps> = ({
  title,
  description,
  image,
  duration,
  price,
  onImageError,
  onBook,
  sessionLoading,
}) => (
  <article className="service-card">
    <img className="service-card__image" src={image} alt={`${title} illustration`} loading="lazy" decoding="async" onError={onImageError} />
    <h3 className="service-card__title">{title}</h3>
    {description && <p className="service-card__description">{description}</p>}
    <div className="service-card__details"><span>{duration} min</span><strong>₱{price.toLocaleString()}</strong></div>
    <button
      type="button"
      className="service-card__cta"
      onClick={onBook}
      disabled={sessionLoading}
      aria-label={`Book ${title}`}
    >
      Book this service
      <ArrowUpRight size={16} aria-hidden="true" />
    </button>
  </article>
);
