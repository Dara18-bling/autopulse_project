import React from 'react';
import { Link } from 'react-router-dom';
import { LandingLogo } from '../landing/LandingLogo';
import { HeroArtwork } from '../landing/HeroArtwork';
import '../landing/landing.css';
import './auth.css';

interface AuthLayoutProps {
  variant?: 'default' | 'login';
  eyebrow: string;
  title: string;
  description: string;
  footer: React.ReactNode;
  children: React.ReactNode;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  variant = 'default',
  eyebrow,
  title,
  description,
  footer,
  children,
}) => (
  <main className={`auth-layout auth-layout--${variant}`}>
    <section className="auth-story" aria-labelledby="auth-story-heading">
      <Link className="auth-story__brand" to="/" aria-label="AutoPulse home">
        <LandingLogo />
      </Link>
      <div className="auth-story__copy">
        <span className="auth-story__eyebrow">Smart workshop management</span>
        <h1 id="auth-story-heading">
          Your Vehicle Care,
          <span>Smarter and Simpler.</span>
        </h1>
        <p>
          Manage servicing, appointments, maintenance, and workshop inventory in
          one connected AutoPulse system.
        </p>
      </div>
      <div className="auth-story__artwork">
        <HeroArtwork />
      </div>
      <p className="auth-story__caption">
        Clear schedules. Organized service records. Better workshop care.
      </p>
    </section>

    <section className="auth-panel" aria-labelledby="auth-form-heading">
      <div className="auth-panel__inner">
        <div className="auth-panel__heading">
          <span className="auth-panel__eyebrow">{eyebrow}</span>
          <h2 id="auth-form-heading">{title}</h2>
          <p>{description}</p>
        </div>
        {children}
        <div className="auth-panel__footer">{footer}</div>
      </div>
    </section>
  </main>
);
