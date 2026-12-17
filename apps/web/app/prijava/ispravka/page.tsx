import type { Metadata } from "next";
import { SubmissionRevisionForm } from "@/components/submission-revision-form";
export const metadata: Metadata = {title:"Ispravka prijave | ArtBoard",robots:{index:false,follow:false},referrer:"no-referrer"};
export default function SubmissionCorrectionPage(){return <SubmissionRevisionForm/>}
