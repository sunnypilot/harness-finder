import { useState } from 'react';
import Disclosure from './Disclosure';
import ImageLightbox from './ImageLightbox';
import { radioProps } from './SelectionGrid';

interface Photo {
  image: string;
  car: string;
  name: string;
  alt: string;
  credit: string;
  source: string;
  /** Positions are percentages of the photo. Boxes are left, top, width and height. */
  marks: { label: string; box: [number, number, number, number]; side: 'left' | 'right' | 'top' | 'bottom' }[];
  /** Centers of the name tags. Some cars have a second silver box for the built-in dash cam. */
  silverBox: [number, number];
  rainSensor?: [number, number];
  mirror?: [number, number];
  dashCam?: [number, number];
}

// Every photo is shown in a centered 4:3 frame, and marker positions are relative to that frame.
const photos: Photo[] = [
  {
    image: 'sonata.webp',
    car: '2020–22 Sonata',
    name: 'Sonata',
    alt: 'A hand pulls the red plug out of its socket in the edge of the silver LKAS camera.',
    credit: 'comma',
    source: 'https://youtu.be/FV7_Su4xbzs?t=11',
    marks: [{ label: 'Unplug this', box: [37.4, 58.9, 16.2, 11.9], side: 'bottom' }],
    silverBox: [52, 93],
  },
  {
    image: 'elantra.jpg',
    car: '2025 Elantra',
    name: 'Elantra',
    alt: 'The mirror is on the left. The dotted cable ends at the white plug on the silver LKAS camera to its right.',
    credit: 'Hyundai Motor America',
    source: 'https://lemon-manuals.la/Hyundai/2025/Elantra%20N%20Line/Repair%20and%20Diagnosis/Accessories%20%26%20Equipment/Collision%2FAvoidance/Driver%20Driving%20Assistance%20System%20%28Except%20HEV%29/Front%20Camera/Removal/',
    marks: [{ label: 'Unplug this', box: [44.7, 45.2, 9, 8.8], side: 'right' }],
    silverBox: [48, 61],
  },
  {
    image: 'ioniq5.jpg',
    car: '2024 Ioniq 5',
    name: 'Ioniq 5',
    alt: 'The mirror is on the left. The cable highlighted in blue leads to the plug on the silver LKAS camera to its right.',
    credit: 'Hyundai Motor America',
    source: 'https://lemon-manuals.la/Hyundai/2024/Ioniq%205%20SEL%2C%20AWD/Repair%20and%20Diagnosis/Accessories%20%26%20Equipment/Collision%2FAvoidance/Front%20View%20Camera%20System/Front%20View%20Camera/Removal/',
    marks: [{ label: 'Unplug this', box: [44.4, 34.8, 8, 10], side: 'left' }],
    silverBox: [55, 53],
  },
  {
    image: 'sorento.webp',
    car: '2021–23 Sorento',
    name: 'Sorento',
    alt: 'Looking up behind the mirror, a wrapped cable ends at a black plug in the top corner of the silver LKAS camera.',
    credit: 'Seongan Autoglass',
    source: 'https://blog.naver.com/seongan25/223115159511',
    marks: [{ label: 'Unplug this', box: [71.9, 56.2, 11.5, 10.2], side: 'left' }],
    silverBox: [63, 77],
  },
  {
    image: 'ioniq9.webp',
    car: '2025 Ioniq 9',
    name: 'Ioniq 9',
    alt: 'Above the mirror, a wrapped cable ends at a blue plug in the edge of the silver LKAS camera.',
    credit: 'VonSalza',
    source: 'https://www.drive2.ru/l/726535294475586655/',
    marks: [{ label: 'Unplug this', box: [41.4, 59.4, 8, 8.8], side: 'right' }],
    silverBox: [33, 75],
  },
  {
    image: 'palisade.webp',
    car: '2026 Palisade Hybrid',
    name: 'Palisade',
    alt: 'Close-up of a black plug with colored wires in the edge of the silver LKAS camera.',
    credit: 'Asher',
    source: 'https://community.sunnypilot.ai/t/support-for-newer-vehicles-equipped-with-angle-steering-lfa2/22/592',
    marks: [{ label: 'Unplug this', box: [50, 55.8, 17.4, 18.4], side: 'bottom' }],
    silverBox: [29, 63],
  },
  {
    image: 'ev6.webp',
    car: '2022–24 EV6',
    name: 'EV6',
    alt: 'Two silver boxes. The right one is the LKAS camera, with a gray plug in its top corner. The left one is the dash cam.',
    credit: 'jwc2629',
    source: 'https://blog.naver.com/jwc2629/223260240342',
    marks: [{ label: 'Unplug this', box: [82.6, 62.8, 10.3, 9.6], side: 'left' }],
    silverBox: [71, 85],
    dashCam: [18, 88],
  },
  {
    image: 'g80.webp',
    car: '2021–23 G80',
    name: 'G80',
    alt: 'Two silver boxes above the mirror. The right one is the LKAS camera, with a black plug in its top corner. The left one is the dash cam. Above them are the mirror connector on the stalk and the round rain sensor to its right.',
    credit: 'Seongan Autoglass',
    source: 'https://blog.naver.com/seongan25/222377923854',
    marks: [{ label: 'Unplug this', box: [75.2, 61.1, 10.5, 10], side: 'left' }],
    silverBox: [66, 78],
    dashCam: [19, 71],
    rainSensor: [61, 46],
    mirror: [38, 35],
  },
  {
    image: 'santa-fe.webp',
    car: '2024 Santa Fe Hybrid',
    name: 'Santa Fe',
    alt: 'The gray plug hangs beside the silver LKAS camera, next to its empty socket.',
    credit: 'Venomrush',
    source: 'https://community.sunnypilot.ai/t/support-for-newer-vehicles-equipped-with-angle-steering-lfa2/22/820',
    marks: [
      { label: 'Plug', box: [75, 3.3, 23.9, 27], side: 'bottom' },
      { label: 'Socket', box: [55.9, 16.5, 13.5, 12.4], side: 'top' },
    ],
    silverBox: [36, 45],
  },
];

function NameTag({ at: [left, top], children }: { at: [number, number]; children: string }) {
  return <span className="camera-tag" style={{ left: `${left}%`, top: `${top}%` }}>{children}</span>;
}

function MarkedPhoto({ photo, marked, enlarged = false }: { photo: Photo; marked: boolean; enlarged?: boolean }) {
  return (
    <span className={`marked-photo ${enlarged ? 'lightbox-image' : ''}`}>
      <img src={`/images/setup/installed/${photo.image}`} width="1200" height="900"
        alt={`${photo.car}. ${photo.alt}`} />
      {marked && (
        <span aria-hidden="true">
          <NameTag at={photo.silverBox}>LKAS camera</NameTag>
          {photo.dashCam && <NameTag at={photo.dashCam}>Dash cam</NameTag>}
          {enlarged && photo.mirror && <NameTag at={photo.mirror}>Mirror</NameTag>}
          {enlarged && photo.rainSensor && <NameTag at={photo.rainSensor}>Rain sensor</NameTag>}
          {photo.marks.map(({ label, box: [left, top, width, height], side }) => (
            <span key={label} className={`photo-marker ${side}`}
              style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}>
              <span>{label}</span>
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

export default function InstalledCamera({ index, onSelect }: { index: number; onSelect: (index: number) => void }) {
  const [marked, setMarked] = useState(true);
  const [enlarged, setEnlarged] = useState(false);
  const photo = photos[index];

  return (
    <div className="installed-camera">
      <figure>
        <button type="button" className="camera-photo" onClick={() => setEnlarged(true)}
          aria-label={`Enlarge photo. ${photo.car}. ${photo.alt}`}>
          <MarkedPhoto photo={photo} marked={marked} />
        </button>
        <figcaption>
          <p>
            <strong>{photo.car}</strong>
            <a href={photo.source} target="_blank" rel="noopener noreferrer">Photo: {photo.credit}&nbsp;↗</a>
          </p>
          <button type="button" onClick={() => setMarked(!marked)}>{marked ? 'Hide markers' : 'Show markers'}</button>
        </figcaption>
      </figure>
      <Disclosure className="camera-cars" summary="See other examples">
        <p>Your plug may be a different color.</p>
        <div role="radiogroup" aria-label="Photos by car">
          {photos.map(({ image, car, name }, i) => (
            <button key={image} type="button" {...radioProps(i, index, i)} aria-label={car} onClick={() => onSelect(i)}>
              <img src={`/images/setup/installed/${image}`} alt="" />
              {name}
            </button>
          ))}
        </div>
      </Disclosure>
      {enlarged && (
        <ImageLightbox onClose={() => setEnlarged(false)}>
          <MarkedPhoto photo={photo} marked={marked} enlarged />
        </ImageLightbox>
      )}
    </div>
  );
}
