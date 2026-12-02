import React, { useEffect, useState } from 'react';
import { serviceTypesApi } from '../../api/autopulse';
import { ServiceType } from '../../types';
import { resolveServiceImage, SERVICE_IMAGE_FALLBACK } from '../../utils/serviceImages';
import { ServiceCard } from './ServiceCard';
import { useBookingNavigation } from './useBookingNavigation';

export const ServicesSection: React.FC = () => {
  const { bookService, sessionLoading } = useBookingNavigation();
  const [services, setServices] = useState<ServiceType[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    serviceTypesApi.list({ limit: 100 })
      .then((response) => { if (active) setServices(response.data.filter((service) => service.isActive)); })
      .catch(() => { if (active) setServices([]); })
      .finally(() => { if (active) setCatalogLoaded(true); });
    return () => { active = false; };
  }, []);

  return <section id="services" className="landing-section landing-services" aria-labelledby="services-heading">
    <div className="landing-services__inner">
      <header className="landing-services__header">
        <span className="landing-section__eyebrow">Our Services</span>
        <h2 id="services-heading">Give your car the care it deserves</h2>
        <p>From routine upkeep to a closer look at a concern, choose the service your vehicle needs and book a convenient time.</p>
        <p className="landing-services__status" role="status">{!catalogLoaded ? 'Loading available services...' : services.length === 0 ? 'Our service list is temporarily unavailable. Please contact us for help.' : 'Choose a service to find an appointment that works for you.'}</p>
      </header>
      <div className="landing-services__grid">
        {services.map((service) => <ServiceCard
          key={service.serviceTypeId}
          title={service.serviceName}
          description={service.description?.trim() ?? ''}
          image={resolveServiceImage(service.imagePath, service.serviceName)}
          duration={service.estimatedDuration}
          price={Number(service.basePrice)}
          onImageError={(event) => { event.currentTarget.src = SERVICE_IMAGE_FALLBACK; }}
          sessionLoading={sessionLoading}
          onBook={() => bookService(service.serviceTypeId)}
        />)}
      </div>
    </div>
  </section>;
};
