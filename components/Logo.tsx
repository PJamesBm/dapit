/** The Dapit mark: a map pin that is also the front of a jeepney. The same drawing is in public/logo, as files you can use anywhere. */
export const Mark = ({ size = 24 }: { size?: number }) => (
  <svg className="mark" viewBox="0 0 512 512" width={size} height={size} aria-hidden>
    <path d="M256 484C234 446 208 420 172 402H104a46 46 0 0 1-46-46V182C58 92 118 30 208 30h96c90 0 150 62 150 152v174a46 46 0 0 1-46 46h-68c-36 18-62 44-84 82z" fill="#ffd21f" stroke="#141414" strokeWidth="28" strokeLinejoin="round" />
    <path d="M116 216v-12c0-64 36-104 96-104h31v116zM269 216V100h31c60 0 96 40 96 104v12z" fill="#141414" />
    <circle cx="142" cy="312" r="37" fill="#fff" stroke="#141414" strokeWidth="24" /><circle cx="370" cy="312" r="37" fill="#fff" stroke="#141414" strokeWidth="24" />
    <path d="M222 284h68M222 312h68M222 340h68" stroke="#141414" strokeWidth="16" strokeLinecap="round" />
  </svg>
);
