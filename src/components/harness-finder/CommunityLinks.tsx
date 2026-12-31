import { useState } from 'react';

export const communityUrl = 'https://community.sunnypilot.ai/c/vehicle-talk/hyundai-kia-genesis/11';
const swapThread = 'https://community.sunnypilot.ai/t/how-to-flip-can-bus-pairs-on-hyundai-kia-genesis-camera-harness/2276';
const media = 'https://cdn-community.sunnypilot.ai/original/2X/';

// The arrow says the link leaves the site.
export function CommunityHelp() {
  return (
    <a className="community-help" href={communityUrl} target="_blank" rel="noopener noreferrer">
      Ask the community
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 19 19 5M6 5h13v13" />
      </svg>
    </a>
  );
}

export function PinSwapLink() {
  return <a className="swap-link" href={swapThread} target="_blank" rel="noopener noreferrer">CAN pin swap</a>;
}

const report = 'https://community.sunnypilot.ai/new-topic?' + new URLSearchParams({
  category_id: '11',
  title: 'HDA2 car with a Hyundai HARNESS plug',
  body: 'Model and year:\nTrim:\nCountry:\nPhoto of the plug and wires:\nDid Hyundai HARNESS need a CAN pin swap?',
});

// Opens a draft on the forum. Nothing is posted until the owner submits it.
export function ReportLink({ letter }: { letter: string }) {
  return (
    <a className="swap-link" href={report.replaceAll('HARNESS', letter)} target="_blank" rel="noopener noreferrer">
      report your car on the forum
    </a>
  );
}

export function PinSwapGuide({ heading = 'For reference, here’s what a pin swap looks like' }: { heading?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <section className="swap-guide" aria-label={heading}>
      <h3>{heading}</h3>
      <p>Unplug the comma adapter before moving any pins. Never modify the car’s factory wiring.</p>
      {failed ? (
        <p role="status">Video unavailable here. <a href={swapThread} target="_blank" rel="noopener noreferrer">Watch it in the community thread</a>.</p>
      ) : (
        <video controls playsInline muted preload="none" width="854" height="480"
          aria-label="How to release a terminal on the comma adapter"
          poster={media + 'a/af5010e4a8ad7be727f7a7cba207f91870c4eff4.jpeg'}
          src={media + '3/34b8ed846d3e3ec17abb6f0fb1bfe868da810d35.mp4'}
          onError={() => setFailed(true)} />
      )}
    </section>
  );
}
