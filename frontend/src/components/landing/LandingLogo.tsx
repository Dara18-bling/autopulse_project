import React from 'react';
import { CarFront } from 'lucide-react';

export const LandingLogo: React.FC<{ onDark?: boolean }> = ({
  onDark = true,
}) => (
  <span
    className={`landing-logo${onDark ? ' landing-logo--on-dark' : ' landing-logo--on-light'}`}
  >
    <span className="landing-logo__mark" aria-hidden="true">
      <CarFront size={24} strokeWidth={2.2} />
    </span>
    <span className="landing-logo__text">
      <strong>AutoPulse</strong>
      <small>Smart Workshop Systems</small>
    </span>
  </span>
);
