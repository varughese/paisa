/* The scene is drawn on a small pixel grid to match Paisa's gold mascot. */
import { memo } from "react";

function terrain(width: number, height: (x: number) => number) {
  let path = "M0 110";
  for (let x = 0; x <= width; x++) path += "V" + Math.round(height(x)) + "h1";
  return path + "V110Z";
}

const far = terrain(
  230,
  (x) =>
    64 + Math.sin(x / 14) * 6 + Math.sin(x / 6) * 2 + Math.cos(x / 2) * 0.65,
);
const ridge = terrain(
  230,
  (x) => 73 + Math.sin((x - 24) / 18) * 6 + Math.cos(x / 5) * 2,
);
const field = (x: number) =>
  86 + 8 * Math.cos((x - 123) / 31) + 1.2 * Math.cos(x / 11);
const meadow = terrain(230, field);
const near = terrain(
  230,
  (x) => 100 + 7 * Math.sin((x - 143) / 20) - 0.14 * (x - 130),
);

export const Landscape = memo(function Landscape() {
  return (
    <svg
      aria-hidden
      className="scene"
      viewBox="0 0 230 110"
      preserveAspectRatio="xMaxYMax meet"
      shapeRendering="crispEdges"
    >
      <defs>
        <path id="cloud" d="M0 0h4v-2h4v-3h3v-2h7v2h3v4h4v-2h5v2h3v2h-33Z" />
        <path
          id="star"
          d="M0 -4h1v3h1v1h2v1h-2v1h-1v3h-1v-3h-1v-1h-2v-1h2v-1h1Z"
        />
        <g id="pine">
          <path
            fill="var(--tree)"
            d="M0 0h2v-4h5v-2h-2v-3h-2v-1h2v-2h-2v-3h-1v-4h-2v4h-1v3h-2v2h2v1h-2v3h-2v2h5Z"
          />
          <path
            fill="var(--leaf)"
            d="M0 -18h1v6h-1v2h-3v-2h2v-3h1Zm0 9h1v2h-2v2h-4v-1h2v-3Z"
          />
        </g>
        <linearGradient id="haze">
          <stop stopColor="var(--sky)" />
          <stop offset=".27" stopColor="var(--sky)" stopOpacity=".97" />
          <stop offset=".69" stopColor="var(--sky)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g fill="#fff" opacity=".85">
        <use href="#cloud" transform="translate(84 25) scale(.8)" />
        <use href="#cloud" transform="translate(126 40) scale(.65)" />
        <use href="#cloud" transform="translate(199 21) scale(1.4)" />
        <use href="#cloud" transform="translate(188 49) scale(.8)" />
        <path d="M114 26h7v1h-7zM195 24h12v1h-12zM180 50h6v1h-6z" />
      </g>
      <path fill="var(--far)" d={far} />
      <path fill="var(--ridge)" d={ridge} />
      {Array.from({ length: 46 }, (_, i) => (
        <use
          href="#pine"
          key={i}
          opacity=".48"
          transform={`translate(${i * 5} ${83 + Math.sin(i * 0.4) * 5}) scale(${0.45 + Math.sin(i * 29) * 0.22})`}
        />
      ))}
      <path fill="var(--grass)" d={meadow} />
      <path
        fill="var(--light)"
        d="M230 80h-39v1h-10v1h-6v1h18v-1h29v1h-14v1h-11v1h-27v1h-9v1h-4v1h37v-1h10v-1h26Z"
      />
      <path
        fill="var(--path)"
        d="M164 88h12v1h7v1h4v2h-3v1h-6v1h-7v2h-5v2h3v2h8v2h10v3h5v5h-30v-4h-7v-3h-4v-4h3v-2h5v-2h7v-2h8v-1h6v-2h-6v-1h-11Z"
      />
      <g>
        <use href="#pine" transform="translate(200 85) scale(1.18)" />
        <use href="#pine" transform="translate(211 85) scale(1.8)" />
        <use href="#pine" transform="translate(224 86) scale(2.4)" />
        <use href="#pine" transform="translate(114 96) scale(1.32)" />
        <use href="#pine" transform="translate(128 94) scale(.9)" />
      </g>
      <path fill="var(--leaf)" d={near} />
      <path
        fill="var(--tree)"
        d="M180 110v-2h8v-2h5v-1h12v-2h4v-3h4v-1h4v-2h4v-1h9v14Z"
      />
      {Array.from({ length: 110 }, (_, i) => {
        const x = 75 + ((37 * i) % 155),
          y = Math.round(field(x)) + 2 + ((i * 13) % 23);
        if (x > 149 && x < 188) return null;
        return (
          <path
            key={i}
            transform={`translate(${x} ${y})`}
            fill={
              i % 7 === 0 ? "#fff9bd" : i % 5 === 0 ? "#ffcf55" : "var(--light)"
            }
            opacity={i % 3 ? 0.7 : 1}
            d={i % 5 ? "M0 0h2v1h-2Z" : "M0 0v-2h1v1h1v1Z"}
          />
        );
      })}
      <rect width="230" height="110" fill="url(#haze)" />
      <g transform="translate(168,50)">
        <path
          fill="var(--tree)"
          opacity=".28"
          d="M-11 29h22v1h5v2h-5v1h-22v-1h-5v-2h5Z"
        />
        <g className="coin">
          <path
            fill="#8e4c16"
            d="M-7 -20H7v2h5v3h4v4h3v5h2V7h-2v5h-3v4h-4v3H7v2H-7v-2h-5v-3h-4v-4h-3V7h-2V-6h2v-5h3v-4h4v-3h5Z"
          />
          <path
            fill="#e98b16"
            d="M-6 -18H6v2h6v3h3v4h2v4h2V6h-2v5h-3v4h-4v2H6v2H-6v-2h-5v-3h-4v-4h-2V6h-2V-5h2v-5h3v-4h4v-2h4Z"
          />
          <path
            fill="#ffda37"
            d="M-6 -18H6v2h5v3h3v4h2v4h2V5h-2v4h-3v3h-3v3H5v2H-6v-2h-5v-3h-3V9h-3V5h-2V-5h2v-5h3v-4h4v-2h4Z"
          />
          <path
            fill="#fff9a0"
            d="M-6 -18H6v2H-5v2h-5v3h-3v3h-2v4h-2v8h-2V-5h2v-5h3v-4h4v-2h4Z"
          />
          <path
            fill="#c67814"
            d="M-5 -14H5v2h4v3h3v4h2v9h-2v4H9v3H5v2H-5v-2h-5V8h-2V5h-2V-5h2v-4h3v-3h4Z"
          />
          <path
            fill="#ffb91e"
            d="M-4 -12H5v2h4v3h2v3h1v8h-1v4H8v2H5v2H-5v-2h-4V7h-2V4h-1v-8h2v-4h3v-2h3Z"
          />
          <path
            fill="#ffce32"
            d="M-12 2h2v-3h3v-3h3v-3h3v-3h6v2h4v3h2v9h-1v3H7v3H4v1h-8v-1h-4V8h-2V5h-2Z"
          />
          <path fill="#512c13" d="M-8 -3h4v6h-4ZM4 -3h4v6H4Z" />
          <path fill="#fff" d="M-7 -3h2v2h-2ZM5 -3h2v2H5Z" />
          <path fill="#fff397" d="M-1 15H5v-2h5v-2h2V9h2v3h-3v3H6v2h-7Z" />
        </g>
        <g fill="#fff">
          <use href="#star" x="-31" y="2" />
          <use href="#star" x="24" y="-24" />
          <use href="#star" transform="translate(29 7) scale(.65)" />
        </g>
        <g fill="#ffba17">
          <use href="#star" transform="translate(-18 -27) scale(.6)" />
          <use href="#star" transform="translate(-24 15) scale(.7)" />
        </g>
      </g>
    </svg>
  );
});
