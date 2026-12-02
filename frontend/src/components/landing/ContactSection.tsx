import React from 'react';
import { ArrowRight, Clock3, Mail, MapPin, Phone, Store } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useBookingNavigation } from './useBookingNavigation';

const configuredValue = (value: string | undefined): string =>
  (value ?? '').trim();

const CONTACT_DETAILS: ReadonlyArray<{
  key: string;
  label: string;
  icon: LucideIcon;
  value: string;
}> = [
  {
    key: 'name',
    label: 'Workshop name',
    icon: Store,
    value: configuredValue(import.meta.env.VITE_WORKSHOP_NAME) || 'AutoPulse',
  },
  {
    key: 'address',
    label: 'Address',
    icon: MapPin,
    value: configuredValue(import.meta.env.VITE_WORKSHOP_ADDRESS) || 'Molino IV, Bacoor City, Cavite',
  },
  {
    key: 'phone',
    label: 'Contact number',
    icon: Phone,
    value: configuredValue(import.meta.env.VITE_WORKSHOP_PHONE) || '09957632394',
  },
  {
    key: 'email',
    label: 'Email address',
    icon: Mail,
    value: configuredValue(import.meta.env.VITE_WORKSHOP_EMAIL) || 'autopulse_18@gmail.com',
  },
  {
    key: 'hours',
    label: 'Business hours',
    icon: Clock3,
    value: configuredValue(import.meta.env.VITE_WORKSHOP_HOURS) || 'Monday – Saturday, 8:00 AM – 5:00 PM',
  },
];

export const ContactSection: React.FC = () => {
  const { bookService, sessionLoading } = useBookingNavigation();

  return (
    <section
      id="contact"
      className="landing-section landing-contact"
      aria-labelledby="contact-heading"
    >
      <div className="landing-contact__inner">
        <header className="landing-contact__header">
          <span className="landing-section__eyebrow">Contact Us</span>
          <h2 id="contact-heading">Your next drive starts here</h2>
          <p>
            Visit AutoPulse in Bacoor or get in touch. We&apos;re ready to help you
            choose the right care for your vehicle.
          </p>
        </header>

        <div className="landing-contact__grid">
          <div className="contact-details">
            <h3>Workshop details</h3>
            <dl className="contact-details__list">
              {CONTACT_DETAILS.map(({ key, label, icon: Icon, value }) => (
                <div key={key} className="contact-details__item">
                  <dt>
                    <Icon size={18} strokeWidth={2} aria-hidden="true" />
                    {label}
                  </dt>
                  <dd>
                    {key === 'email' ? (
                      <a
                        href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(value)}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {value}
                      </a>
                    ) : key === 'phone' ? (
                      <a href={`tel:${value.replace(/[^\d+]/g, '')}`}>{value}</a>
                    ) : (
                      value
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="contact-invitation">
            <span className="contact-invitation__icon" aria-hidden="true">
              <Mail size={25} />
            </span>
            <h3>Ready to care for your car?</h3>
            <p>
              Book your visit in just a few steps, or send us a message and we&apos;ll
              be happy to help.
            </p>
            <button
              type="button"
              className="landing-btn landing-btn--primary"
              onClick={() => bookService()}
              disabled={sessionLoading}
            >
              {sessionLoading ? 'Getting things ready...' : 'Book a Service'}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
            <a
              className="contact-invitation__email"
              href="https://mail.google.com/mail/?view=cm&fs=1&to=autopulse_18%40gmail.com"
              target="_blank"
              rel="noreferrer"
            >
              Email AutoPulse
              <ArrowRight size={16} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
