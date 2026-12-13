import VoiceMark from '@/components/VoiceMark';

// Shown by Next.js while any route below loads.
export default function Loading() {
  return (
    <div className="vm-screen" role="status" aria-live="polite">
      <VoiceMark size={56} variant="loader" label="Loading" />
      <p>Listening</p>
    </div>
  );
}
