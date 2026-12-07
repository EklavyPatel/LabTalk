import { useId } from "react"
export default function Artwork({ small = false }: { small?: boolean }) {
  const id = useId().replace(/:/g, '')
  return <svg className={small ? 'art small' : 'art'} viewBox={small ? '85 20 225 190' : '0 0 390 226'} aria-label="Saathi, a smiling paper report with a coral scarf" role="img">
    <defs>
      <pattern id={id} width="18" height="18" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1" fill="#a9e7cb" opacity=".28" />
      </pattern>
    </defs>
    {!small && <g>
      <rect width="390" height="226" fill={'url(#' + id + ')'} />
      <g fill="none" stroke="#79baa7" opacity=".4">
        <circle cx="207" cy="118" r="96" />
        <circle cx="207" cy="118" r="82" strokeDasharray="3 7" />
        <path d="M0 153h37l7-8 7 15 9-36 8 29h27m204-70h24l6-9 5 18 8-35 8 26h38" />
      </g>
      <g fill="#ffc783" fontSize="26">
        <text x="77" y="70">✦</text>
        <text x="298" y="161">✦</text>
      </g>
    </g>}
    <g transform="rotate(7 198 116)" stroke="#173f40" strokeWidth="3.4" strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx="204" cy="199" rx="64" ry="7" fill="#103a3a" opacity=".32" stroke="none" />
      <path d="M172 166l-3 21-13 5q-5 8 17 6l8-7 3-22m29-4 6 23-7 7q4 8 23 0l-8-10-2-19" fill="#355957" />
      <path d="M149 122q-18 5-27-7l-3-7q-4-6-7-2l2 8q-13-7-12 0 10 21 34 22l18-5m97-24q15-2 21-18l-2-8q2-6 6 2l2 4q8-14 11-8 0 25-34 44" fill="#f6dca2" />
      <path d="M151 44q0-6 7-6h71l27 24-3 99q0 14-15 15l-83 1q-10-1-10-13z" fill="#c2d9c0" />
      <path d="M146 39q0-6 7-6h72l26 25-3 99q0 13-15 14l-82 1q-12-1-12-13z" fill="#fff4ce" />
      <path d="m225 33-1 20q0 8 7 8l20-3z" fill="#eadba9" />
      <path d="M159 55h28m-29 8h18" stroke="#b5b497" strokeWidth="4" />
      <g fill="#214448" stroke="none">
        <ellipse cx="169" cy="93" rx="5" ry="8" />
        <ellipse cx="214" cy="92" rx="5" ry="8" />
      </g>
      <g fill="#f1a895" stroke="none">
        <ellipse cx="156" cy="104" rx="8" ry="4" />
        <ellipse cx="227" cy="102" rx="8" ry="4" />
      </g>
      <path d="M182 103q9 14 20-1" fill="none" />
      <path d="m225 135 25 6 17 17-16-2-2 8-30-25" fill="#ef925e" />
      <path d="M139 126q56 12 110-4l-1 13q-43 19-109 5z" fill="#f4a16c" />
      <path d="M155 153h28m5 0h6" stroke="#bdbea2" />
    </g>
  </svg>
}
