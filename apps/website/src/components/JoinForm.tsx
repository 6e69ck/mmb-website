import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import JoinTurnstile from './JoinTurnstile';
import {
  JOIN_FIELD_LIMITS,
  JOIN_INSTRUMENTS,
  JOIN_PROGRAMS,
  JOIN_SECTIONS,
  JOIN_TERMS,
  JOIN_YEARS,
  needsJoinInstrument,
  validateJoinSubmission,
} from '../lib/join-form';

const noInstrumentNote = "It is perfectly okay if you don't!";

function Required() {
  return <span className="join-registration-required" aria-hidden="true"> *</span>;
}

export default function JoinForm() {
  const [section, setSection] = useState('');
  const [showOwnershipNote, setShowOwnershipNote] = useState(false);
  const [ready, setReady] = useState(false);
  const [sending, setSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [status, setStatus] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const inFlight = useRef(false);
  const successPanel = useRef<HTMLDivElement>(null);
  const instrumentSection = needsJoinInstrument(section) ? section : null;

  useEffect(() => setReady(true), []);
  useEffect(() => {
    if (submitted) successPanel.current?.focus();
  }, [submitted]);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;

    const form = event.currentTarget;
    const fields = new FormData(form);
    const ownership = fields.get('ownsInstrument');
    const result = validateJoinSubmission({
      fullName: fields.get('fullName'),
      discordUsername: fields.get('discordUsername'),
      email: fields.get('email'),
      year: fields.get('year'),
      program: fields.get('program'),
      section,
      instrument: fields.get('instrument'),
      ownsInstrument: ownership === null ? null : ownership === 'yes',
      agrees: fields.get('agrees') === 'yes',
    });

    if (!result.ok) {
      setStatus({ tone: 'error', message: result.error });
      if (result.field) {
        form.querySelector<HTMLElement>(`[name="${result.field}"]`)?.focus();
      }
      return;
    }

    if (!JOIN_TERMS) {
      setStatus({
        tone: 'success',
        message: 'All required answers are complete. Nothing was submitted in this preview.',
      });
      return;
    }
    if (!turnstileToken) {
      setStatus({ tone: 'error', message: 'Complete the spam check before submitting.' });
      return;
    }

    inFlight.current = true;
    setSending(true);
    setStatus(null);
    try {
      const response = await fetch('/api/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...result.submission,
          termsVersion: JOIN_TERMS.version,
          'cf-turnstile-response': turnstileToken,
          website: fields.get('website'),
        }),
      });
      const reply = await response.json() as { ok?: boolean; error?: string; confirmationEmailSent?: boolean };
      if (response.ok && reply.ok) {
        setConfirmationSent(reply.confirmationEmailSent === true);
        setSubmitted(true);
        return;
      }
      setStatus({ tone: 'error', message: reply.error || 'This form could not be submitted. Please try again.' });
    } catch {
      setStatus({ tone: 'error', message: 'This form could not be submitted. Please try again.' });
    } finally {
      inFlight.current = false;
      setSending(false);
      setTurnstileToken(null);
      setTurnstileReset(value => value + 1);
    }
  }

  if (submitted) {
    return <div className="join-registration-card" ref={successPanel} tabIndex={-1}>
      <h2>{import.meta.env.DEV ? 'Test registration received' : 'Registration received'}</h2>
      <p>{import.meta.env.DEV ? 'The test submission passed. Development does not save responses or send email.' : confirmationSent
        ? 'Thanks for signing up. Check your inbox for your confirmation.'
        : 'Your registration was saved. We couldn’t send a confirmation email.'}</p>
      <a href="/join">Back to Join</a>
    </div>;
  }

  return <form
    className="join-registration-form"
    method="post"
    action="/api/join"
    onSubmit={handleSubmit}
    onChange={() => { if (status) setStatus(null); }}
    aria-busy={sending}
  >
    <p className="join-registration-required-note">Fields marked with an asterisk are required.</p>

    <section className="join-registration-card" aria-labelledby="join-contact-title">
      <h2 id="join-contact-title">About you</h2>
      <label className="join-registration-field">
        <span>Full name<Required /></span>
        <input name="fullName" autoComplete="name" maxLength={JOIN_FIELD_LIMITS.fullName} required />
      </label>
      <label className="join-registration-field">
        <span>Discord username<Required /></span>
        <input name="discordUsername" autoCapitalize="none" spellCheck={false} maxLength={JOIN_FIELD_LIMITS.discordUsername} required />
      </label>
      <label className="join-registration-field">
        <span>Email address<Required /></span>
        <input name="email" type="email" autoComplete="email" maxLength={JOIN_FIELD_LIMITS.email} required />
      </label>
      <fieldset className="join-registration-question">
        <legend>What is your year and program?<Required /></legend>
        <div className="join-registration-fields">
          <label className="join-registration-field">
            <span>Year<Required /></span>
            <select name="year" defaultValue="" required>
              <option value="" disabled>Select your year</option>
              {JOIN_YEARS.map(year => <option key={year}>{year}</option>)}
            </select>
          </label>
          <label className="join-registration-field">
            <span>Program<Required /></span>
            <select name="program" defaultValue="" required>
              <option value="" disabled>Select your program</option>
              {JOIN_PROGRAMS.map(program => <option key={program}>{program}</option>)}
            </select>
          </label>
        </div>
      </fieldset>
    </section>

    <section className="join-registration-card" aria-labelledby="join-section-title">
      <h2 id="join-section-title">Section and instrument</h2>
      <fieldset className="join-registration-question">
        <legend>What section are you interested in joining?<Required /></legend>
        <div className="join-registration-choices">
          {JOIN_SECTIONS.map(division => <label key={division} className="join-registration-choice">
            <input type="radio" name="section" value={division} checked={section === division} disabled={!ready} onChange={() => {
              setSection(division);
              setShowOwnershipNote(false);
            }} required />
            <span>{division}</span>
          </label>)}
        </div>
      </fieldset>
      {instrumentSection && <div key={instrumentSection} className="join-registration-fields">
        <label className="join-registration-field">
          <span>What instrument would you like to play?<Required /></span>
          <select name="instrument" defaultValue="" required>
            <option value="" disabled>Select an instrument</option>
            {JOIN_INSTRUMENTS[instrumentSection].map(instrument => <option key={instrument}>{instrument}</option>)}
          </select>
        </label>
        <fieldset className="join-registration-question">
          <legend>Do you have your own instrument?<Required /></legend>
          <div className="join-registration-choices join-registration-ownership">
            {[['yes', 'Yes'], ['no', 'No']].map(([value, label]) => <label key={value} className="join-registration-choice">
              <input type="radio" name="ownsInstrument" value={value} onChange={() => setShowOwnershipNote(value === 'no')} required />
              <span>{label}</span>
            </label>)}
          </div>
          <p className="join-registration-ownership-note">
            <span className="join-registration-ownership-note-space" aria-hidden="true">{noInstrumentNote}</span>
            <span role="status">{showOwnershipNote ? noInstrumentNote : null}</span>
          </p>
        </fieldset>
      </div>}
    </section>

    <section className="join-registration-card" aria-labelledby="join-terms-title">
      <h2 id="join-terms-title">Terms and conditions</h2>
      <p id="join-terms-instructions">Please read the following statement, then answer the required question.</p>
      {JOIN_TERMS ? <>
        <img className="join-registration-terms" src={JOIN_TERMS.imagePath} alt="Terms and conditions. A text version follows."
          width={JOIN_TERMS.width} height={JOIN_TERMS.height} />
        <details className="join-registration-terms-text">
          <summary>Read the terms as text</summary>
          <p>{JOIN_TERMS.text}</p>
        </details>
      </> : <img
        className="join-registration-terms"
        src="/join-terms-placeholder.svg"
        alt="Placeholder for the membership terms and conditions statement."
        width={720}
        height={300}
      />}
      <fieldset className="join-registration-question" aria-describedby="join-terms-instructions">
        <legend>Do you agree to the terms and conditions?<Required /></legend>
        <label className="join-registration-choice">
          <input type="radio" name="agrees" value="yes" required />
          <span>Yes, I agree to the terms and conditions</span>
        </label>
      </fieldset>
    </section>

    <div hidden>
      <label>Website<input name="website" autoComplete="off" tabIndex={-1} /></label>
    </div>

    <div className="join-registration-actions">
      {JOIN_TERMS && <JoinTurnstile onToken={setTurnstileToken} resetKey={turnstileReset} />}
      <button className="join-registration-button" type="submit" disabled={!ready || sending || (Boolean(JOIN_TERMS) && !turnstileToken)}>
        {sending ? 'Submitting…' : JOIN_TERMS ? 'Submit' : 'Check form'}
      </button>
      {status && <p className="join-registration-status" data-tone={status.tone} role={status.tone === 'error' ? 'alert' : 'status'}>
        {status.message}
      </p>}
      {JOIN_TERMS && <details className="join-registration-privacy">
        <summary>Registration privacy</summary>
        <p>We use your responses to process your registration and contact you about joining the band. Cloudflare Turnstile protects this form from spam. See the <a href="https://developers.cloudflare.com/turnstile/reference/turnstile-privacy-addendum/">Turnstile Privacy Addendum</a>.</p>
      </details>}
    </div>
  </form>;
}
