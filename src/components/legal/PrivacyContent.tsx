// Single source of truth for the privacy copy, rendered on the public
// /privacy page and linked from registration, the same pattern
// TermsContent.tsx already uses for the terms/refund policy.
//
// Written to describe what this app actually does, not a generic template:
// every claim below should stay true to the real data model (prisma/schema.prisma)
// and the real third parties actually wired up in src/lib (Resend, Cloudflare
// R2, Neon, Google's Gemini API, GlitchTip). If a new integration starts
// collecting or sending user data somewhere new, this page needs updating in
// the same change. The assistant.ts system prompt has its own condensed
// summary of this page that needs to stay in sync too, since Atom quotes it.
//
// This pass specifically checked (and confirmed real, not hypothetical)
// against the app's actual code rather than assumed: Atom's Gemini calls
// include the visitor's name/curriculum status/credit balance when signed
// in, not just the raw message; the public class-registration form collects
// full name/email/phone with zero privacy disclosure before this pass; Atom
// conversations persist for signed-in visitors until an admin clears them;
// escalating to a person stores the full chat transcript for admins to
// read; and the group plan form tells a signed-in person
// whether an email they type has an account that can join. Account deletion now actually deletes
// the stored avatar file, not just the database row pointing at it: a real
// gap this pass fixed in the code, not just in what this page claims.
export const PRIVACY_LAST_UPDATED = "December 11, 2026";

function PrivacySection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-ink/10 pb-8 last:border-b-0 last:pb-0">
      <h2 className="text-title font-semibold text-slate-50">{title}</h2>
      <div className="mt-3 space-y-3 text-small leading-relaxed text-slate-400">{children}</div>
    </div>
  );
}

export function PrivacyContent() {
  return (
    <div className="space-y-8">
      <PrivacySection title="What we collect">
        <p>
          What you give us directly: your name, email, and password when you register; your
          profile photo, instrument, skill level, and goals if you fill those in; messages you
          send to the studio through the app; private notes you write on a scale&apos;s lesson
          page (visible only to you, deleted with your account); and, when you pay by Zelle, the sender name
          and reference code you type in so we can match your transfer. If you use the class
          registration form before creating an account, that&apos;s your name, email, phone number,
          instrument, skill level, and anything you add in the notes field.
        </p>
        <p>
          What the app generates from your use of it: your class bookings, credit balance,
          practice/streak activity, quiz results, and notification preferences. We also keep a short list of
          the browsers and devices you are signed in on (for example &quot;Safari on iPhone&quot;), when each last signed in, and
          a rough place (city, region and country) that our hosting network works out for the request. This list does
          not include your IP address. You can see it under Settings, and signing out of your other devices clears it. Separately, to
          stop abuse we briefly keep a record that a request came from an internet address, only for as long as the short limit on
          sign-ups, forms and chat lasts.
        </p>
        <p>
          If you add a phone number, we keep it so we can match your payments and reach you. It is not shared with anyone else.
          If you connect Discord, we keep your Discord user ID and name so we can add you to your private class call, and we
          remove you from our server if you disconnect or delete your account. If you email the studio, the message and your
          address are saved with our support conversations. For payments, your bank emails us a notice of a transfer
          (the sender name, the amount and the note you typed); we read those only to match them to your payment.
        </p>
        <p>
          If you sign in with Google, Google tells us your email address (and that it is verified), your name, your
          Google account number and your profile picture. We use the email to find or make your account, the name for a
          new account, and the picture as your photo if you have not uploaded one (we keep our own copy at a small size
          and do not link to Google afterwards). We ask for nothing else, never see your Google password, and keep no
          access to your Google account.
        </p>
        <p>
          What Atom (our AI assistant) collects: the chat window itself always opens fresh, whether
          or not you&apos;re signed in. But if you are signed in, what you asked Atom is still saved to
          your account behind the scenes (readable anytime under Settings → Privacy &amp; Data) for
          30 days, then automatically deleted. If you&apos;re not signed in, nothing you say to Atom is
          stored on our servers at all; the conversation lives only in your browser and disappears
          the moment you reload. Either way, if you ask Atom to connect you with a real person,
          that handoff saves your contact info (name and email, or just your account if you&apos;re
          signed in) and the full conversation so an admin can read it and reply. If you rate one
          of Atom&apos;s replies (thumbs up or down), we keep that reply&apos;s text and your rating.
        </p>
      </PrivacySection>

      <PrivacySection title="What we don't collect">
        <p>
          We never see or store your bank account or card numbers. Zelle payments move directly
          between your account and ours; the reference code you submit is just how we confirm which
          transfer was yours. We also don&apos;t run ad-tracking pixels or sell any of your data to
          anyone, ever, including to Google, whose AI we use to power Atom (more on that below).
        </p>
      </PrivacySection>

      <PrivacySection title="Who else sees it">
        <p>
          A handful of vendors process data on our behalf, strictly to run the app: Resend sends
          the emails the app triggers (verification codes, notifications), Cloudflare stores
          uploaded avatars and lesson video/PDF files, Neon hosts the database, Netlify hosts the
          app itself, Cloudflare Turnstile runs the human check on the sign-up and class forms (it sees your browser and
          network address to tell people from bots), Mailgun receives the emails people send to the studio address, Discord runs the live class calls,
          and, only if text confirmation is switched on, Plivo texts a one-time code to your phone. If you
          turn on phone reminders, your browser&apos;s own push service (Apple, Google or Mozilla, depending on your browser)
          carries them to your device; it receives the reminder and an address for your browser, nothing else. GlitchTip, our error-monitoring service, receives error reports when something breaks so we can fix it.
          Google&apos;s Gemini API is what actually generates Atom&apos;s replies: whatever you type to
          Atom is sent to Google to produce an answer, along with a few facts about your account
          (your name, whether you have curriculum access, how many classes are on your account) so the reply can be
          personalized. How Google itself retains or uses that data beyond generating the reply is
          governed by Google&apos;s own API terms, not something we control past choosing to use
          their service. None of these vendors are permitted to use your data for their own
          purposes.
        </p>
        <p>
          Other students can see what you&apos;d expect from a social feature: your profile (name,
          username, photo) if you add each other as friends, and a nudge to practice if a friend sends you one (fixed wording, never anything they type).
          If someone invites you to a group plan, typing your email into that form tells
          them whether that address has an account that can join (never your name or anything else about it). That check
          requires them to already be signed in and is rate-limited, specifically so it can&apos;t be used to mass-probe
          addresses. Nobody is put on a group plan or linked as your parent until you say yes, and you are told when they ask.
          A parent you accept can see your progress, practice and classes and manage your schedule. Admins can see registration, payment, and booking details needed to run
          classes and verify payments, plus the contents of any conversation you escalate to a
          real person through Atom.
        </p>
      </PrivacySection>

      <PrivacySection title="Cookies">
        <p>
          We only set cookies the app needs to work, and none of them track you or are shared with anyone. There is no
          cookie banner because there is nothing to opt in to: no analytics, advertising or tracking tool runs in the app.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            The sign-in cookies (from NextAuth): the session cookie that keeps you signed in, a security token for the sign-in
            form, and the page to return to after signing in. Signing in with Google also sets short-lived cookies that keep
            that sign-in safe while it finishes.
          </li>
          <li>
            <span className="font-medium text-slate-50">bnp-sv-proof</span>: for two minutes after you change your password or
            sign out your other devices, it lets this browser stay signed in.
          </li>
          <li>
            <span className="font-medium text-slate-50">bnp_discord_state</span>: for ten minutes while you connect Discord, it
            checks that the answer coming back from Discord is the one you started.
          </li>
          <li>
            <span className="font-medium text-slate-50">bnp-scales-view</span>: remembers whether you see your scales as a grid
            or a list, for up to a year on that device. It holds only that choice.
          </li>
        </ul>
        <p>
          The app also keeps a few settings in your browser&apos;s own storage (such as your theme, which reminders you have
          already seen and a sign-up form you have not finished). They stay on your device and are never sent to us as cookies.
        </p>
      </PrivacySection>

      <PrivacySection title="How long we keep it">
        <p>
          Your account, purchase and credit history, and everything else covered above stays for
          as long as your account exists. Nothing about it is automatically deleted just because
          you stop using the app. See the next section if you&apos;d like it removed sooner. When you delete your
          account it is removed from the live app straight away. A nightly encrypted backup of our database is kept
          for 35 days, so a deleted account can remain in those backups until the last one that held it is replaced, and is not restored
          unless we have to recover the whole database.
        </p>
        <p>
          Your ordinary back-and-forth with Atom is the one exception: it&apos;s automatically deleted
          30 days after it&apos;s saved, no request needed. Anonymous (not signed-in) visitors&apos; chats
          are never written to our servers in the first place, so there&apos;s nothing to retain for
          them at all. This doesn&apos;t apply to a conversation you&apos;ve escalated to a real person:
          that becomes a support record like any other, kept the same way the rest of your account
          is.
        </p>
      </PrivacySection>

      <PrivacySection title="Your choices">
        <p>
          Update your name, photo, learning preferences, and notification settings anytime from
          Settings, and see your own Atom conversation history (until it ages out on its own)
          under Settings → Privacy &amp; Data. From the same place you can download a copy of your data, and
          delete your account yourself (it asks for your password and an emailed code, and cannot be undone). To correct
          something, or if you would like help, message us directly through the app.
        </p>
        <p>
          Every email you can switch off has an Unsubscribe link at the bottom (and a button in most mail apps) that turns it
          off in one step, with no sign-in. Sign-in codes and security alerts are always sent, because they protect your account.
        </p>
        <p>
          If you live in the EU, the UK or California, you have the legal rights to access, correct, delete and
          take a copy of your personal data, and to object to how we use it. The tools above cover most of that, and anything else
          you ask for through a message to us is answered within 30 days.
        </p>
      </PrivacySection>

      <PrivacySection title="Changes">
        <p>
          If what we collect or who we share it with changes, we&apos;ll update this page and the
          date at the top. Material changes get an announcement too, the same way policy or
          pricing changes do.
        </p>
      </PrivacySection>

      <PrivacySection title="Questions">
        <p>Message us directly through the app and we&apos;ll answer honestly, not with fine print.</p>
      </PrivacySection>
    </div>
  );
}
