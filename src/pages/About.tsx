import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Copy,
  Droplets,
  Dumbbell,
  Flame,
  ListChecks,
  LockKeyhole,
  Mail,
} from "lucide-react";
import type { PageAPI } from "../lib/pageTypes";
import { EMAIL_CONTACT, MAKER, SOCIAL_CONTACTS } from "../data/about";
import { BrandGlyph } from "../components/BrandGlyph";
import { EXERCISES } from "../data/exercises";
import { FOODS } from "../data/foods";

/** What FORM does, in the order a day uses it. Numbers come from the real data. */
const DESK_ROWS = [
  {
    term: "Fuel",
    icon: Flame,
    text: `Calorie and macro targets worked out from your body, goal and activity, with a library of ${FOODS.length} everyday foods that counts toward them.`,
  },
  {
    term: "Water",
    icon: Droplets,
    text: "A daily hydration goal sized to your body and training day, logged a glass at a time.",
  },
  {
    term: "Training",
    icon: Dumbbell,
    text: `${EXERCISES.length} exercises, each with a real reference photo and an anatomy plate that marks the worked muscles in red and yellow.`,
  },
  {
    term: "Plans",
    icon: ListChecks,
    text: "Custom session + split: pick push / pull / legs, upper / lower, full body + intervals or your own days; every day keeps its own exercises, you choose which weekdays you train and which you rest, and the card recommends today's session — or a rest day.",
  },
];

export function About({ notify }: PageAPI) {
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    };
  }, []);

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(EMAIL_CONTACT.handle);
      setCopied(true);
      notify("Email address copied.");
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notify("Couldn't copy automatically — select the address and copy it.", "warn");
    }
  };

  // Let a long email address wrap cleanly after the name part on narrow phones.
  const at = EMAIL_CONTACT.handle.indexOf("@");
  const emailAddress =
    at > 0 ? (
      <>
        {EMAIL_CONTACT.handle.slice(0, at)}
        <wbr />
        {EMAIL_CONTACT.handle.slice(at)}
      </>
    ) : (
      EMAIL_CONTACT.handle
    );

  return (
    <div className="page about-page">
      <header className="page-head">
        <div>
          <p className="kicker">About · FORM</p>
          <h1>
            The desk and its maker.
            <span className="page-head__sub">Who builds FORM, how to reach out, and what it does for your day.</span>
          </h1>
        </div>
      </header>

      <section className="about-maker" aria-labelledby="about-maker-name">
        <div className="about-maker__copy">
          <p className="kicker">The maker</p>
          <h2 className="about-maker__name" id="about-maker-name">
            {MAKER.name}
            <span aria-hidden="true">.</span>
          </h2>
          <p className="about-maker__note">{MAKER.note}</p>
          <div className="about-maker__actions">
            <a className="btn btn--primary" href={EMAIL_CONTACT.href}>
              <Mail size={17} aria-hidden="true" /> Email me
            </a>
            <span className="about-maker__alt">Instagram and YouTube are just below.</span>
          </div>
        </div>
        <aside className="about-maker__card" aria-label={`How ${MAKER.name} makes FORM`}>
          <span className="about-maker__stamp" aria-hidden="true">
            {MAKER.initials}
          </span>
          <ul className="about-maker__ticks">
            {MAKER.ticks.map((tick) => (
              <li key={tick}>
                <Check size={14} aria-hidden="true" />
                {tick}
              </li>
            ))}
          </ul>
        </aside>
      </section>

      <section className="about-contact" id="contact" aria-labelledby="about-contact-title">
        <div className="section-head">
          <div>
            <p className="kicker">Contact</p>
            <h2 id="about-contact-title">Say hello.</h2>
            <p>Questions, feedback or a bug to report — any of these reaches me directly.</p>
          </div>
        </div>

        <div className="about-contact__grid">
          {SOCIAL_CONTACTS.map((channel) => (
            <a
              key={channel.id}
              className={`about-link about-link--${channel.id}`}
              href={channel.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${channel.label}: ${channel.handle} (opens in a new tab)`}
            >
              <span className="about-link__top">
                <span className="about-link__tile">
                  <BrandGlyph kind={channel.id} />
                </span>
                <span className="about-link__label">{channel.label}</span>
                <span className="about-link__arrow" aria-hidden="true">
                  <ArrowUpRight size={17} />
                </span>
              </span>
              <strong className="about-link__handle">{channel.handle}</strong>
              <span className="about-link__note">{channel.note}</span>
            </a>
          ))}
        </div>

        <div className="about-mail">
          <span className="about-link__tile">
            <BrandGlyph kind="email" />
          </span>
          <div className="about-mail__copy">
            <span className="about-link__label">{EMAIL_CONTACT.label}</span>
            <a className="about-mail__address" href={EMAIL_CONTACT.href}>
              {emailAddress}
            </a>
            <span className="about-link__note">{EMAIL_CONTACT.note}</span>
          </div>
          <div className="about-mail__actions">
            <button type="button" className="btn btn--ghost" onClick={copyEmail}>
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
              {copied ? "Copied" : "Copy address"}
            </button>
            <a className="btn btn--ink" href={EMAIL_CONTACT.href}>
              Write to me <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      <section className="about-desk" aria-labelledby="about-desk-title">
        <div className="section-head">
          <div>
            <p className="kicker">What FORM does</p>
            <h2 id="about-desk-title">One desk for the whole routine.</h2>
            <p>FORM keeps the numbers that move the needle in the same place, so you don't have to stitch five apps together.</p>
          </div>
        </div>
        <dl className="about-ledger">
          {DESK_ROWS.map(({ term, icon: Icon, text }) => (
            <div className="about-ledger__row" key={term}>
              <dt>
                <span aria-hidden="true">
                  <Icon size={17} />
                </span>
                {term}
              </dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="about-privacy">
        <LockKeyhole size={15} aria-hidden="true" />
        <span>
          <strong>Sign-in is optional.</strong> Clerk handles it with Google, Apple or Microsoft, or your email,
          phone number or username. Signed out, your profile and logs stay in this browser on this device and are
          never uploaded. When you sign in, FORM backs up your profile and logs under your email address in the
          site owner&rsquo;s private GitHub repository, so signing in on a new device brings everything back.
          You can change your email, username, phone number or password — or delete your account — from Profile.
        </span>
      </p>
    </div>
  );
}
