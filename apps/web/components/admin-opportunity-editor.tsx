"use client";

import { useRouter } from "next/navigation";
import type { FormEvent, ReactNode } from "react";
import { useEffect, useRef, useState, useTransition } from "react";
import { Check, X } from "lucide-react";

import {
  createOpportunity,
  deleteOpportunity,
  Opportunity,
  OpportunityApplicationMethod,
  OpportunityMutationPayload,
  OpportunityOrganizerType,
  OpportunitySubmissionStatus,
  OpportunityType,
  updateOpportunity,
} from "@/services/opportunities";

import { OpportunityDetailsFields, initialOpportunityDetails, opportunityDetailsPayload } from "./opportunity-details-fields";
import styles from "./admin-opportunity-editor.module.css";

const opportunityTypes: Array<{ value: OpportunityType; label: string }> = [
  { value: "OPEN_CALL", label: "Open call" },
  { value: "JOB", label: "Posao" },
  { value: "FREELANCE", label: "Honorarni angažman" },
  { value: "RESIDENCY", label: "Rezidencija" },
  { value: "EXHIBITION", label: "Izložba" },
  { value: "COLLABORATION", label: "Saradnja" },
  { value: "GRANT", label: "Grant" },
  { value: "SCHOLARSHIP", label: "Stipendija" },
  { value: "WORKSHOP", label: "Radionica / edukacija" },
  { value: "OTHER", label: "Ostalo" },
];

const organizerTypes: Array<{ value: OpportunityOrganizerType; label: string }> = [
  { value: "INDIVIDUAL", label: "Fizičko lice" },
  { value: "INFORMAL_GROUP", label: "Neformalna grupa" },
  { value: "NGO", label: "NVO / udruženje" },
  { value: "ENTREPRENEUR", label: "Preduzetnik" },
  { value: "COMPANY", label: "Kompanija" },
  { value: "INSTITUTION", label: "Institucija" },
  { value: "EDUCATIONAL_INSTITUTION", label: "Obrazovna ustanova" },
];

type AdminOpportunityEditorProps = {
  initialOpportunity?: Opportunity;
};

/**
 * Shared admin editor for opportunities.
 *
 * New and edit screens use the same component so field behavior stays
 * consistent. The API still decides final validation and slug uniqueness.
 */
export function AdminOpportunityEditor({ initialOpportunity }: AdminOpportunityEditorProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [persisted, setPersisted] = useState(initialOpportunity);
  const inFlight = useRef(false), feedback = useRef<HTMLDivElement>(null);
  useEffect(() => { if (error) { feedback.current?.focus(); feedback.current?.scrollIntoView({ block: "center", behavior: "smooth" }); } }, [error]);

  const [details, setDetails] = useState(() => initialOpportunityDetails(initialOpportunity));
  const [title, setTitle] = useState(initialOpportunity?.title ?? "");
  const [slug, setSlug] = useState(initialOpportunity?.slug ?? "");
  const [type, setType] = useState<OpportunityType>(initialOpportunity?.type ?? "OPEN_CALL");
  const [organization, setOrganization] = useState(initialOpportunity?.organization ?? "");
  const [location, setLocation] = useState(initialOpportunity?.location ?? "");
  const [summary, setSummary] = useState(initialOpportunity?.summary ?? "");
  const [description, setDescription] = useState(initialOpportunity?.description ?? "");
  const [applyUrl, setApplyUrl] = useState(initialOpportunity?.applyUrl ?? "");
  const [contactEmail, setContactEmail] = useState(initialOpportunity?.contactEmail ?? "");
  const [deadlineAt, setDeadlineAt] = useState(toDateInputValue(initialOpportunity?.deadlineAt));
  const [conditions, setConditions] = useState(initialOpportunity?.conditions ?? "");
  const [compensation, setCompensation] = useState(initialOpportunity?.compensation ?? "");
  const [countryCode, setCountryCode] = useState(initialOpportunity?.countryCode ?? "");
  const [city, setCity] = useState(initialOpportunity?.city ?? "");
  const [isOpenEnded, setIsOpenEnded] = useState(initialOpportunity?.isOpenEnded ?? false);
  const [applicationMethod, setApplicationMethod] = useState<OpportunityApplicationMethod | "">(initialOpportunity?.applicationMethod ?? "");
  const [applyEmail, setApplyEmail] = useState(initialOpportunity?.applyEmail ?? "");
  const [additionalInformation, setAdditionalInformation] = useState(initialOpportunity?.additionalInformation ?? "");
  const [organizerType, setOrganizerType] = useState<OpportunityOrganizerType | "">(initialOpportunity?.organizerType ?? "");
  const [submissionStatus, setSubmissionStatus] = useState<OpportunitySubmissionStatus>(initialOpportunity?.submissionStatus ?? "APPROVED");
  const [reviewNotes, setReviewNotes] = useState(initialOpportunity?.reviewNotes ?? "");
  const [isPaid, setIsPaid] = useState(initialOpportunity?.isPaid ?? false);
  const [isFeatured, setIsFeatured] = useState(initialOpportunity?.isFeatured ?? false);
  const [isArchived, setIsArchived] = useState(initialOpportunity?.isArchived ?? false);
  const [isDraft, setIsDraft] = useState(initialOpportunity?.isDraft ?? false);

  function buildPayload(decision?: OpportunitySubmissionStatus): OpportunityMutationPayload {
    return {
      ...opportunityDetailsPayload(details),
      title,
      slug,
      type,
      organization,
      location,
      summary,
      description,
      applyUrl,
      contactEmail,
      deadlineAt: isOpenEnded ? null : deadlineAt || null,
      conditions,
      compensation,
      countryCode,
      city,
      isOpenEnded,
      applicationMethod: applicationMethod || undefined,
      applyEmail,
      additionalInformation,
      organizerType: organizerType || undefined,
      submissionStatus: decision ?? submissionStatus,
      reviewNotes,
      isPaid,
      isFeatured,
      isArchived: decision === "APPROVED" ? false : isArchived,
      isDraft: decision ? decision !== "APPROVED" : isDraft,
    };
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const requested = submitter?.getAttribute("data-decision");
    const decision = requested === "APPROVED" || requested === "REJECTED" ? requested : undefined;
    setError(null);
    setMessage(null);
    if (!title.trim() || !description.trim()) { setError("Unesi naslov i detaljan opis oglasa."); return; }
    if (decision !== "REJECTED" && !isOpenEnded && !deadlineAt) { setError("Unesi rok za prijavu ili uključi „Otvoreno do popunjavanja”."); return; }
    inFlight.current = true;

    startTransition(async () => {
      try {
        const savedOpportunity = initialOpportunity
          ? await updateOpportunity(initialOpportunity.id, buildPayload(decision))
          : await createOpportunity(buildPayload(decision));

        setSubmissionStatus(savedOpportunity.submissionStatus);
        setPersisted(savedOpportunity);
        setIsDraft(savedOpportunity.isDraft);
        setIsArchived(savedOpportunity.isArchived);
        const published = savedOpportunity.submissionStatus === "APPROVED" && !savedOpportunity.isDraft && !savedOpportunity.isArchived;
        setMessage((published ? "Oglas je odobren i objavljen na javnoj stranici." : savedOpportunity.submissionStatus === "REJECTED" ? "Prijava je odbijena. Oglas nije javno vidljiv." : "Izmjene oglasa su sačuvane.")
          + (savedOpportunity.reviewNotificationSent === false ? " Email obavještenje nije poslato; odluka je sačuvana." : savedOpportunity.reviewNotificationSent === true ? " Email obavještenje je poslato organizatoru." : ""));
        router.refresh();

        if (!initialOpportunity) {
          router.push(`/admin/opportunities/${savedOpportunity.id}`);
        }
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : "Oglas nije sačuvan.");
      } finally { inFlight.current = false; }
    });
  }

  function handleDelete() {
    if (!initialOpportunity || inFlight.current) {
      return;
    }

    const confirmed = window.confirm("Da li sigurno zelis da obrises ovaj oglas?");

    if (!confirmed) {
      return;
    }

    setError(null);
    setMessage(null);
    inFlight.current = true;

    startTransition(async () => {
      try {
        await deleteOpportunity(initialOpportunity.id);
        router.push("/admin/opportunities");
        router.refresh();
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : "Oglas nije obrisan.");
      } finally { inFlight.current = false; }
    });
  }

  return (
    <form className={styles.editor} onSubmit={handleSubmit} aria-busy={isPending}>
      {(message || error) && (
        <div
          ref={feedback}
          role={error ? "alert" : "status"}
          tabIndex={-1}
          className={`rounded-[20px] border px-5 py-4 text-[15px] font-medium ${
            error
              ? "border-[#ffd0d7] bg-[#fff6f7] text-[#b10f28]"
              : "border-[#c9eed6] bg-[#f2fff6] text-[#14753a]"
          }`}
        >
          {error || message}
        </div>
      )}

      {persisted ? <div className={styles.summary}>
        <span className={styles.status}>{persisted.submissionStatus === "PENDING" ? "Čeka provjeru" : persisted.submissionStatus === "APPROVED" ? "Odobreno" : "Odbijeno"}</span>
        <p>{persisted.submissionStatus === "APPROVED" && !persisted.isDraft && !persisted.isArchived ? "Oglas je javno objavljen." : "Oglas trenutno nije javno vidljiv. Dugme „Odobri i objavi” čuva izmjene i objavljuje ga."}</p>
      </div> : null}

      <section className="rounded-[28px] border border-[#dde4ef] bg-white/95 p-6 shadow-[0_16px_44px_rgba(31,46,86,0.05)]">
        <p className="text-[13px] font-bold uppercase tracking-[0.24em] text-[#7f8794]">
          Osnovni podaci
        </p>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <Field label="Naslov *">
            <input
              className={inputClassName}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Npr. Konkurs za mlade umjetnike"
              required
              type="text"
              value={title}
            />
          </Field>
          <Field label="Slug">
            <input
              className={inputClassName}
              onChange={(event) => setSlug(event.target.value)}
              placeholder="Ako ostane prazno, generise se automatski"
              type="text"
              value={slug}
            />
          </Field>
          <Field label="Tip">
            <select
              className={inputClassName}
              onChange={(event) => setType(event.target.value as OpportunityType)}
              value={type}
            >
              {opportunityTypes.map((opportunityType) => (
                <option key={opportunityType.value} value={opportunityType.value}>
                  {opportunityType.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Rok za prijavu">
            <input
              className={inputClassName}
              onChange={(event) => setDeadlineAt(event.target.value)}
              type="date"
              disabled={isOpenEnded}
              value={deadlineAt}
            />
          </Field>
          <Field label="Organizacija">
            <input
              className={inputClassName}
              onChange={(event) => setOrganization(event.target.value)}
              type="text"
              value={organization}
            />
          </Field>
          <Field label="Lokacija">
            <input
              className={inputClassName}
              onChange={(event) => setLocation(event.target.value)}
              type="text"
              value={location}
            />
          </Field>
          <Field label="Država (kod)">
            <input className={inputClassName} onChange={(event) => setCountryCode(event.target.value)} type="text" value={countryCode} />
          </Field>
          <Field label="Grad">
            <input className={inputClassName} onChange={(event) => setCity(event.target.value)} type="text" value={city} />
          </Field>
          <Field label="Tip organizatora">
            <select className={inputClassName} onChange={(event) => setOrganizerType(event.target.value as OpportunityOrganizerType | "")} value={organizerType}>
              <option value="">Nije navedeno</option>
              {organizerTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </Field>
          <Field label="Način prijave">
            <select className={inputClassName} onChange={(event) => setApplicationMethod(event.target.value as OpportunityApplicationMethod | "")} value={applicationMethod}>
              <option value="">Nije navedeno</option>
              <option value="EMAIL">E-mail</option>
              <option value="LINK">Link</option>
            </select>
          </Field>
          <Field label="Link za prijavu">
            <input
              className={inputClassName}
              onChange={(event) => setApplyUrl(event.target.value)}
              placeholder="https://..."
              type="url"
              value={applyUrl}
            />
          </Field>
          <Field label="E-mail za prijavu">
            <input className={inputClassName} onChange={(event) => setApplyEmail(event.target.value)} type="email" value={applyEmail} />
          </Field>
          <Field label="Kontakt email">
            <input
              className={inputClassName}
              onChange={(event) => setContactEmail(event.target.value)}
              type="email"
              value={contactEmail}
            />
          </Field>
          <Toggle label="Otvoreno do popunjavanja" value={isOpenEnded} onChange={setIsOpenEnded} />
        </div>
        {initialOpportunity?.coverImageUrl ? (
          <div className="mt-5 overflow-hidden rounded-[20px] border border-[#dde4ef] bg-[#f8fbff]">
            <img alt="Naslovna slika oglasa" className="max-h-[360px] w-full object-contain" src={initialOpportunity.coverImageUrl} />
          </div>
        ) : null}
      </section>

      <section className="rounded-[28px] border border-[#dde4ef] bg-white/95 p-6 shadow-[0_16px_44px_rgba(31,46,86,0.05)]">
        <p className="text-[13px] font-bold uppercase tracking-[0.24em] text-[#7f8794]">
          Sadržaj
        </p>
        <div className="mt-5 grid gap-5">
          <Field label="Kratak opis">
            <textarea
              className={`${inputClassName} min-h-[96px] rounded-[24px] py-4`}
              onChange={(event) => setSummary(event.target.value)}
              placeholder="Jedna do dvije recenice za karticu oglasa."
              value={summary}
            />
          </Field>
          <Field label="Detaljan opis *">
            <textarea
              className={`${inputClassName} min-h-[220px] rounded-[24px] py-4`}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Uslovi, rokovi, kome je namijenjeno, kako se prijavljuje..."
              required
              value={description}
            />
          </Field>
          <Field label="Uslovi i kriterijumi">
            <textarea className={`${inputClassName} min-h-[160px] rounded-[24px] py-4`} onChange={(event) => setConditions(event.target.value)} value={conditions} />
          </Field>
          <Field label="Naknada / honorar">
            <input className={inputClassName} onChange={(event) => setCompensation(event.target.value)} value={compensation} />
          </Field>
          <OpportunityDetailsFields value={details} onChange={setDetails} />
          <Field label="Dodatne informacije">
            <textarea className={`${inputClassName} min-h-[130px] rounded-[24px] py-4`} onChange={(event) => setAdditionalInformation(event.target.value)} value={additionalInformation} />
          </Field>
        </div>
      </section>

      <section className="rounded-[28px] border border-[#dde4ef] bg-white/95 p-6 shadow-[0_16px_44px_rgba(31,46,86,0.05)]">
        <p className="text-[13px] font-bold uppercase tracking-[0.24em] text-[#7f8794]">
          Status
        </p>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <Field label="Status prijave">
            <select className={inputClassName} onChange={(event) => {
              const nextStatus = event.target.value as OpportunitySubmissionStatus;
              setSubmissionStatus(nextStatus);
              setIsDraft(nextStatus !== "APPROVED");
            }} value={submissionStatus}>
              <option value="PENDING">Čeka provjeru</option>
              <option value="APPROVED">Odobreno</option>
              <option value="REJECTED">Odbijeno</option>
            </select>
          </Field>
          <Field label="Napomena administratora">
            <textarea className={`${inputClassName} min-h-[96px] rounded-[20px] py-3`} onChange={(event) => setReviewNotes(event.target.value)} value={reviewNotes} />
          </Field>
        </div>
        {initialOpportunity?.consentAcceptedAt ? (
          <p className="mt-4 text-[14px] text-[#5f6772]">
            Uslovi i politika privatnosti prihvaćeni: {new Intl.DateTimeFormat("sr-Latn-ME", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Podgorica" }).format(new Date(initialOpportunity.consentAcceptedAt))}
          </p>
        ) : null}
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Toggle label="Plaćeno" value={isPaid} onChange={setIsPaid} />
          <Toggle label="Istaknuto" value={isFeatured} onChange={setIsFeatured} />
          <Toggle label="Arhivirano" value={isArchived} onChange={setIsArchived} />
          <Toggle label="Sačuvaj kao nacrt" value={isDraft} onChange={setIsDraft} />
        </div>
      </section>

      <div className={styles.actions}>
        {initialOpportunity ? (
          <button
            className={styles.danger}
            disabled={isPending}
            onClick={handleDelete}
            type="button"
          >
            Obriši oglas
          </button>
        ) : (
          <span />
        )}
        <div className={styles.decisions}>
        {initialOpportunity && submissionStatus !== "REJECTED" ? <button className={styles.secondary} disabled={isPending} type="submit" data-decision="REJECTED"><X size={15} aria-hidden="true"/>Odbij prijavu</button> : null}
        <button
          className={styles.secondary}
          disabled={isPending}
          type="submit"
        >
          {isPending ? "Čuvam…" : "Sačuvaj izmjene"}
        </button>
        {(!persisted || persisted.submissionStatus !== "APPROVED" || persisted.isDraft || persisted.isArchived) ? <button className={styles.primary} disabled={isPending} type="submit" data-decision="APPROVED"><Check size={16} aria-hidden="true"/>Odobri i objavi</button> : null}
        </div>
      </div>
    </form>
  );
}

function Field({ children, label }: { children: ReactNode; label: string }) {
  return (
    <label className="grid gap-2 text-[14px] font-semibold text-[#4f5762]">
      {label}
      {children}
    </label>
  );
}

function Toggle({
  label,
  onChange,
  value,
}: {
  label: string;
  onChange: (value: boolean) => void;
  value: boolean;
}) {
  return (
    <button
      role="switch"
      aria-label={label}
      aria-checked={value}
      className={`flex h-14 items-center justify-between rounded-[18px] border px-4 text-left text-[15px] font-bold transition ${
        value
          ? "border-[#282a2f] bg-[#eceef3] text-[#282a2f]"
          : "border-[#d7dee9] bg-[#f8fbff] text-[#4f5762]"
      }`}
      onClick={() => onChange(!value)}
      type="button"
    >
      <span>{label}</span>
      <span className="text-[13px]">{value ? "Da" : "Ne"}</span>
    </button>
  );
}

function toDateInputValue(value: string | null | undefined) {
  return value ? value.slice(0, 10) : "";
}

const inputClassName =
  "min-h-12 w-full rounded-full border border-[#d7dee9] bg-white px-5 text-[16px] text-[#2f3138] outline-none transition placeholder:text-[#9aa4b2] focus:border-[#182fc7]";
