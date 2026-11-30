import React, { useEffect, useMemo, useState } from 'react';
import {
  Battery,
  CalendarClock,
  ClipboardCheck,
  Cpu,
  Disc,
  Droplet,
  Wrench,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { serviceTypesApi } from '../../api/autopulse';
import { ServiceType } from '../../types';
import { ServiceCard } from './ServiceCard';
import { useBookingNavigation } from './useBookingNavigation';

interface ServiceCatalogEntry {
  key: string;
  title: string;
  description: string;
  icon: LucideIcon;
  keywords: string[];
}

const SERVICE_CATALOG: ReadonlyArray<ServiceCatalogEntry> = [
  {
    key: 'inspection',
    title: 'General Vehicle Inspection',
    description:
      'A complete check of key vehicle systems to identify issues early and keep your car road-ready.',
    icon: ClipboardCheck,
    keywords: ['general inspection', 'vehicle inspection', 'comprehensive inspection'],
  },
  {
    key: 'maintenance',
    title: 'Preventive Maintenance',
    description:
      'Scheduled servicing that helps prevent costly repairs and extends the life of your vehicle.',
    icon: CalendarClock,
    keywords: ['maintenance', 'pms', 'periodic'],
  },
  {
    key: 'diagnostics',
    title: 'Engine Diagnostics',
    description:
      'Computer-aided diagnostics that pinpoint warning lights and performance problems accurately.',
    icon: Cpu,
    keywords: ['diagnostic', 'diagnosis'],
  },
  {
    key: 'brakes',
    title: 'Brake Inspection and Repair',
    description:
      'Thorough brake checks and repairs that keep your stopping power dependable.',
    icon: Disc,
    keywords: ['brake'],
  },
  {
    key: 'oil',
    title: 'Oil and Filter Change',
    description:
      'Fresh engine oil and filters to protect your engine and maintain smooth performance.',
    icon: Droplet,
    keywords: ['oil', 'filter'],
  },
  {
    key: 'battery',
    title: 'Battery Inspection and Replacement',
    description:
      'Battery testing and replacement so your vehicle starts reliably every time.',
    icon: Battery,
    keywords: ['battery'],
  },
];

export const ServicesSection: React.FC = () => {
  const { bookService, sessionLoading } = useBookingNavigation();
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);

  useEffect(() => {
    let active = true;

    serviceTypesApi
      .list({ includeInactive: false, limit: 100 })
      .then((response) => {
        if (active) {
          setServiceTypes(response.data.filter((service) => service.isActive));
        }
      })
      .catch(() => {
        if (active) {
          setServiceTypes([]);
        }
      })
      .finally(() => {
        if (active) {
          setCatalogLoaded(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const cards = useMemo(() => {
    const usedServiceIds = new Set<number>();

    const coreCards = SERVICE_CATALOG.map((entry) => {
      const match = serviceTypes.find(
        (service) =>
          !usedServiceIds.has(service.serviceTypeId) &&
          entry.keywords.some((keyword) =>
            service.serviceName.toLowerCase().includes(keyword),
          ),
      );

      if (match) {
        usedServiceIds.add(match.serviceTypeId);
      }

      return {
        key: entry.key,
        title: entry.title,
        description: entry.description,
        icon: entry.icon,
        workshopName: match?.serviceName,
        serviceTypeId: match?.serviceTypeId,
      };
    });

    const additionalCards = serviceTypes
      .filter((service) => !usedServiceIds.has(service.serviceTypeId))
      .map((service) => ({
        key: `workshop-${service.serviceTypeId}`,
        title: service.serviceName,
        description:
          service.description?.trim() ||
          'Active workshop service available for scheduling through AutoPulse.',
        icon: Wrench,
        workshopName: undefined as string | undefined,
        serviceTypeId: service.serviceTypeId,
      }));

    return [...coreCards, ...additionalCards];
  }, [serviceTypes]);

  return (
    <section
      id="services"
      className="landing-section landing-services"
      aria-labelledby="services-heading"
    >
      <div className="landing-services__inner">
        <header className="landing-services__header">
          <span className="landing-section__eyebrow">Our Services</span>
          <h2 id="services-heading">
            Everything your vehicle needs, in one place
          </h2>
          <p>
            Browse the services your workshop can manage through AutoPulse, then
            continue to the existing reservation page to schedule an appointment.
          </p>
          <p className="landing-services__status" role="status">
            {!catalogLoaded
              ? 'Loading workshop service catalog...'
              : serviceTypes.length === 0
                ? 'Showing general service information. Live workshop listings are currently unavailable.'
                : 'Bookable services are synced with the workshop service catalog.'}
          </p>
        </header>

        <div className="landing-services__grid">
          {cards.map((card) => (
            <ServiceCard
              key={card.key}
              title={card.title}
              description={card.description}
              icon={card.icon}
              workshopName={card.workshopName}
              sessionLoading={sessionLoading}
              onBook={() => bookService(card.serviceTypeId)}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
