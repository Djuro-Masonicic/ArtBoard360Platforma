import { classifyError, emitExisting as emit } from '../observability/telemetry';
import type { MailOperation } from '../observability/event-catalog';
import { Injectable, InternalServerErrorException } from "@nestjs/common";
import { Resend } from "resend";
import { isEmail } from "class-validator";

import { env } from "../config/env";
import { paymentReceiptCopy } from "./payment-receipt-copy";
import type { PaymentReceipt } from "../modules/payments/payment-receipt";
import { artBoardMailIdentity, artBoardSender, renderArtBoardMail, type ArtBoardMailAction } from "./artboard-mail-frame";

interface SubmissionMailData {
  submissionId: string;
  fullName: string;
  email: string;
  phone?: string | null;
  biography: string;
  motto?: string | null;
  blogUrl?: string | null;
  notes?: string | null;
  disciplines: string[];
  portfolioLinks: string[];
  socialLinks: string[];
  portfolioPdfUrl?: string | null;
  profilePhotoUrl?: string | null;
  artworkUrls: string[];
  submittedAt: Date;
}

interface ArtistAccountSetupMailData {
  artistName: string;
  email: string;
  activationUrl: string;
  expiresAt: Date;
}

interface ArtistPasswordResetMailData {
  artistName: string;
  email: string;
  resetUrl: string;
  expiresAt: Date;
}

interface OpportunityApplicationMailData {
  publisherEmail: string;
  opportunityTitle: string;
  opportunityOrganization?: string | null;
  artistName: string;
  artistEmail?: string | null;
  artistProfileUrl: string;
  artistBio?: string | null;
  disciplines: string[];
  socialLinks: string[];
  artworkUrls: string[];
}

interface OpportunitySubmissionMailData {
  submissionId: string;
  title: string;
  organization: string;
  contactEmail: string;
}

interface OpportunityReviewMailData {
  recipientEmail: string;
  title: string;
  approved: boolean;
  reviewNotes?: string | null;
}

function paymentMailFrame(title: string, notice: string, details: string, content: string, confirmed = true, action?: ArtBoardMailAction, coverTitle?: string, footerNotice?: string) {
  const heading = coverTitle ?? (!confirmed ? "PLAĆANJE NIJE USPJELO." : title.includes("Premium") ? "PREMIUM." : title.includes("dopune") ? "GENERATOR." : "PORTFOLIO.");
  return renderArtBoardMail({ siteBaseUrl: env.siteBaseUrl, category: title.replace(/^ArtBoard\s*[—-]\s*/, ""),
    title: heading, intro: notice, action, body: details + content,
    footerNotice: footerNotice ?? (confirmed ? "Ova poruka je potvrda kupovine, nije fiskalni račun." : "Ova poruka je obavještenje o statusu transakcije, nije fiskalni račun.") });
}

/**
 * We keep the existing service name so the rest of the application does not
 * need to change, but the transport is the Resend API.
 */
@Injectable()
export class ResendMailService {
  private readonly client = env.resendApiKey ? new Resend(env.resendApiKey) : null;

  async sendSubscriptionBillingNotice(data: { email: string; invoiceId: string; amountCents: number; paid: boolean; suspended: boolean; attempts: number; attemptKind?: "INITIAL" | "RECURRING"; nextRetryDate: string | null; idempotencyKey: string; receipt?: PaymentReceipt | null; periodStart?: Date; periodEnd?: Date }) {
    const receipt = paymentReceiptCopy(data.receipt, data.email);
    const url = new URL("/pretplata", env.siteBaseUrl).toString();
    const price = (data.amountCents / 100).toFixed(2).replace(".", ",") + " EUR";
    const recurring = data.attemptKind === "RECURRING" || data.attemptKind === undefined && data.attempts > 0;
    const initial = !recurring;
    const message = data.paid ? recurring
      ? `Tvoje Premium članstvo je uspješno obnovljeno. Ponavljajuća naplata za obnovu članstva u iznosu od ${price} je potvrđena.`
      : `Premium uplata ${price} je potvrđena. Tvoje Premium članstvo je aktivirano.`
      : initial ? "Plaćanje Premium članstva nije uspjelo. Vrati se na stranicu plaćanja i pokušaj ponovo."
      : data.suspended ? "Obnova Premium članstva nije uspjela. Premium je suspendovan. Možeš ga obnoviti novom uplatom."
      : `Obnova Premium članstva nije uspjela. Pokušaj ${data.attempts} od 3.${data.nextRetryDate ? ` Sljedeći pokušaj: ${data.nextRetryDate} u 18:30.` : " Potrebna je ručna provjera ili nova kartica."}`;
    const subject = recurring ? data.paid ? "ArtBoard — potvrda obnove Premium članstva" : "ArtBoard — obnova Premium članstva nije uspjela"
      : data.paid ? "ArtBoard — potvrda aktivacije Premium članstva" : "ArtBoard — plaćanje Premium članstva nije uspjelo";
    const heading = recurring ? data.paid ? "PREMIUM JE OBNOVLJEN." : "OBNOVA NIJE USPJELA." : data.paid ? "PREMIUM JE AKTIVAN." : "PLAĆANJE NIJE USPJELO.";
    const formatDate = (value: Date) => new Intl.DateTimeFormat("sr-ME", { dateStyle: "medium", timeZone: "Europe/Podgorica" }).format(value);
    const period = data.paid && data.periodStart && data.periodEnd ? `${recurring ? "Obnovljeni period članstva" : "Period članstva"}: ${formatDate(data.periodStart)} – ${formatDate(data.periodEnd)}.` : "";
    const type = recurring ? "Vrsta naplate: ponavljajuća obnova Premium članstva." : "Vrsta naplate: početna aktivacija Premium članstva.";
    return this.sendWithLogging({ mailType: "Premium billing notice", recipients: [data.email], subject, sensitive: true, paymentNotice: true,
      text: `${message}\n${type}\n${period}\nReferenca: ${data.invoiceId}\n${receipt.text}\nPretplata: ${url}`,
      html: paymentMailFrame(recurring ? "ArtBoard — obnova Premium članstva" : "ArtBoard — aktivacija Premium članstva", message, receipt.html,
        `<p>${escapeHtml(type)}</p>${period ? `<p>${escapeHtml(period)}</p>` : ""}<p>Referenca računa: ${escapeHtml(data.invoiceId)}</p>`, data.paid, { label: "Upravljaj pretplatom", href: url }, heading,
        recurring && data.paid ? "Ova poruka je potvrda obnove Premium članstva, nije fiskalni račun." : undefined), idempotencyKey: data.idempotencyKey });
  }

  async sendPaymentFailureNotice(data: { email: string; receipt: PaymentReceipt }) {
    if (data.receipt.status !== "FAILED" || !data.receipt.transactionId) throw new InternalServerErrorException("A verified failed payment receipt is required.");
    const receipt = paymentReceiptCopy(data.receipt, data.email);
    const notice = data.receipt.sandbox ? "Testni pokušaj plaćanja nije uspio. Kupovina nije potvrđena." : "Plaćanje nije uspjelo. Kupovina nije potvrđena.";
    const help = data.receipt.product === "GENERATOR_PACK" ? "Dodatni krediti nijesu dodati na nalog." : "PDF nije otključan za preuzimanje.";
    const retry = "Vrati se na otvorenu stranicu plaćanja i izaberi ponovni pokušaj. Ako ti je potrebna pomoć, pošalji podršci broj narudžbine.";
    const result = await this.sendWithLogging({ mailType: "payment failure notice", recipients: [data.email], sensitive: true, paymentNotice: true,
      subject: `${data.receipt.sandbox ? "[TEST] " : ""}ArtBoard — plaćanje nije uspjelo`,
      text: `${notice}\n\n${receipt.text}\n\n${help}\n${retry}\n\nOva poruka je obavještenje o statusu transakcije, nije fiskalni račun.\nPodrška: info@artstudio360.me`,
      html: paymentMailFrame("ArtBoard — plaćanje nije uspjelo", notice, receipt.html, `<p>${escapeHtml(help)}</p><p>${escapeHtml(retry)}</p>`, false),
      idempotencyKey: `payment-failure/${data.receipt.orderId}/${data.receipt.transactionId}` });
    if (!result.data?.id) throw new InternalServerErrorException("Mail was not accepted.");
  }

  private assertConfigured() {
    if (!this.client || !env.resendFromEmail) {
      throw { code: 'EMAIL_CONFIGURATION' };
    }
  }

  private getAdminRecipients() {
    const configured = env.adminNotificationEmail;
    const recipients = typeof configured === 'string' && configured.length <= 16_384 ? configured.split(',').map(email => email.trim()) : [];
    if (!recipients.length || recipients.length > 50 || recipients.some(email =>
      !isEmail(email, { allow_display_name: false, allow_utf8_local_part: false, require_tld: true }))) {
      emit('email.failed', { mailOperation: 'admin_notification', error: { code: 'EMAIL_CONFIGURATION' }, durationMs: 0 });
      throw new InternalServerErrorException(
        "Administrative email recipients are not configured correctly. Set ADMIN_NOTIFICATION_EMAIL.",
      );
    }
    // Case-insensitive deduplication, retaining the first configured spelling.
    const unique = new Map<string, string>();
    for (const email of recipients) if (!unique.has(email.toLowerCase())) unique.set(email.toLowerCase(), email);
    return [...unique.values()];
  }

  async sendGeneratorPurchaseConfirmation(data: {
    purchaseId: string; email: string; amountCents: number; currency: string;
    paidAt: Date; orderUrl: string; testPayment: boolean;
    receipt?: PaymentReceipt | null;
  }) {
    const receipt = paymentReceiptCopy(data.receipt, data.email);
    const amount = new Intl.NumberFormat("sr-Latn-ME", { style: "currency", currency: data.currency }).format(data.amountCents / 100);
    const date = new Intl.DateTimeFormat("sr-Latn-ME", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Podgorica" }).format(data.paidAt);
    const notice = data.testPayment ? "Ovo je potvrda testne uplate. Stvarni novac nije naplaćen." : "Plaćanje je uspješno potvrđeno.";
    const summary = data.receipt ? receipt.text : `Generator — dopuna 10 objava\nIznos: ${amount}\nNarudžbina: ${data.purchaseId}\nPotvrđeno: ${date}\n${receipt.text}`;
    const text = `${notice}\n\n${summary}\n\nNa tvoj nalog dodato je 10 kupljenih kredita, bez roka isteka. Prvo se koristi uključena kvota, zatim kupljeni krediti.\nPregled kupovine (potrebna je prijava na tvoj nalog):\n${data.orderUrl}\n\nOva poruka je potvrda kupovine, nije fiskalni račun.\nPodrška: info@artstudio360.me`;
    const details = (data.receipt ? "" : `<p><strong>Generator — 10 objava</strong> · ${escapeHtml(amount)}</p><p>Narudžbina: ${escapeHtml(data.purchaseId)}<br>Potvrđeno: ${escapeHtml(date)}</p>`) + receipt.html;
    const html = paymentMailFrame("ArtBoard — potvrda dopune", notice, details, `<p>Na tvoj nalog dodato je 10 kupljenih kredita, bez roka isteka. Prvo se koristi uključena kvota, zatim kupljeni krediti.</p><p>Za pregled kupovine potrebna je prijava na tvoj nalog.</p>`, true, { label: "Pregled kupovine", href: data.orderUrl });
    const response = await this.sendWithLogging({ mailType: "generator purchase confirmation", recipients: [data.email], paymentNotice: true,
      subject: `${data.testPayment ? "[TEST] " : ""}ArtBoard — potvrda dopune Generatora`, text, html,
      idempotencyKey: `generator-purchase-confirmation/${data.purchaseId}`, sensitive: true });
    if (!response.data?.id) throw new InternalServerErrorException("Mail was not accepted.");
  }

  async sendPortfolioPurchaseConfirmation(data: {
    purchaseId: string; email: string; product: "PORTFOLIO" | "CV";
    amountCents: number; currency: string; paidAt: Date; expiresAt: Date;
    orderUrl: string; testPayment: boolean;
    receipt?: PaymentReceipt | null;
  }) {
    const receipt = paymentReceiptCopy(data.receipt, data.email);
    const product = data.product === "CV" ? "CV PDF" : "Portfolio PDF";
    const amount = new Intl.NumberFormat("sr-Latn-ME", { style: "currency", currency: data.currency }).format(data.amountCents / 100);
    const date = (value: Date) => new Intl.DateTimeFormat("sr-Latn-ME", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Podgorica" }).format(value);
    const test = data.testPayment ? "Ovo je potvrda testne uplate. Stvarni novac nije naplaćen." : "Plaćanje je uspješno potvrđeno.";
    const summary = data.receipt ? receipt.text : `Proizvod: ${product}\nIznos: ${amount}\nNarudžbina: ${data.purchaseId}\nPotvrđeno: ${date(data.paidAt)}\n${receipt.text}`;
    const text = `${test}\n\n${summary}\n\nOtvori narudžbinu i preuzimanje PDF-a:\n${data.orderUrl}\n\nLink važi do ${date(data.expiresAt)} i omogućava najviše pet preuzimanja. Ne dijeli ga sa drugima. Nalog nije potreban.\n\nOva poruka je potvrda kupovine, nije fiskalni račun.\nPodrška: info@artstudio360.me`;
    const details = (data.receipt ? "" : `<p><strong>${escapeHtml(product)}</strong> · ${escapeHtml(amount)}</p><p style="font-size:13px;line-height:1.6">Narudžbina: ${escapeHtml(data.purchaseId)}<br>Potvrđeno: ${escapeHtml(date(data.paidAt))}</p>`) + receipt.html;
    const html = paymentMailFrame("ArtBoard — potvrda kupovine", test, details, `<p style="font-size:13px;line-height:1.6">Nalog nije potreban. Link važi do ${escapeHtml(date(data.expiresAt))} i omogućava najviše pet preuzimanja. Ne dijeli ga sa drugima.</p>`, true, { label: "Otvori narudžbinu", href: data.orderUrl }, data.product === "CV" ? "CV." : "PORTFOLIO.");
    const response = await this.sendWithLogging({ mailType: "portfolio purchase confirmation", recipients: [data.email], paymentNotice: true,
      subject: `${data.testPayment ? "[TEST] " : ""}ArtBoard — potvrda kupovine`, text, html,
      idempotencyKey: `portfolio-purchase-confirmation/${data.purchaseId}`, sensitive: true });
    if (!response.data?.id) throw new InternalServerErrorException("Mail was not accepted.");
  }

  async sendArtistDeletionAcknowledgement(data: { requestId: string; email: string; name: string; dueAt: Date }) {
    const response = await this.sendWithLogging({ mailType: "artist deletion acknowledgement", senderGroup: "accounts", recipients: [data.email], html: `<p>${escapeHtml(data.name)}, zahtjev za brisanje je evidentiran.</p><p>Nalog ostaje aktivan do pregleda. Rok za odgovor: ${data.dueAt.toISOString().slice(0,10)}.</p><p>info@artstudio360.me</p>`,
      idempotencyKey: `artist-deletion:${data.requestId}:ack`, subject: "ArtBoard — zahtjev za brisanje naloga je evidentiran",
      text: `${data.name}, zahtjev ${data.requestId} je evidentiran. Nalog ostaje aktivan dok tim ne pregleda zahtjev. Odgovorićemo najkasnije do ${data.dueAt.toISOString().slice(0,10)}. Kontakt: info@artstudio360.me.` });
    if (!response.data?.id) throw new InternalServerErrorException("Mail was not accepted.");
  }
  async sendArtistDeletionNotification(data: { requestId: string; email: string; name: string; dueAt: Date }) {
    const response = await this.sendWithLogging({ mailType: "artist deletion notification", senderGroup: "accounts", recipients: this.getAdminRecipients(), html: `<p>Novi zahtjev za brisanje: ${escapeHtml(data.name)} (${escapeHtml(data.email)}).</p><p>Zahtjev: ${data.requestId}. Rok: ${data.dueAt.toISOString().slice(0,10)}.</p>`,
      idempotencyKey: `artist-deletion:${data.requestId}:admin`, subject: "ArtBoard — novi zahtjev za brisanje naloga",
      text: `Zahtjev: ${data.requestId}\nUmjetnik: ${data.name}\nE-mail: ${data.email}\nRok za odgovor: ${data.dueAt.toISOString()}\nPregled: ${env.siteBaseUrl}/admin/artist-deletion-requests\nOvo obavještenje ne pokreće brisanje.` });
    if (!response.data?.id) throw new InternalServerErrorException("Mail was not accepted.");
  }

  async sendContactMessage(data: { fullName: string; email: string; topic: "services" | "support" | "other"; message: string; receivedAt: Date; operationKey: string }) {
    const topic = { services: "Usluge", support: "Podrška", other: "Ostalo" }[data.topic];
    const receivedAt = data.receivedAt.toISOString();
    const response = await this.sendWithLogging({
      mailType: "contact message", recipients: this.getAdminRecipients(), replyTo: data.email,
      idempotencyKey: `artboard-contact:${data.operationKey}`,
      subject: `[ArtBoard Kontakt] ${topic} — ${data.fullName}`,
      text: [`Ime i prezime: ${data.fullName}`, `E-mail: ${data.email}`, `Tema: ${topic}`, `Vrijeme prijema: ${receivedAt}`, "", data.message].join("\n"),
      html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2430"><p><strong>Ime i prezime:</strong> ${escapeHtml(data.fullName)}</p><p><strong>E-mail:</strong> ${escapeHtml(data.email)}</p><p><strong>Tema:</strong> ${escapeHtml(topic)}</p><p><strong>Vrijeme prijema:</strong> ${receivedAt}</p><div style="white-space:pre-wrap">${escapeHtml(data.message)}</div></div>`,
    });
    if (!response.data?.id) throw new InternalServerErrorException("Contact delivery was not accepted.");
    return { providerMessageId: response.data.id };
  }

  async sendArtistSubmissionRevision(data: { email: string; name: string; message: string; url: string; requestId: string; expiresAt: Date; works: Array<{ name: string; number: number }> }) {
    const expires = new Intl.DateTimeFormat("sr-ME", { dateStyle: "long", timeZone: "Europe/Podgorica" }).format(data.expiresAt);
    const works = data.works.map(work => `Rad ${work.number}: ${work.name}`);
    const intro = `Zdravo ${data.name}, pregledali smo tvoju prijavu. Prije objave potrebno je da napraviš nekoliko izmjena.`;
    const result = await this.sendWithLogging({ mailType: "artist submission revision", senderGroup: "accounts", recipients: [data.email], sensitive: true,
      subject: "ArtBoard — potrebne su izmjene tvoje prijave", idempotencyKey: `submission-revision/${data.requestId}`,
      text: `${intro}\n\n${data.message}\n\n${works.join("\n")}\n\nIspravi istu prijavu: ${data.url}\nOstali podaci ostaju sačuvani. Link je privatan, važi do ${expires} i može se iskoristiti jednom.\nAko uklanjanjem ostane manje od šest radova, dodaj zamjenu.`,
      html: renderArtBoardMail({ siteBaseUrl: env.siteBaseUrl, category: "Pregled tvoje prijave", title: "MALA DORADA.", intro,
        action: { label: "Ispravi prijavu", href: data.url },
        body: `<p>${escapeHtml(data.message).replace(/\n/g, "<br>")}</p>${works.length ? `<ul>${works.map(work => `<li>${escapeHtml(work)}</li>`).join("")}</ul>` : ""}<p>Ostali podaci ostaju sačuvani. Ukloni označene radove i po potrebi dodaj zamjenu, tako da prijava ima najmanje šest radova.</p><p>Link je privatan, važi do ${escapeHtml(expires)} i može se iskoristiti jednom.</p>` }) });
    if (!result.data?.id) throw new InternalServerErrorException("Mail was not accepted.");
  }

  async sendArtistSubmissionNotification(data: SubmissionMailData) {
    const subject = `Nova prijava umjetnika: ${data.fullName}`;
    const adminUrl = new URL(`/admin/admissions/${encodeURIComponent(data.submissionId)}`, env.siteBaseUrl).toString();
    const text = [
      "Postovani,",
      "",
      `${data.fullName} se prijavio/la za ArtBoard Platformu.`,
      "",
      "Molimo Vas da pregledate prijavu u administratorskom dijelu platforme.",
      `Pregledaj prijavu: ${adminUrl}`,
      "",
      `ID prijave: ${data.submissionId}`,
    ].join("\n");

    const html = renderArtBoardMail({
      siteBaseUrl: env.siteBaseUrl, category: "Prijava umjetnika", title: "NOVA PRIJAVA.",
      intro: `${data.fullName} je poslao/la prijavu za ArtBoard.`,
      action: { label: "Pregledaj prijavu", href: adminUrl },
      body: `<p>Pregledaj podatke i radove, pa odobri prijavu ili zatraži doradu.</p><p>Za pregled je potrebna prijava na administratorski nalog.</p><p><strong>ID prijave:</strong> ${escapeHtml(data.submissionId)}</p>`,
    });

    await this.sendWithLogging({
      mailType: "artist submission notification", senderGroup: "accounts",
      recipients: this.getAdminRecipients(),
      subject,
      text,
      html,
    });
  }

  async sendOpportunitySubmissionNotification(data: OpportunitySubmissionMailData) {
    const adminUrl = `${env.siteBaseUrl.replace(/\/$/, "")}/admin/opportunities/${data.submissionId}`;
    const subject = `Novi oglas za provjeru: ${data.title}`;
    const text = [
      "Primljen je novi oglas za ArtBoard Oglasnu tablu.",
      `Naslov: ${data.title}`,
      `Organizator: ${data.organization}`,
      `Kontakt: ${data.contactEmail}`,
      `Pregled: ${adminUrl}`,
    ].join("\n");
    const html = `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2430">
        <p>Primljen je novi oglas za ArtBoard Oglasnu tablu.</p>
        <p><strong>Naslov:</strong> ${escapeHtml(data.title)}</p>
        <p><strong>Organizator:</strong> ${escapeHtml(data.organization)}</p>
        <p><strong>Kontakt:</strong> ${escapeHtml(data.contactEmail)}</p>
        <p><a href="${escapeHtml(adminUrl)}">Pregledaj oglas u administraciji</a></p>
      </div>
    `;

    await this.sendWithLogging({
      mailType: "opportunity submission notification",
      recipients: this.getAdminRecipients(),
      subject,
      text,
      html,
    });

    await this.sendWithLogging({
      mailType: "opportunity submission confirmation",
      recipients: [data.contactEmail],
      subject: `Primili smo tvoj oglas: ${data.title}`,
      text: `Hvala! Primili smo oglas "${data.title}". ArtBoard tim će ga pregledati i obavijestiti te o odluci.`,
      html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2430"><p>Hvala!</p><p>Primili smo oglas <strong>${escapeHtml(data.title)}</strong>. ArtBoard tim će ga pregledati i obavijestiti te o odluci.</p></div>`,
    });
  }

  async sendOpportunityReviewNotification(data: OpportunityReviewMailData) {
    const decision = data.approved ? "odobren" : "odbijen";
    const notes = data.reviewNotes?.trim();
    const text = [
      `Tvoj oglas "${data.title}" je ${decision}.`,
      notes ? `Napomena ArtBoard tima: ${notes}` : null,
    ].filter(Boolean).join("\n\n");
    const html = `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2430"><p>Tvoj oglas <strong>${escapeHtml(data.title)}</strong> je ${decision}.</p>${notes ? `<p><strong>Napomena ArtBoard tima:</strong> ${escapeHtml(notes)}</p>` : ""}</div>`;

    await this.sendWithLogging({
      mailType: "opportunity review notification",
      recipients: [data.recipientEmail],
      subject: `ArtBoard oglas je ${decision}: ${data.title}`,
      text,
      html,
    });
  }

  async sendArtistAccountSetupEmail(data: ArtistAccountSetupMailData) {
    const subject = "Aktiviraj svoj ArtBoard nalog";
    const text = [
      "Postovani,",
      "",
      `Tvoj profil na ArtBoard Platformi je odobren za ${data.artistName}.`,
      "Izaberi svoju lozinku putem jednokratnog aktivacionog linka:",
      `Email: ${data.email}`,
      `Aktivacija: ${data.activationUrl}`,
      `Link vazi do ${data.expiresAt.toISOString()}.`,
      "",
      "Ako je link istekao, zatrazi novi. Nova poruka opoziva prethodne linkove.",
    ].join("\n");

    const html = renderArtBoardMail({ siteBaseUrl: env.siteBaseUrl, category: "Aktivacija naloga", title: "TVOJ NALOG.",
      intro: `Profil za ${data.artistName} je odobren. Tvoj ArtBoard nalog je spreman za prvi pristup.`,
      action: { label: "Aktiviraj nalog", href: data.activationUrl },
      body: `<p>Izaberi svoju lozinku. Jednokratni link važi do ${escapeHtml(data.expiresAt.toISOString())}.</p><p>Nova aktivaciona poruka opoziva prethodne linkove.</p>` });

    await this.sendWithLogging({
      mailType: "artist account setup", senderGroup: "accounts",
      recipients: [data.email],
      sensitive: true,
      subject,
      text,
      html,
    });
  }

  async sendArtistPasswordResetEmail(data: ArtistPasswordResetMailData) {
    const subject = "Promjena lozinke za ArtBoard nalog";
    const text = [
      `Pozdrav ${data.artistName},`,
      "",
      "Primili smo zahtjev za promjenu lozinke tvog ArtBoard naloga.",
      `Nova lozinka moze se postaviti ovdje: ${data.resetUrl}`,
      "",
      `Link vazi do ${data.expiresAt.toISOString()}.`,
      "Ako nijesi poslao/la ovaj zahtjev, slobodno ignorisi poruku.",
    ].join("\n");

    const html = renderArtBoardMail({ siteBaseUrl: env.siteBaseUrl, category: "Sigurnost naloga", title: "NOVA LOZINKA.",
      intro: `Pozdrav ${data.artistName}, primili smo zahtjev za promjenu lozinke tvog ArtBoard naloga.`,
      action: { label: "Postavi novu lozinku", href: data.resetUrl },
      body: `<p>Link važi 60 minuta. Ako nijesi poslao/la ovaj zahtjev, slobodno ignoriši poruku.</p>` });

    await this.sendWithLogging({
      mailType: "artist password reset", senderGroup: "accounts",
      recipients: [data.email],
      subject,
      text,
      html,
    });
  }

  async sendOpportunityApplicationNotification(data: OpportunityApplicationMailData) {
    const subject = `Prijava na oglas: ${data.opportunityTitle}`;
    const artistEmail = data.artistEmail || "Email nije naveden";

    const text = [
      "Postovani,",
      "",
      `${data.artistName} se prijavio/la na oglas "${data.opportunityTitle}" putem ArtBoard platforme.`,
      data.opportunityOrganization ? `Organizacija: ${data.opportunityOrganization}` : null,
      "",
      `Profil umjetnika: ${data.artistProfileUrl}`,
      `Email umjetnika: ${artistEmail}`,
      data.disciplines.length ? `Discipline: ${data.disciplines.join(", ")}` : null,
      "",
      data.artistBio ? `Biografija:\n${data.artistBio}` : null,
      "",
      data.socialLinks.length
        ? `Drustvene mreze / portfolio linkovi:\n${data.socialLinks.join("\n")}`
        : null,
      data.artworkUrls.length ? `Odabrani radovi:\n${data.artworkUrls.join("\n")}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    const html = `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2430;">
        <p>Postovani,</p>
        <p>
          <strong>${escapeHtml(data.artistName)}</strong> se prijavio/la na oglas
          <strong>${escapeHtml(data.opportunityTitle)}</strong> putem ArtBoard platforme.
        </p>
        ${
          data.opportunityOrganization
            ? `<p><strong>Organizacija:</strong> ${escapeHtml(data.opportunityOrganization)}</p>`
            : ""
        }
        <p><strong>Profil umjetnika:</strong> <a href="${escapeHtml(data.artistProfileUrl)}">${escapeHtml(data.artistProfileUrl)}</a></p>
        <p><strong>Email umjetnika:</strong> ${escapeHtml(artistEmail)}</p>
        ${
          data.disciplines.length
            ? `<p><strong>Discipline:</strong> ${escapeHtml(data.disciplines.join(", "))}</p>`
            : ""
        }
        ${
          data.artistBio
            ? `<p><strong>Biografija:</strong><br>${escapeHtml(data.artistBio).replaceAll("\n", "<br>")}</p>`
            : ""
        }
        ${
          data.socialLinks.length
            ? `<p><strong>Drustvene mreze / portfolio linkovi:</strong><br>${data.socialLinks
                .map((link) => escapeHtml(link))
                .join("<br>")}</p>`
            : ""
        }
        ${
          data.artworkUrls.length
            ? `<p><strong>Odabrani radovi:</strong><br>${data.artworkUrls
                .map((url) => `<a href="${escapeHtml(url)}">${escapeHtml(url)}</a>`)
                .join("<br>")}</p>`
            : ""
        }
      </div>
    `;

    await this.sendWithLogging({
      mailType: "opportunity application",
      recipients: [data.publisherEmail],
      subject,
      text,
      html,
    });
  }

  private async sendWithLogging(input: {
    mailType: string;
    recipients: string[];
    cc?: string[];
    subject: string;
    text: string;
    html: string;
    replyTo?: string;
    idempotencyKey?: string;
    sensitive?: boolean;
    paymentNotice?: boolean;
    senderGroup?: "notifications" | "accounts";
  }) {
    const startedAt = Date.now();
    const mailOperation = safeMailOperation(input.mailType);
    emit('email.started', { mailOperation });
    try {
      this.assertConfigured();
      if ((env.runtimePolicy.vps || env.appEnv === 'production') && (env.emailTestRecipient || env.paymentTestCopyEmail)) {
        throw { code: 'EMAIL_CONFIGURATION' };
      }

      // Overrides remain optional: existing deployments keep their verified
      // default sender until the new domain and each environment are ready.
      const configuredSender = (input.paymentNotice ? env.resendPaymentsFromEmail
        : input.senderGroup === "accounts" ? env.resendAccountsFromEmail
        : env.resendNotificationsFromEmail) ?? env.resendFromEmail!;
      const originalRecipients = Array.from(
        new Set([...input.recipients, ...(input.cc ?? [])]),
      );
      // Payment copies preserve the customer's delivery in the sandbox. Other
      // mail (including passwords/reset links) keeps its existing routing.
      const paymentCopy = input.paymentNotice && env.appEnv !== "production" && env.allsecureSandboxEnabled &&
        env.allsecureApiOrigin === "https://asxgw.paymentsandbox.cloud" ? env.paymentTestCopyEmail : undefined;
      const isTestDelivery = Boolean(env.emailTestRecipient && !paymentCopy);
      const recipients = isTestDelivery ? [env.emailTestRecipient!] : input.recipients;
      const cc = isTestDelivery ? undefined : input.cc;
      const bcc = paymentCopy && !originalRecipients.some(email => email.trim().toLowerCase() === paymentCopy.trim().toLowerCase()) ? [paymentCopy] : undefined;
      const brandedSubject = /\bArtBoard\b/i.test(input.subject) ? input.subject : `ArtBoard — ${input.subject}`;
      const subject = isTestDelivery
        ? `[TEST za: ${originalRecipients.join(", ")}] ${brandedSubject}`
        : brandedSubject;
      const testNoticeText = isTestDelivery
        ? `TEST REZIM: Originalni primaoci: ${originalRecipients.join(", ")}\n\n`
        : "";
      const testNoticeHtml = isTestDelivery
        ? `<p style="padding:10px 12px;border:1px solid #f0b429;background:#fff8db;color:#5f4700;font-family:Arial,sans-serif;"><strong>TEST REZIM</strong><br>Originalni primaoci: ${escapeHtml(originalRecipients.join(", "))}</p>`
        : "";
      const brandedHtml = input.html.includes('data-artboard-mail="13"') ? input.html : renderArtBoardMail({
        siteBaseUrl: env.siteBaseUrl, ...artBoardMailIdentity(input.mailType), body: input.html,
      });
      const brandedText = /\bArtBoard\b/i.test(input.text) ? input.text : `ArtBoard\n\n${input.text}`;

      const response = await this.client!.emails.send({
        from: artBoardSender(configuredSender),
        to: recipients,
        cc,
        ...(bcc ? { bcc } : {}),
        subject,
        text: `${testNoticeText}${brandedText}`,
        html: brandedHtml.replace('<!--ARTBOARD_TEST_NOTICE-->', testNoticeHtml),
        ...(input.replyTo ? { replyTo: input.replyTo } : {}),
      }, input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : undefined);

      // Read only plain own data properties. Never evaluate provider getters,
      // messages, stacks, response bodies, headers, causes or serialization hooks.
      const providerError = ownData(response, 'error');
      if (providerError) {
        throw { code: safeMailFailure(providerError) };
      }
      const id = ownData(ownData(response, 'data'), 'id');
      if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,256}$/.test(id)) throw { code: 'EMAIL_PROVIDER_UNKNOWN' };
      emit('email.accepted', { mailOperation, durationMs: Date.now() - startedAt });
      // Callers only use acceptance + ID. Do not propagate provider headers or
      // arbitrary response/error fields to caller logs or HTTP serialization.
      return { data: { id }, error: null };
    } catch (error) {
      emit('email.failed', { mailOperation, error: { code: safeMailFailure(error) }, durationMs: Date.now() - startedAt });
      throw new InternalServerErrorException(
        "Email could not be accepted. Check email configuration and provider availability.",
      );
    }
  }
}

function ownData(value: unknown, key: string): unknown {
  try {
    if (!value || typeof value !== 'object') return undefined;
    const property = Object.getOwnPropertyDescriptor(value, key);
    if (property && !('value' in property)) throw new Error('Unsupported provider response');
    return property?.value;
  } catch { throw { code: 'EMAIL_PROVIDER_UNKNOWN' }; }
}

function safeMailFailure(error: unknown): string {
  try {
    const known = classifyError(error);
    if (known !== 'UNKNOWN') return known;
    const name = ownData(error, 'name'), status = ownData(error, 'statusCode');
    if (name === 'rate_limit_exceeded' || status === 429) return 'EMAIL_PROVIDER_RATE_LIMIT';
    if (['missing_api_key', 'invalid_api_key', 'restricted_api_key'].includes(name as string) || status === 401 || status === 403) return 'EMAIL_PROVIDER_AUTH';
    if (['validation_error', 'missing_required_field', 'invalid_parameter'].includes(name as string) || status === 400 || status === 422) return 'EMAIL_PROVIDER_VALIDATION';
    if (typeof status === 'number' && status >= 500 && status <= 599) return 'EMAIL_PROVIDER_UNAVAILABLE';
  } catch { /* Malicious proxy/getter never enters diagnostics. */ }
  return 'EMAIL_PROVIDER_UNKNOWN';
}

const mailOperationNames: Record<string, MailOperation> = Object.freeze({
  'Premium billing notice': 'premium_billing', 'payment failure notice': 'payment_failure',
  'generator purchase confirmation': 'generator_confirmation', 'portfolio purchase confirmation': 'portfolio_confirmation',
  'artist deletion acknowledgement': 'deletion_ack', 'artist deletion notification': 'deletion_admin',
  'contact message': 'contact', 'artist submission revision': 'submission_revision',
  'artist submission notification': 'submission_admin', 'opportunity submission notification': 'opportunity_admin',
  'opportunity submission confirmation': 'opportunity_confirmation', 'opportunity review notification': 'opportunity_review',
  'artist account setup': 'account_setup', 'artist password reset': 'password_reset', 'opportunity application': 'opportunity_application',
});
function safeMailOperation(value: string): MailOperation {
  return Object.hasOwn(mailOperationNames, value) ? mailOperationNames[value]! : 'other';
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
