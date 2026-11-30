import React, { useEffect } from 'react';
import { ContactSection } from '../components/landing/ContactSection';
import { HomeSection } from '../components/landing/HomeSection';
import { LandingFooter } from '../components/landing/LandingFooter';
import { Navbar } from '../components/landing/Navbar';
import { ProductsSection } from '../components/landing/ProductsSection';
import { ServicesSection } from '../components/landing/ServicesSection';
import '../components/landing/landing.css';

export const LandingPage: React.FC = () => {
  useEffect(() => {
    const targetId = window.location.hash.slice(1);
    if (targetId) {
      document
        .getElementById(targetId)
        ?.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  }, []);

  return (
    <div className="landing-page">
      <Navbar />
      <main>
        <HomeSection />
        <ServicesSection />
        <ProductsSection />
        <ContactSection />
      </main>
      <LandingFooter />
    </div>
  );
};

export default LandingPage;
