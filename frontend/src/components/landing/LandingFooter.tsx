import React from 'react';
import { ArrowUp } from 'lucide-react';
import { LandingLogo } from './LandingLogo';
import { scrollToLandingSection } from './scroll';

export const LandingFooter: React.FC = () => (
  <footer className="landing-footer">
    <div className="landing-footer__inner">
      <a
        className="landing-footer__brand"
        href="#home"
        aria-label="AutoPulse home"
        onClick={(event) => {
          event.preventDefault();
          scrollToLandingSection('home');
        }}
      >
        <LandingLogo />
      </a>
      <p className="landing-footer__description">
        Smart Scheduling and Inventory Monitoring System
      </p>
      <a
        className="landing-footer__top-link"
        href="#home"
        onClick={(event) => {
          event.preventDefault();
          scrollToLandingSection('home');
        }}
      >
        Back to top
        <ArrowUp size={16} aria-hidden="true" />
      </a>
      <small className="landing-footer__copyright">
        © {new Date().getFullYear()} AutoPulse
      </small>
    </div>
  </footer>
);
