export const JOIN_SECTIONS = ['Woodwinds', 'Brass', 'Drumline', 'Color Guard', 'Drum Major'] as const;
export type JoinSection = typeof JOIN_SECTIONS[number];
export const JOIN_TURNSTILE_SITE_KEY = '0x4AAAAAAGdjK9O7btjZww12';
export const JOIN_TURNSTILE_ACTION = 'join_form';

export const JOIN_INSTRUMENTS = {
  Woodwinds: ['Flute', 'Piccolo', 'Clarinet', 'Bass Clarinet', 'Alto Saxophone', 'Tenor Saxophone', 'Baritone Saxophone'],
  Brass: ['Trombone', 'Bass Trombone', 'Mellophone', 'Baritone', 'Sousaphone', 'Contrabass Tuba', 'Trumpet', 'Bass Trumpet'],
  Drumline: ['Snare Drum', 'Bass Drum', 'Quad Toms', 'Cymbals'],
} as const;

export const JOIN_YEARS = ['First year', 'Second year', 'Third year', 'Fourth year', 'Fifth year', 'Graduate studies', 'Other'] as const;
export const JOIN_PROGRAMS = [
  'Arts & Science', 'Business', 'Computer Science', 'Economics', 'Engineering',
  'Environmental & Earth Sciences', 'Health Sciences', 'Humanities',
  'Integrated Biomedical Engineering & Health Sciences', 'Integrated Science', 'Kinesiology',
  'Life Sciences', 'Mathematics & Statistics', 'Medical Radiation Sciences', 'Midwifery',
  'Music', 'Nursing', 'Physical & Chemical Sciences', 'Social Sciences', 'Technology', 'Other / Undeclared',
] as const;

type JoinTerms = { version: string; imagePath: string; width: number; height: number; text: string };

export const JOIN_TERMS: JoinTerms | null = {
  version: '2026-2027-v1',
  imagePath: '/join-terms-2026-2027.png',
  width: 659,
  height: 397,
  text: `In applying for membership in the McMaster Marching Band, a club recognized and regulated by McMaster University, I agree to abide by the following terms of membership, namely to:

1. Pay the insurance deposit ($40) to the Finance Director as designated by the Executive.
2. Receive refunding of the deposit at the end of the school year in cases wherein I cause insufficient damage to any McMaster Marching Band property to warrant a deposit forfeiture;
3. Respect and uphold the Code of Conduct of the band;
4. Comport myself with professionalism whenever wearing the uniform of the band, or whenever representing the band whether in public or in private;
5. Allow any photos, videos, or media release the band takes to be used if it includes me;
6. Care for any and all equipment on loan to me (e.g. uniform, instruments, etc.) and return it in original condition to the band:
   a. upon ceasing to be a member of the club;
   b. at the end of the academic year of membership, or;
   c. upon request of the Logistics Director on behalf of the Executive of the band.
7. Compensate the band for the loss or repair of any equipment loaned to me by the band, which may result in loss of deposit;
8. Indemnify and save harmless McMaster University, and the McMaster Marching Band for any and all actions, causes of actions, demands, expenses, or losses whatsoever which they may bear as a result of my membership and participation with the band.

I understand that violation of the above terms may result in termination of membership without refund, and should it be necessary, further action may be taken against me under the McMaster Student Code of Conduct and/or the Criminal Code of Canada.`,
};

export function needsJoinInstrument(section: string): section is keyof typeof JOIN_INSTRUMENTS {
  return section === 'Woodwinds' || section === 'Brass' || section === 'Drumline';
}

export const JOIN_FIELD_LIMITS = {
  fullName: 120,
  discordUsername: 80,
  email: 254,
  instrument: 80,
} as const;

export function isJoinEmail(value: string): boolean {
  return value.length <= JOIN_FIELD_LIMITS.email &&
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(value);
}

export type JoinSubmission = {
  fullName: string;
  discordUsername: string;
  email: string;
  year: string;
  program: string;
  section: JoinSection;
  instrument: string | null;
  ownsInstrument: boolean | null;
  agrees: true;
};

export type JoinValidationResult =
  | { ok: true; submission: JoinSubmission }
  | { ok: false; field?: keyof JoinSubmission; error: string };

function readText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= max && !/[\u0000-\u001f\u007f]/u.test(trimmed) ? trimmed : null;
}

function isOneOf<const T extends string>(choices: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && choices.some(choice => choice === value);
}

export function validateJoinSubmission(input: unknown): JoinValidationResult {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Enter your information to submit the form.' };
  }
  const fields = input as Record<string, unknown>;
  const fullName = readText(fields.fullName, JOIN_FIELD_LIMITS.fullName);
  if (!fullName) return { ok: false, field: 'fullName', error: 'Enter your full name.' };

  const discordUsername = readText(fields.discordUsername, JOIN_FIELD_LIMITS.discordUsername);
  if (!discordUsername) return { ok: false, field: 'discordUsername', error: 'Enter your Discord username.' };

  const email = readText(fields.email, JOIN_FIELD_LIMITS.email);
  if (!email || !isJoinEmail(email)) {
    return { ok: false, field: 'email', error: 'Enter a valid email address.' };
  }

  const { year, program } = fields;
  if (!isOneOf(JOIN_YEARS, year)) return { ok: false, field: 'year', error: 'Select your year.' };

  if (!isOneOf(JOIN_PROGRAMS, program)) return { ok: false, field: 'program', error: 'Select your program.' };

  const { section } = fields;
  if (!isOneOf(JOIN_SECTIONS, section)) {
    return { ok: false, field: 'section', error: 'Select the section you are interested in joining.' };
  }

  let instrument: string | null = null;
  let ownsInstrument: boolean | null = null;
  if (needsJoinInstrument(section)) {
    instrument = readText(fields.instrument, JOIN_FIELD_LIMITS.instrument);
    if (!instrument || !isOneOf<string>(JOIN_INSTRUMENTS[section], instrument)) {
      return { ok: false, field: 'instrument', error: 'Select the instrument you would like to play.' };
    }
    if (typeof fields.ownsInstrument !== 'boolean') {
      return { ok: false, field: 'ownsInstrument', error: 'Select whether you have your own instrument.' };
    }
    ownsInstrument = fields.ownsInstrument;
  }

  if (fields.agrees !== true) {
    return { ok: false, field: 'agrees', error: 'Please agree to the terms and conditions.' };
  }

  return {
    ok: true,
    submission: { fullName, discordUsername, email, year, program, section, instrument, ownsInstrument, agrees: true },
  };
}
