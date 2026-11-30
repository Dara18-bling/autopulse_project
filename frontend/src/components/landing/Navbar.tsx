import React, { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { LandingLogo } from './LandingLogo';
import { LandingSectionId, scrollToLandingSection } from './scroll';

const SECTION_IDS: readonly LandingSectionId[] = [
  'home',
  'services',
  'products',
  'contact',
];

type SectionId = LandingSectionId;

const NAV_ITEMS: ReadonlyArray<{ id: SectionId; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'services', label: 'Services' },
  { id: 'products', label: 'Products' },
  { id: 'contact', label: 'Contact Us' },
];

const NAV_SCROLL_OFFSET = 88;

export const Navbar: React.FC = () => {
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState<SectionId>('home');
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let frame = 0;

    const updateActiveSection = () => {
      frame = 0;
      const threshold = NAV_SCROLL_OFFSET + 24;
      let current: SectionId = SECTION_IDS[0];

      for (const id of SECTION_IDS) {
        const section = document.getElementById(id);
        if (section && section.getBoundingClientRect().top <= threshold) {
          current = id;
        }
      }

      const pageBottom =
        window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 4;
      if (pageBottom) {
        current = SECTION_IDS[SECTION_IDS.length - 1];
      }

      setActiveSection(current);
    };

    const onScroll = () => {
      if (!frame) {
        frame = window.requestAnimationFrame(updateActiveSection);
      }
    };

    updateActiveSection();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);

    return () => {
      if (frame) {
        window.cancelAnimationFrame(frame);
      }
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        toggleRef.current?.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const scrollToSection =
    (id: SectionId) => (event: React.MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      if (menuOpen) {
        toggleRef.current?.focus();
      }
      setMenuOpen(false);

      scrollToLandingSection(id);
      setActiveSection(id);
    };

  const openAuthentication = () => {
    setMenuOpen(false);
    navigate('/login');
  };

  const sectionLinks = () =>
    NAV_ITEMS.map(({ id, label }) => (
      <a
        key={id}
        className={`landing-nav__link${activeSection === id ? ' is-active' : ''}`}
        href={`#${id}`}
        aria-current={activeSection === id ? 'location' : undefined}
        onClick={scrollToSection(id)}
      >
        {label}
      </a>
    ));

  return (
    <header className="landing-nav">
      <div className="landing-nav__inner">
        <a
          className="landing-nav__brand"
          href="#home"
          onClick={scrollToSection('home')}
          aria-label="AutoPulse home"
        >
          <LandingLogo />
        </a>

        <nav className="landing-nav__links" aria-label="Primary navigation">
          {sectionLinks()}
          <button
            type="button"
            className="landing-nav__auth"
            onClick={openAuthentication}
          >
            Login / Signup
          </button>
        </nav>

        <button
          ref={toggleRef}
          type="button"
          className="landing-nav__toggle"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          aria-controls="landing-mobile-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {menuOpen && (
        <nav
          id="landing-mobile-navigation"
          className="landing-nav__mobile"
          aria-label="Mobile navigation"
        >
          {sectionLinks()}
          <button
            type="button"
            className="landing-nav__auth landing-nav__auth--mobile"
            onClick={openAuthentication}
          >
            Login / Signup
          </button>
        </nav>
      )}
    </header>
  );
};
