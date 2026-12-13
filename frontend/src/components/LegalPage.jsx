import { ArrowLeft, CircleAlert } from "lucide-react";

const pages = {
  privacy: {
    title: "Privacy Policy",
    intro:
      "This draft explains the intended handling of account and event data. It must be reviewed against the operator's jurisdiction and actual data practices before launch.",
    sections: [
      ["Information collected", "Account details, profile information, booking records, notification preferences, and information submitted with event feedback."],
      ["How information is used", "To operate accounts, manage event registrations, provide requested notifications, prevent abuse, and support customer requests."],
      ["Service providers", "Cloudinary may store profile images and the configured email provider may deliver account and event messages. Add the final provider and retention details before publication."],
      ["Retention and rights", "Define retention periods, data access/deletion procedures, and the privacy contact in accordance with applicable law before launch."],
    ],
  },
  terms: {
    title: "Terms and Conditions",
    intro:
      "This draft is not final legal advice. The operator must add its legal identity, governing law, and event-specific terms before accepting registrations.",
    sections: [
      ["Accounts", "Keep account credentials secure and provide accurate contact information. You are responsible for activity performed through your account."],
      ["Event information", "Event details, capacity, schedules, and availability are managed by authorized administrators and may change."],
      ["Acceptable use", "Do not misuse the service, interfere with other attendees, or submit unlawful or abusive content."],
      ["Operator details", "Insert the legal entity name, jurisdiction, governing law, liability terms, and dispute process before launch."],
    ],
  },
  cancellation: {
    title: "Cancellation and Refund Policy",
    intro:
      "Draft placeholder. Do not rely on this page as a final refund promise; the business must define its cancellation rules and applicable legal obligations.",
    sections: [
      ["Attendee cancellations", "Specify whether bookings can be cancelled, relevant deadlines, and how requests are handled."],
      ["Event changes", "Specify how attendees are notified about cancellations, rescheduling, venue changes, and any available remedies."],
      ["Refund terms", "Define refund eligibility, processing timelines, and contact channels. No payment gateway is currently integrated."],
      ["Final review required", "Have this policy reviewed for the operating jurisdiction and align it with the actual booking and support workflow."],
    ],
  },
  support: {
    title: "Contact and Support",
    intro:
      "Support contact details are not configured yet. Replace the placeholders below before launch.",
    sections: [
      ["Email", "Add a monitored support email address."],
      ["Business address", "Add the operator's public business address if required."],
      ["Response times", "Publish expected support hours and response times."],
      ["Booking assistance", "Include the event name, booking reference, and account email when requesting help. Do not include passwords or payment credentials."],
    ],
  },
};

export default function LegalPage({ page, onBack }) {
  const content = pages[page];
  if (!content) return null;

  return (
    <main className="mx-auto w-full max-w-4xl px-5 py-10 sm:px-8 sm:py-16">
      <button
        className="mb-8 inline-flex items-center gap-2 text-sm font-bold text-slate-500 transition hover:text-[#171738]"
        onClick={onBack}
        type="button"
      >
        <ArrowLeft size={16} />
        Back
      </button>
      <article className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <div
          className="mb-8 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900"
          role="note"
        >
          <CircleAlert className="mt-0.5 shrink-0" size={18} />
          <p className="text-sm font-bold">
            Draft placeholder — complete and review this document before
            publishing or relying on it.
          </p>
        </div>
        <p className="text-xs font-black uppercase tracking-[0.18em] text-[#7c3aed]">
          Gatherly · Draft
        </p>
        <h1 className="mt-3 text-4xl font-black tracking-[-0.06em] text-[#171738]">
          {content.title}
        </h1>
        <p className="mt-4 leading-7 text-slate-600">{content.intro}</p>
        <div className="mt-9 space-y-7">
          {content.sections.map(([heading, text]) => (
            <section key={heading}>
              <h2 className="text-lg font-black text-slate-800">{heading}</h2>
              <p className="mt-2 leading-7 text-slate-600">{text}</p>
            </section>
          ))}
        </div>
      </article>
    </main>
  );
}
