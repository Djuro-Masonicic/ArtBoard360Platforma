export type ArtBoardMailAction = { label: string; href: string };
type ArtBoardMailFrame = {
  siteBaseUrl: string;
  category: string;
  title: string;
  intro?: string;
  body: string;
  action?: ArtBoardMailAction;
  footerNotice?: string;
};

export const escapeMailHtml = (text: string) => text.replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]!);

export function artBoardSender(configuredSender: string): string {
  const address = (configuredSender.match(/<([^<>]+)>\s*$/)?.[1] ?? configuredSender).trim();
  if (/[\r\n]/.test(configuredSender) || !/^[^\s<>@]+@[^\s<>@]+$/.test(address)) throw new Error('Invalid configured sender mailbox.');
  // Retain the verified mailbox/domain; only standardize its display name.
  return `ArtBoard <${address}>`;
}

export function artBoardMailIdentity(mailType: string) {
  if (mailType.includes('password')) return { category: 'Sigurnost naloga', title: 'NOVA LOZINKA.' };
  if (mailType.includes('account setup')) return { category: 'Tvoj nalog', title: 'DOBRODOŠAO/LA.' };
  if (mailType.includes('deletion')) return { category: 'Upravljanje nalogom', title: 'TVOJ NALOG.' };
  if (mailType.includes('contact')) return { category: 'Kontakt i podrška', title: 'NOVA PORUKA.' };
  if (mailType.includes('application') || mailType.includes('submission notification')) return { category: 'ArtBoard obavještenje', title: 'NOVA PRIJAVA.' };
  if (mailType.includes('opportunity')) return { category: 'Oglasna tabla', title: 'TVOJE PRILIKE.' };
  return { category: 'ArtBoard obavještenje', title: 'ARTBOARD.' };
}

// Design 13, "Portfolio omot". Content is pre-escaped by each message builder;
// all dynamic frame fields and URLs are escaped here. PNG assets work without SVG support.
export function renderArtBoardMail(options: ArtBoardMailFrame): string {
  const e = escapeMailHtml;
  const asset = (file: string) => e(new URL(`/email/${file}`, options.siteBaseUrl).toString());
  const home = e(new URL('/artboard', options.siteBaseUrl).toString());
  const terms = e(new URL('/uslovi-koriscenja', options.siteBaseUrl).toString());
  const action = options.action ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:22px"><tr><td bgcolor="#282a2f"><a href="${e(options.action.href)}" data-artboard-cta="" style="display:inline-block;padding:14px 22px;color:#ffffff;font-size:12px;font-weight:700;line-height:1.5;text-decoration:none">${e(options.action.label)} &nbsp;↗</a></td></tr></table>` : '';
  return `<!doctype html>
<html lang="sr-Latn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>ArtBoard — ${e(options.category)}</title>
<style>body{margin:0;padding:0}table{border-spacing:0}img{border:0}a{color:#1673f2}p{line-height:1.8}@media(max-width:480px){.ab-mail-outer{padding:16px 8px!important}.ab-mail-pad{padding:26px 24px!important}.ab-mail-title{font-size:32px!important;letter-spacing:-1px!important}.ab-mail-copy{display:block!important;width:100%!important;padding:0!important}.ab-mail-mark{display:none!important}.ab-mail-brand{width:156px!important;height:auto!important}}</style></head>
<body style="margin:0;background:#e8e4f0;color:#282a2f;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden">ArtBoard — ${e(options.category)}${options.intro ? `. ${e(options.intro)}` : ''}</div>
<table role="presentation" data-artboard-mail="13" width="100%" cellspacing="0" cellpadding="0" bgcolor="#e8e4f0"><tr><td class="ab-mail-outer" align="center" style="padding:32px 16px">
<!--[if mso]><table role="presentation" width="600" align="center" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden"><tr><td class="ab-mail-pad" bgcolor="#f4f1fb" style="padding:32px">
<a href="${home}" style="text-decoration:none"><img class="ab-mail-brand" src="${asset('artboard-logo.png')}" alt="ArtBoard" width="156" height="34" style="display:block;width:156px;height:auto;max-width:100%;border:0"></a>
<p style="margin:36px 0 12px;color:#7a7e88;font-size:10px;font-weight:700;line-height:1.5;letter-spacing:1.4px;text-transform:uppercase">ARTBOARD / ${e(options.category)}</p>
<h1 class="ab-mail-title" style="margin:0 0 22px;color:#282a2f;font-family:Arial,Helvetica,sans-serif;font-size:42px;line-height:1.12;letter-spacing:-1.5px;font-weight:700;overflow-wrap:anywhere">${e(options.title)}</h1>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td class="ab-mail-copy" valign="middle" style="width:74%;padding-right:22px">${options.intro ? `<p style="margin:0;color:#282a2f;font-size:14px;line-height:1.8">${e(options.intro)}</p>` : '<p style="margin:0;color:#737783;font-size:14px;line-height:1.8">Tvoj prostor za umjetnost.</p>'}${action}</td><td class="ab-mail-mark" width="110" valign="middle" align="right"><img src="${asset('artboard-mark.png')}" alt="" width="110" height="99" style="display:block;width:110px;height:99px;border:0"></td></tr></table>
</td></tr><tr><td height="8" bgcolor="#7447ff" style="height:8px;font-size:0;line-height:0;background-color:#7447ff;background-image:linear-gradient(90deg,#1673f2 0%,#7447ff 25%,#ff243c 50%,#ff8b20 75%,#ffd32b 100%)"><img src="${asset('artboard-gradient.png')}" alt="" width="600" height="8" style="display:block;width:100%;max-width:600px;height:8px;border:0"></td></tr>
<tr><td class="ab-mail-pad" style="padding:32px;color:#282a2f;font-size:14px;line-height:1.8;overflow-wrap:anywhere;word-break:break-word"><!--ARTBOARD_TEST_NOTICE-->${options.body}
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:28px;border-top:1px solid #e6e7ed"><tr><td style="padding-top:22px"><p style="margin:0 0 8px;color:#282a2f;font-size:12px;font-weight:700;line-height:1.5">ArtBoard · Tvoj prostor za umjetnost.</p>
<p style="margin:0;color:#9397a0;font-size:11px;line-height:1.8">Poruku šalje ArtBoard, platforma Art Studija 360.<br>Podrška: <a href="mailto:info@artstudio360.me" style="color:#737783">info@artstudio360.me</a><br><a href="${home}" style="color:#737783">Otvori ArtBoard</a> &nbsp;·&nbsp; <a href="${terms}" style="color:#737783">Uslovi korišćenja</a></p>
${options.footerNotice ? `<p style="margin:12px 0 0;color:#9397a0;font-size:10px;line-height:1.7">${e(options.footerNotice)}</p>` : ''}</td></tr></table>
</td></tr></table><!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}
