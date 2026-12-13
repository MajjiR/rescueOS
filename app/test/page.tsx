import Ribbon from '@/components/landing/Ribbon';
import RadioScene from '@/components/landing/RadioScene';
import '../landing.css';
import '@/components/landing/radio-scene.css';

export const metadata = { title: 'Test · hero radio scene' };

// Preview page for the hero animation before it goes on the landing page.
export default function Test() {
  return (
    <div className="lp">
      <section className="lp-hero" style={{ paddingBottom: 80 }}>
        <p className="lp-eyebrow">Test page · hero animation</p>
        <h1 className="lp-h1"><span>Your teams talk.</span> <em>VoiceLink OS listens.</em></h1>
        <p className="lp-sub">Anyone on the ground speaks in their own language. VoiceLink OS turns it into a task, the organiser approves, and the agent makes the call and confirms it on the dashboard.</p>
        <RadioScene />
        <Ribbon />
      </section>
    </div>
  );
}
