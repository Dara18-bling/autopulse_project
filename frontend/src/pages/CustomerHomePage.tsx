import React from 'react';
import { ArrowRight, CalendarDays, CarFront, ClipboardCheck, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ServicesSection } from '../components/landing/ServicesSection';
import { useAuth } from '../context/AuthContext';
import '../components/landing/landing.css';

const GUIDE_STEPS = [
  {
    number: '01',
    icon: CarFront,
    title: 'Add your vehicle',
    description: 'Save your vehicle details so they are ready when you book.',
    link: '/vehicles',
    linkLabel: 'Go to Vehicles',
  },
  {
    number: '02',
    icon: CalendarDays,
    title: 'Choose a service and time',
    description: 'Pick a service below, then select your vehicle and an available appointment slot.',
    link: '/reservations',
    linkLabel: 'Book a service',
  },
  {
    number: '03',
    icon: ClipboardCheck,
    title: 'Follow your appointment',
    description: 'Check your reservation status and follow repair progress after the workshop receives your vehicle.',
    link: '/vehicle-services',
    linkLabel: 'Track vehicle service',
  },
  {
    number: '04',
    icon: Wrench,
    title: 'Keep up with care and payments',
    description: 'Review due maintenance reminders and view invoices or payment status from your account.',
    link: '/maintenance',
    linkLabel: 'View maintenance',
  },
];

export const CustomerHomePage: React.FC = () => {
  const { user } = useAuth();

  return (
    <div className="landing-page customer-home-page">
      <section className="customer-home-overview" aria-labelledby="customer-home-title">
        <div className="customer-home-overview__content">
          <span className="landing-section__eyebrow">AutoPulse Customer Home</span>
          <h1 id="customer-home-title">Welcome{user?.fullName ? `, ${user.fullName}` : ''}</h1>
          <p>
            AutoPulse helps you manage your vehicles, book workshop services, follow
            service progress, and keep track of maintenance reminders and invoices.
          </p>
          <Link className="landing-btn landing-btn--primary" to="/reservations">
            Book an appointment <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
        <div className="customer-home-guide" aria-labelledby="customer-home-guide-title">
          <div className="customer-home-guide__heading">
            <span className="landing-section__eyebrow">Quick guide</span>
            <h2 id="customer-home-guide-title">How to use your account</h2>
          </div>
          <div className="customer-home-guide__grid">
            {GUIDE_STEPS.map(({ number, icon: Icon, title, description, link, linkLabel }) => (
              <article className="customer-home-step" key={number}>
                <div className="customer-home-step__top">
                  <span className="customer-home-step__icon"><Icon size={19} aria-hidden="true" /></span>
                  <span className="customer-home-step__number">{number}</span>
                </div>
                <h3>{title}</h3>
                <p>{description}</p>
                <Link to={link}>{linkLabel}<ArrowRight size={14} aria-hidden="true" /></Link>
              </article>
            ))}
          </div>
        </div>
      </section>
      <ServicesSection />
    </div>
  );
};

export default CustomerHomePage;
