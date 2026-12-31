import optionalMark from './optional.svg?inline';

const colors: Record<string, string> = {
  black: '#393e47', blue: '#489ad8', gray: '#bbc1c9', white: '#fff', red: '#c23a46',
};

interface HousingProps {
  color: string;
  back: boolean;
  rows?: string[];
}

function Openings({ xs, y, size, height = size, pins }: {
  xs: number[]; y: number; size: number; height?: number; pins?: string;
}) {
  return (
    <g stroke="#171d26" strokeWidth="1.65">
      {xs.map((center, i) => {
        const x = center - size / 2;
        const pin = pins?.[i];
        return (
          <g key={center}>
            <rect x={x} y={y} width={size} height={height}
              fill={pin === '1' ? '#00ff00' : pin === '?' ? '#c7ffc7' : '#fff'} />
            {pin === '?' && <image href={optionalMark} x={x + 0.85} y={y + 0.85}
              width={size - 1.7} height={height - 1.7} />}
          </g>
        );
      })}
    </g>
  );
}

function Pointers({ left, right }: { left: number; right: number }) {
  return (
    <g fill="none" stroke="#df3b32" strokeWidth="3.2" strokeLinecap="round">
      {[left, right].map(x => <path key={x} d={`M${x} 3v12m-5-5 5 5 5-5`} />)}
    </g>
  );
}

function Compact({ color, back, rows }: HousingProps) {
  const row = [25, 51, 77, 103, 129, 155];
  if (back) {
    return (
      <>
        <path d="M4 21L19 4H161L176 21V52L172 57V68L176 73V79H171V98H176V115H158L146 120H34L22 115H4V98H9V79H4V73L8 68V57L4 52Z" />
        <path fill="#fff" fillRule="evenodd" d="M50 53V19Q50 12 57 12H123Q130 12 130 19V53Z M56 25H124V42H56Z" />
        <Openings xs={row} y={62} size={20} pins={rows?.[0]} />
        <Openings xs={row} y={88} size={20} pins={rows?.[1]} />
      </>
    );
  }

  const wideLeft = color === 'white' || color === 'black';
  const wideRight = color === 'gray' || color === 'black';
  // The asymmetric keys have a shallower cut on their wide side.
  const floor = color === 'black' ? 41 : 32;
  const left = wideLeft ? `M4 22H11V${floor}H32` : 'M4 41H11V22H20V41H32';
  const right = wideRight ? `V${floor}H169V22H176V52` : 'V41H160V22H169V41H176V52';
  return (
    <>
      <path d={`${left}V22H43V41H55V22H125V41H137V22H148${right}
        L169 59V91L176 98V105H4V98L11 91V59L4 52Z`} />
      <Openings xs={row} y={54} size={15} pins={rows?.[0]} />
      <Openings xs={row} y={81} size={15} pins={rows?.[1]} />
      {!rows && <Pointers left={wideLeft ? 21.5 : 7.5} right={wideRight ? 158.5 : 172.5} />}
    </>
  );
}

function Wide({ color, back, rows }: HousingProps) {
  const left = color === 'white' || color === 'blue' ? 15 : 4;
  const right = color === 'white' || color === 'gray' ? 165 : 176;
  const row = [20, 40, 60, 80, 100, 120, 140, 160];
  // The shoulder on the wire side is opposite the corresponding front tab.
  const size = back ? 15 : 10;
  return (
    <>
      {back ? (
        <>
          <path d={`M4 88V74H9V64H4V${right === 176 ? '32H9' : '37'}L19 22H161L${left === 4 ? '171 32H176' : '176 37'}V64H171V74H176V88Z`} />
          <path fill="#fff" fillRule="evenodd" d="M60 27H120V57H60Z M64 36H116V48H64Z" />
        </>
      ) : (
        <path d={`M4 88V32H${left}V22h10V32H${right - 10}V22h10V32H176V88Z`} />
      )}
      <Openings xs={[20, 40, 140, 160]} y={50 - size / 2} size={size} pins={rows?.[0]} />
      <Openings xs={row} y={71 - size / 2} size={size} pins={rows?.[1]} />
      {!rows && <Pointers left={left + 5} right={right - 5} />}
    </>
  );
}

function Stepped({ back, rows }: HousingProps) {
  const row = back ? [29, 53, 78, 102, 127, 151] : [20, 48, 76, 104, 132, 160];
  if (back) {
    return (
      <>
        <path d="M4 4H23V73H157V4H176V101H167V121H176V141L173 151L166 157L117 168H63L14 157L7 151L4 141V121H13V101H4Z" />
        <path d="M27 36V23L81 18H99L153 23V36Z" />
        <Openings xs={row} y={79} size={19} height={28} pins={rows?.[0]} />
        <Openings xs={row} y={113} size={19} height={28} pins={rows?.[1]} />
      </>
    );
  }
  return (
    <>
      <path d="M4 103V25H19V10H161V25H176V103Z" />
      <Openings xs={row} y={42} size={15} pins={rows?.[0]} />
      <Openings xs={row} y={73} size={15} pins={rows?.[1]} />
    </>
  );
}

// View boxes for the wiring view of each side, chosen so both rows line up across the pair.
const families = {
  compact: { Shape: Compact, back: '0 0 180 124', face: '0 -10 180 124' },
  wide: { Shape: Wide, back: '0 18 180 74', face: '0 18 180 74' },
  stepped: { Shape: Stepped, back: '0 0 180 172', face: '0 -45 180 172' },
};

// Plug-side outlines of the mirror, rain sensor and defog sensor plugs.
function LookalikeDiagram({ housing }: { housing: string }) {
  return (
    <svg className="notch-diagram" aria-hidden="true" viewBox="0 0 180 110"
      fill={housing === 'rain' ? colors.black : colors.white} stroke="#111827" strokeWidth="2.4" strokeLinejoin="round">
      {housing === 'mirror' ? (
        <>
          <path d="M24 103V28H46V6H134V28H156V103Z M54 14V28H126V14Z" fillRule="evenodd" />
          <Openings xs={[42, 66, 90, 114, 138]} y={46} size={12} />
          <Openings xs={[42, 66, 90, 114, 138]} y={78} size={12} />
        </>
      ) : housing === 'rain' ? (
        <>
          <path d="M12 14H148V28H168V40H148V96H12Z" />
          <Openings xs={[38, 80, 122]} y={54} size={24} />
        </>
      ) : (
        <>
          <path d="M6 99V45H46V12H134V45H174V99Z M55 21V45H125V21Z" fillRule="evenodd" />
          <Openings xs={[28, 53, 78, 102, 127, 152]} y={69} size={12} />
        </>
      )}
    </svg>
  );
}

// An outline of a housing. With `rows` it shows the wire pattern, otherwise arrows mark the notches.
export default function ConnectorDiagram({ housing, side = 'face', rows }: {
  housing: string; side?: 'face' | 'back'; rows?: string[];
}) {
  if (housing === 'mirror' || housing === 'rain' || housing === 'defog') return <LookalikeDiagram housing={housing} />;
  const [family, color] = housing.split('-');
  const { Shape, ...bounds } = families[family as keyof typeof families];
  return (
    <svg className={rows ? 'wire-diagram' : 'notch-diagram'} aria-hidden="true"
      viewBox={rows ? bounds[side] : '0 0 180 110'}
      fill={colors[color]} stroke="#111827" strokeWidth="2.4" strokeLinejoin="round">
      {/* A red plug has the same keys as a black one. */}
      <Shape color={color === 'red' ? 'black' : color} back={side === 'back'} rows={rows} />
    </svg>
  );
}

// A fixed render of a housing, named like its model in public/models.
export function Housing({ name, view, alt = '' }: {
  name: string;
  view: 'angle' | 'face' | 'back';
  alt?: string;
}) {
  return <img className="housing" width="760" height="608" alt={alt}
    src={`/images/connectors/3d/${name}-${view}.webp`} />;
}
