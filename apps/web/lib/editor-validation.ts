export type EditorValidationIssue = { step: string; field: string; message: string };
const validEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value);

export function portfolioCheckoutIssues(project: { artistName: string; email?: string | null; behanceUrl?: string }, invalidBirthDate = false, requireEmail = true): EditorValidationIssue[] {
  const issues: EditorValidationIssue[] = [];
  if (!project.artistName.trim()) issues.push({ step: "profile", field: "Ime i prezime", message: "Unesi ime i prezime za portfolio." });
  if (requireEmail && !project.email?.trim()) issues.push({ step: "profile", field: "E-mail", message: "Unesi e-mail za potvrdu kupovine i preuzimanje PDF-a." });
  else if (project.email && !validEmail(project.email)) issues.push({ step: "profile", field: "E-mail", message: "E-mail adresa nije ispravna. Provjeri unos i ukloni razmake." });
  if (invalidBirthDate) issues.push({ step: "profile", field: "Datum rođenja", message: "Ispravi datum rođenja: DD.MM.GGGG., bez datuma u budućnosti." });
  if (project.behanceUrl?.trim()) {
    try {
      const value = project.behanceUrl.trim(), url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
      if (!/^(www\.)?behance\.net$/i.test(url.hostname) || url.username || url.password || url.port || !/^https?:$/.test(url.protocol) || /\s/.test(value) || url.pathname === "/") throw Error();
    } catch { issues.push({ step: "profile", field: "Behance", message: "Ispravi Behance link: behance.net/korisničko_ime, ili ostavi polje prazno." }); }
  }
  return issues;
}

export function promotionCheckoutIssues(name: string, selectionMessages: string[]): EditorValidationIssue[] {
  const issues: EditorValidationIssue[] = [];
  if (!name.trim()) issues.push({ step: "2", field: "Ime na objavi", message: "Unesi ime na objavi." });
  for (const message of selectionMessages) issues.push({ step: message.startsWith("Izaberi") ? "1" : "0", field: message.includes("naslov") ? "Naslov objave" : message.includes("naziv kolekcije") ? "Naziv kolekcije" : "Radovi", message });
  return issues;
}

export function qrCheckoutIssues(config: { name: string; selectedContacts: string[]; contacts: Record<string, string> }, publicAvailable: boolean): EditorValidationIssue[] {
  const labels: Record<string, string> = { email: "Email", phone: "Telefon", instagram: "Instagram", behance: "Behance", website: "Web sajt" };
  const issues: EditorValidationIssue[] = [];
  if (!config.name.trim()) issues.push({ step: "0", field: "Ime i prezime na kartici", message: "Unesi ime i prezime na kartici." });
  if (!config.selectedContacts.length) issues.push({ step: "0", field: "Kontakt na poleđini", message: "Izaberi najmanje jedan kontakt za poleđinu kartice." });
  for (const key of config.selectedContacts) {
    const value = config.contacts[key]?.trim() || "", field = labels[key] || key;
    if (!value) issues.push({ step: "0", field, message: `Popuni kontakt „${field}” ili ga isključi sa kartice.` });
    else if (key === "email" && !validEmail(value)) issues.push({ step: "0", field, message: "Ispravi e-mail adresu izabranu za poleđinu kartice." });
  }
  if (!publicAvailable) issues.push({ step: "0", field: "QR destinacija", message: "Javni profil nije dostupan. Objavi profil prije generisanja QR kartice." });
  return issues;
}
