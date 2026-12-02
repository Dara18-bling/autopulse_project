import React from 'react';
import { ArrowDown, ArrowRight, CalendarDays, MapPin, ShieldCheck } from 'lucide-react';
import { scrollToLandingSection } from './scroll';
import { LandingLogo } from './LandingLogo';
import { HeroArtwork } from './HeroArtwork';
import { useBookingNavigation } from './useBookingNavigation';

const HIGHLIGHTS = [
  { icon: CalendarDays, label: 'Booking that fits your day' },
  { icon: ShieldCheck, label: 'Care for every drive' },
  { icon: MapPin, label: 'Proudly serving Bacoor' },
] as const;

export const HomeSection: React.FC = () => {
  const { bookService, sessionLoading } = useBookingNavigation();

  return (
    <section
      id="home"
      className="landing-section landing-hero"
      aria-labelledby="home-heading"
    >
      <div className="landing-hero__inner">
        <div className="landing-hero__content">
          <LandingLogo onDark={false} />

          <div className="landing-hero__badge">
            <span className="landing-hero__badge-dot" aria-hidden="true" />
            Auto care in Bacoor City
          </div>

          <h1 id="home-heading" className="landing-hero__title">
            Reliable Care <span>For Every Drive.</span>
          </h1>

          <p className="landing-hero__subtitle">
            Keep your car ready for the road with convenient service in Molino IV,
            Bacoor. Choose the care your vehicle needs and book a time that works
            for you.
          </p>

          <div className="landing-hero__actions">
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
              className="landing-btn landing-btn--secondary"
              href="#services"
              onClick={(event) => {
                event.preventDefault();
                scrollToLandingSection('services');
              }}
            >
              Explore Services
              <ArrowDown size={18} aria-hidden="true" />
            </a>
          </div>

          <ul className="landing-hero__highlights" aria-label="Customer benefits">
            {HIGHLIGHTS.map(({ icon: Icon, label }) => (
              <li key={label}>
                <Icon size={16} strokeWidth={2} aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
        </div>

        <HeroArtwork />
      </div>
    </section>
  );
};
