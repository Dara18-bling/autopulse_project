import React from 'react';
import { ArrowDown, ArrowRight, Boxes, CalendarDays, Wrench } from 'lucide-react';
import { scrollToLandingSection } from './scroll';
import { LandingLogo } from './LandingLogo';
import { HeroArtwork } from './HeroArtwork';
import { useBookingNavigation } from './useBookingNavigation';

const HIGHLIGHTS = [
  { icon: CalendarDays, label: 'Schedule appointments' },
  { icon: Boxes, label: 'Monitor spare parts' },
  { icon: Wrench, label: 'Track maintenance' },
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
            Smart Scheduling + Inventory Monitoring
          </div>

          <h1 id="home-heading" className="landing-hero__title">
            Your Vehicle Care, <span>Smarter and Simpler.</span>
          </h1>

          <p className="landing-hero__subtitle">
            Manage vehicle servicing, schedule appointments, monitor spare parts
            inventory, and keep track of maintenance with one integrated workshop
            management system.
          </p>

          <p className="landing-hero__intro">
            AutoPulse connects every step of your workshop workflow—from the first
            appointment to the final inspection—so each job stays on schedule and
            every part stays accounted for.
          </p>

          <div className="landing-hero__actions">
            <button
              type="button"
              className="landing-btn landing-btn--primary"
              onClick={() => bookService()}
              disabled={sessionLoading}
            >
              {sessionLoading ? 'Checking session...' : 'Book a Service'}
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

          <ul className="landing-hero__highlights" aria-label="AutoPulse capabilities">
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
