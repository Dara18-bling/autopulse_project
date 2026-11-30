import React from 'react';
import { Activity, CalendarDays, Package } from 'lucide-react';

const OVERLAY_CARDS = [
  {
    id: 'scheduling',
    icon: CalendarDays,
    title: 'Scheduling',
    subtitle: 'Appointments in one place',
  },
  {
    id: 'inventory',
    icon: Package,
    title: 'Inventory',
    subtitle: 'Parts and supplies tracked',
  },
  {
    id: 'maintenance',
    icon: Activity,
    title: 'Maintenance',
    subtitle: 'Service history organized',
  },
] as const;

export const HeroArtwork: React.FC = () => (
  <div className="hero-artwork">
    <div className="hero-artwork__panel">
      <svg
        className="hero-artwork__scene"
        viewBox="0 0 640 400"
        role="img"
        aria-label="Illustration of a vehicle connected to AutoPulse scheduling, inventory, and maintenance tools"
      >
        <defs>
          <linearGradient id="ap-body" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6FB6FF" />
            <stop offset="55%" stopColor="#2F7BDA" />
            <stop offset="100%" stopColor="#154A96" />
          </linearGradient>
          <linearGradient id="ap-glass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#D7F0FF" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#5D9FD6" stopOpacity="0.7" />
          </linearGradient>
          <linearGradient id="ap-road" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#246BCE" stopOpacity="0" />
            <stop offset="50%" stopColor="#4FA3FF" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#246BCE" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="ap-halo">
            <stop offset="0%" stopColor="#4FA3FF" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#4FA3FF" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="640" height="400" fill="url(#ap-halo)" />
        <path
          d="M40 64H600M40 128H600M40 192H600M40 256H600M40 320H600M80 32V368M160 32V368M240 32V368M320 32V368M400 32V368M480 32V368M560 32V368"
          stroke="#FFFFFF"
          strokeOpacity="0.05"
          strokeWidth="1"
        />
        <ellipse cx="320" cy="288" rx="236" ry="92" fill="#246BCE" opacity="0.28" />
        <path d="M58 328H582" stroke="url(#ap-road)" strokeWidth="3" />
        <path d="M92 344H548" stroke="#FFFFFF" strokeOpacity="0.08" strokeWidth="2" />

        <g>
          <path
            d="M112 266C114 232 134 210 172 200L226 186L274 136C288 121 306 114 326 114H408C431 114 450 122 466 140L506 186C540 196 559 216 564 250L566 262C568 276 558 286 544 286H528C524 250 496 224 458 224C420 224 392 250 388 286H252C248 250 220 224 182 224C144 224 116 250 112 286H104C94 286 88 278 90 268Z"
            fill="url(#ap-body)"
            stroke="#9DD1FF"
            strokeOpacity="0.75"
            strokeWidth="2"
          />
          <path
            d="M274 138C286 125 299 121 318 121H360V180H246Z"
            fill="url(#ap-glass)"
            stroke="#D8F1FF"
            strokeOpacity="0.6"
            strokeWidth="1.5"
          />
          <path
            d="M372 121H406C425 121 438 129 450 143L477 180H372Z"
            fill="url(#ap-glass)"
            stroke="#D8F1FF"
            strokeOpacity="0.6"
            strokeWidth="1.5"
          />
          <path
            d="M366 121V180"
            stroke="#0D3B7A"
            strokeOpacity="0.7"
            strokeWidth="4"
          />
          <path
            d="M130 240C200 226 440 226 548 242"
            stroke="#FFFFFF"
            strokeOpacity="0.25"
            strokeWidth="2"
          />
          <path
            d="M520 204L558 216L552 232L518 224Z"
            fill="#EAF7FF"
          />
          <path
            d="M110 214L134 208L138 222L114 228Z"
            fill="#FFC271"
            opacity="0.85"
          />
          <rect x="288" y="192" width="18" height="8" rx="4" fill="#0B2D5E" opacity="0.5" />
          <rect x="470" y="192" width="18" height="8" rx="4" fill="#0B2D5E" opacity="0.5" />
          <circle cx="182" cy="286" r="40" fill="#0C1B31" />
          <circle cx="182" cy="286" r="27" fill="#243C5B" stroke="#7FB8F5" strokeWidth="3" />
          <circle cx="182" cy="286" r="10" fill="#9CCDFB" />
          <circle cx="458" cy="286" r="40" fill="#0C1B31" />
          <circle cx="458" cy="286" r="27" fill="#243C5B" stroke="#7FB8F5" strokeWidth="3" />
          <circle cx="458" cy="286" r="10" fill="#9CCDFB" />
        </g>

        <g stroke="#4FA3FF" strokeWidth="1.5" fill="none" opacity="0.65">
          <path d="M150 118H104V162" />
          <circle cx="150" cy="118" r="4" fill="#4FA3FF" stroke="none" />
          <path d="M492 118H540V164" />
          <circle cx="492" cy="118" r="4" fill="#4FA3FF" stroke="none" />
          <path d="M320 96V64" />
          <circle cx="320" cy="96" r="4" fill="#4FA3FF" stroke="none" />
        </g>
      </svg>

      {OVERLAY_CARDS.map(({ id, icon: Icon, title, subtitle }) => (
        <div
          key={id}
          className={`hero-artwork__card hero-artwork__card--${id}`}
          aria-hidden="true"
        >
          <span className="hero-artwork__card-icon">
            <Icon size={18} strokeWidth={2} />
          </span>
          <span className="hero-artwork__card-text">
            <strong>{title}</strong>
            <small>{subtitle}</small>
          </span>
        </div>
      ))}
    </div>
    <div className="hero-artwork__glow" aria-hidden="true" />
  </div>
);
