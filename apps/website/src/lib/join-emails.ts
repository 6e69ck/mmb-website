import { escapeHtml } from '@mmb/content';
import type { JoinSubmission } from './join-form.ts';

const bandName = 'McMaster Marching Band';
const siteUrl = 'https://mmb.nickly.me';
const logoUrl = `${siteUrl}/original/6477f7b65c749071b5d7.png`;
const maroon = '#7a003c';
const timeZone = 'America/Toronto';
const submissionDateFormat = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'long', month: 'short', day: 'numeric' });
const submissionTimeFormat = new Intl.DateTimeFormat('en-US', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function brandedEmail(content: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${bandName}</title>
</head>
<body style="margin:0;background:#f7f2f4;color:#292929;font-family:Montserrat,Arial,sans-serif">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f7f2f4">
    <tr><td align="center" style="padding:24px 12px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border:1px solid #e4dce0;border-top:5px solid ${maroon}">
        <tr><td style="padding:16px 22px;border-bottom:1px solid #e4dce0">
          <table role="presentation" cellspacing="0" cellpadding="0">
            <tr>
              <td style="padding-right:12px"><img src="${logoUrl}" alt="" width="54" height="42" style="display:block;border:0"></td>
              <td style="font-size:18px;font-weight:700;line-height:1.3"><a href="${siteUrl}/" style="color:${maroon};text-decoration:none">${bandName}</a></td>
            </tr>
          </table>
        </td></tr>
        <tr><td style="padding:22px;font-size:16px;line-height:1.55">
          ${content}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export function joinEmailContent(registration: JoinSubmission & { submittedAt: string }) {
  const { fullName, discordUsername, email, year, program, section, instrument, ownsInstrument, submittedAt } = registration;
  const submissionDate = new Date(submittedAt);
  const submissionTime = `${submissionDateFormat.format(submissionDate)} at ${submissionTimeFormat.format(submissionDate)}`;
  const fields = [
    ['Full name', fullName],
    ['Discord username', discordUsername],
    ['Email address', email],
    ['Year', year],
    ['Program', program],
    ['Section', section],
    ['Instrument', instrument ?? 'Not applicable'],
    ['Own instrument', ownsInstrument === null ? 'Not applicable' : ownsInstrument ? 'Yes' : 'No'],
    ['Submitted at', submissionTime],
  ];
  const rows = fields.map(([label, value]) => `<tr>
    <th scope="row" align="left" valign="top" style="width:38%;padding:9px 12px 9px 0;border-bottom:1px solid #e4dce0">${label}</th>
    <td valign="top" style="padding:9px 0;border-bottom:1px solid #e4dce0;overflow-wrap:anywhere;word-break:break-word">${escapeHtml(value)}</td>
  </tr>`).join('\n');

  const received = 'Thanks for signing up to join MMB!';
  const rehearsal = 'We look forward to seeing you at rehearsal in Tuesday, 7:30-10:00 PM in Fitzhenry Studio @ David Braley Athletic Centre (DBAC). Please arrive';
  const early = '30 minutes early';
  const arrivalPurpose = 'to get oriented and ready for rehearsal!';
  return {
    submission: {
      text: fields.map(([label, value]) => `${label}: ${value}`).join('\n'),
      html: brandedEmail(`<h1 style="margin:0 0 12px;color:${maroon};font-size:24px;line-height:1.25">Join form submission</h1>
        <table width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed;border-collapse:collapse;font-size:15px">${rows}</table>`),
    },
    confirmation: {
      text: [`Hi ${fullName},`, received, `${rehearsal} ${early} ${arrivalPurpose}`, bandName].join('\n\n'),
      html: brandedEmail(`<p style="margin:0 0 16px">Hi ${escapeHtml(fullName)},</p>
        <p style="margin:0 0 16px">${received}</p>
        <p style="margin:0 0 16px">${rehearsal} <strong>${early}</strong> ${arrivalPurpose}</p>
        <p style="margin:0">${bandName}</p>`),
    },
  };
}
