import nodemailer from 'nodemailer';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export type SendMail = (mail: Mail) => Promise<unknown>;

/** Sends through any email service, as nearly all of them offer SMTP. */
export function smtpMailer(options: {
  host: string;
  user: string;
  password: string;
  from: string;
}): SendMail {
  const transport = nodemailer.createTransport({
    host: options.host,
    port: 465,
    secure: true,
    auth: { user: options.user, pass: options.password },
    connectionTimeout: 15_000,
  });
  const from = { name: 'Vibey Game Room', address: options.from };
  return (mail) => transport.sendMail({ from, ...mail });
}

/** For development, where nothing is really sent. */
export const printMail: SendMail = async ({ to, subject, text }) => {
  console.log(`\nEmail to ${to}: ${subject}\n\n${text}\n`);
};

/** Its words never include anything typed by a player, so nobody can use it to send their own. */
function mailWithLink(to: string, subject: string, intro: string, action: string, url: string) {
  const ending = "If this wasn't you, you can ignore this email.";
  const href = url.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  return {
    to,
    subject,
    text: `${intro}\n\n${action}: ${url}\n\n${ending}`,
    html: `<div style="font:16px/1.5 sans-serif;max-width:32rem;margin:auto;padding:1rem">
<h1 style="font-size:1.3rem">Vibey Game Room</h1>
<p>${intro}</p>
<p><a href="${href}" style="display:inline-block;padding:.7rem 1.1rem;border-radius:.4rem;background:#1f5c43;color:#fff;text-decoration:none">${action}</a></p>
<p style="color:#666;font-size:.85rem">${ending}</p>
</div>`,
  };
}

export const verifyMail = (to: string, url: string) =>
  mailWithLink(
    to,
    'Confirm your email',
    'Confirm your email address to start playing. The link works for one hour.',
    'Confirm email',
    url,
  );

export const resetMail = (to: string, url: string) =>
  mailWithLink(
    to,
    'Choose a new password',
    'Someone asked to reset the password of your account. The link works for one hour.',
    'Choose a new password',
    url,
  );

export const alreadyJoinedMail = (to: string, url: string) =>
  mailWithLink(
    to,
    'You already have an account',
    'Someone tried to create an account with this email address, but it already has one. Sign in instead, or choose "Forgot your password?" there.',
    'Sign in',
    url,
  );
