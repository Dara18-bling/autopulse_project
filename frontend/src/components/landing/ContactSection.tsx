import React, { useState } from 'react';
import { Clock3, Mail, MapPin, Phone, Send, Store } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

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
    value: configuredValue(import.meta.env.VITE_WORKSHOP_NAME),
  },
  {
    key: 'address',
    label: 'Address',
    icon: MapPin,
    value: configuredValue(import.meta.env.VITE_WORKSHOP_ADDRESS),
  },
  {
    key: 'phone',
    label: 'Contact number',
    icon: Phone,
    value: configuredValue(import.meta.env.VITE_WORKSHOP_PHONE),
  },
  {
    key: 'email',
    label: 'Email address',
    icon: Mail,
    value: configuredValue(import.meta.env.VITE_WORKSHOP_EMAIL),
  },
  {
    key: 'hours',
    label: 'Business hours',
    icon: Clock3,
    value: configuredValue(import.meta.env.VITE_WORKSHOP_HOURS),
  },
];

export const ContactSection: React.FC = () => {
  const [form, setForm] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
  });
  const [submissionStatus, setSubmissionStatus] = useState<
    'idle' | 'unavailable'
  >('idle');

  const updateField = (field: keyof typeof form) => (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setSubmissionStatus('unavailable');
  };

  return (
    <section
      id="contact"
      className="landing-section landing-contact"
      aria-labelledby="contact-heading"
    >
      <div className="landing-contact__inner">
        <header className="landing-contact__header">
          <span className="landing-section__eyebrow">Contact Us</span>
          <h2 id="contact-heading">Let&apos;s talk about your vehicle</h2>
          <p>
            Reach the workshop using the details configured for this deployment, or
            send a message through the form below.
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
                  <dd className={value ? undefined : 'contact-details__missing'}>
                    {value || 'Not configured for this deployment'}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <form className="contact-form" onSubmit={handleSubmit}>
            <h3>Send a message</h3>
            <div className="contact-form__row">
              <div className="contact-form__field">
                <label htmlFor="contact-name">Name</label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={form.name}
                  onChange={updateField('name')}
                  placeholder="Your full name"
                />
              </div>
              <div className="contact-form__field">
                <label htmlFor="contact-email">Email</label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={form.email}
                  onChange={updateField('email')}
                  placeholder="you@example.com"
                />
              </div>
            </div>
            <div className="contact-form__field">
              <label htmlFor="contact-subject">Subject</label>
              <input
                id="contact-subject"
                type="text"
                required
                value={form.subject}
                onChange={updateField('subject')}
                placeholder="How can we help?"
              />
            </div>
            <div className="contact-form__field">
              <label htmlFor="contact-message">Message</label>
              <textarea
                id="contact-message"
                required
                rows={5}
                value={form.message}
                onChange={updateField('message')}
                placeholder="Tell us what you need..."
              />
            </div>

            {submissionStatus === 'unavailable' && (
              <p className="contact-form__notice" role="alert">
                Messages cannot be submitted yet: this deployment has no contact
                endpoint. Backend integration is required before a message is sent.
              </p>
            )}

            <button type="submit" className="landing-btn landing-btn--primary">
              Submit Message
              <Send size={17} aria-hidden="true" />
            </button>
            <p className="contact-form__hint">
              Your message is not sent until a contact API is connected.
            </p>
          </form>
        </div>
      </div>
    </section>
  );
};
