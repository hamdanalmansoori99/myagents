const SIZES = { avatar: "w-8 h-8", card: "w-16 h-16", profile: "w-30 h-30" } as const

export default function TraderCharacter({
  variant = "card",
  className = "",
}: {
  variant?: keyof typeof SIZES
  className?: string
}) {
  return (
    <svg
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${SIZES[variant]} ${className}`}
    >
      {/* Bull head outline */}
      <path
        d="M100 45 Q65 50 55 80 Q50 100 60 115 Q70 130 100 135 Q130 130 140 115 Q150 100 145 80 Q135 50 100 45Z"
        fill="#101a14"
        stroke="#00D68F"
        strokeWidth="2"
      />
      {/* Horns */}
      <path d="M60 65 Q45 35 30 25" stroke="#00D68F" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M140 65 Q155 35 170 25" stroke="#00D68F" strokeWidth="3" strokeLinecap="round" fill="none" />
      {/* Horn tips */}
      <circle cx="30" cy="25" r="3" fill="#FF4444" />
      <circle cx="170" cy="25" r="3" fill="#FF4444" />
      {/* Eyes */}
      <circle cx="80" cy="78" r="8" fill="#0A0A0F" stroke="#00D68F" strokeWidth="1.5" />
      <circle cx="120" cy="78" r="8" fill="#0A0A0F" stroke="#00D68F" strokeWidth="1.5" />
      {/* Eye glow */}
      <circle cx="80" cy="78" r="4" fill="#00D68F" opacity="0.7" />
      <circle cx="120" cy="78" r="4" fill="#00D68F" opacity="0.7" />
      <circle cx="82" cy="76" r="1.5" fill="white" opacity="0.8" />
      <circle cx="122" cy="76" r="1.5" fill="white" opacity="0.8" />
      {/* Nose ring */}
      <circle cx="100" cy="108" r="8" fill="none" stroke="#8B6914" strokeWidth="2" />
      {/* Nostrils */}
      <ellipse cx="92" cy="102" rx="4" ry="3" fill="#0A0A0F" opacity="0.6" />
      <ellipse cx="108" cy="102" rx="4" ry="3" fill="#0A0A0F" opacity="0.6" />
      {/* Snout ridge */}
      <path d="M88 92 Q100 88 112 92" stroke="#00D68F" strokeWidth="1" opacity="0.4" fill="none" />

      {/* Candlestick chart behind */}
      <g opacity="0.6">
        {/* Green candles (up) */}
        <rect x="30" y="148" width="8" height="20" fill="#00D68F" rx="1" />
        <line x1="34" y1="142" x2="34" y2="148" stroke="#00D68F" strokeWidth="1.5" />
        <line x1="34" y1="168" x2="34" y2="175" stroke="#00D68F" strokeWidth="1.5" />

        <rect x="62" y="145" width="8" height="25" fill="#00D68F" rx="1" />
        <line x1="66" y1="138" x2="66" y2="145" stroke="#00D68F" strokeWidth="1.5" />
        <line x1="66" y1="170" x2="66" y2="178" stroke="#00D68F" strokeWidth="1.5" />

        {/* Red candles (down) */}
        <rect x="46" y="152" width="8" height="18" fill="#FF4444" rx="1" />
        <line x1="50" y1="146" x2="50" y2="152" stroke="#FF4444" strokeWidth="1.5" />
        <line x1="50" y1="170" x2="50" y2="176" stroke="#FF4444" strokeWidth="1.5" />

        <rect x="78" y="150" width="8" height="15" fill="#FF4444" rx="1" />
        <line x1="82" y1="144" x2="82" y2="150" stroke="#FF4444" strokeWidth="1.5" />
        <line x1="82" y1="165" x2="82" y2="172" stroke="#FF4444" strokeWidth="1.5" />

        {/* More green candles */}
        <rect x="94" y="140" width="8" height="30" fill="#00D68F" rx="1" />
        <line x1="98" y1="133" x2="98" y2="140" stroke="#00D68F" strokeWidth="1.5" />
        <line x1="98" y1="170" x2="98" y2="180" stroke="#00D68F" strokeWidth="1.5" />

        <rect x="126" y="135" width="8" height="35" fill="#00D68F" rx="1" />
        <line x1="130" y1="128" x2="130" y2="135" stroke="#00D68F" strokeWidth="1.5" />
        <line x1="130" y1="170" x2="130" y2="182" stroke="#00D68F" strokeWidth="1.5" />

        <rect x="110" y="148" width="8" height="22" fill="#FF4444" rx="1" />
        <line x1="114" y1="142" x2="114" y2="148" stroke="#FF4444" strokeWidth="1.5" />
        <line x1="114" y1="170" x2="114" y2="178" stroke="#FF4444" strokeWidth="1.5" />

        {/* Trend line */}
        <path
          d="M34 155 L50 160 L66 152 L82 156 L98 148 L114 155 L130 140 L160 130"
          stroke="#00D68F"
          strokeWidth="1.5"
          strokeDasharray="4 2"
          fill="none"
          opacity="0.5"
        />

        {/* Big green candle - moon shot */}
        <rect x="150" y="130" width="10" height="45" fill="#00D68F" rx="1" />
        <line x1="155" y1="120" x2="155" y2="130" stroke="#00D68F" strokeWidth="2" />
        <line x1="155" y1="175" x2="155" y2="183" stroke="#00D68F" strokeWidth="2" />
      </g>

      {/* Dollar signs floating */}
      <text x="165" y="55" fill="#00D68F" fontSize="14" fontWeight="bold" opacity="0.3">$</text>
      <text x="25" y="65" fill="#00D68F" fontSize="10" fontWeight="bold" opacity="0.2">$</text>
    </svg>
  )
}
