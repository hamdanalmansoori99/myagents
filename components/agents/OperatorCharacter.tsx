const SIZES = { avatar: "w-8 h-8", card: "w-16 h-16", profile: "w-30 h-30" } as const

export default function OperatorCharacter({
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
      {/* Circuit traces background */}
      <g opacity="0.15">
        <path d="M10 40 H40 V70 H70" stroke="#FF6600" strokeWidth="1" />
        <path d="M190 40 H160 V70 H130" stroke="#FF6600" strokeWidth="1" />
        <path d="M10 160 H30 V180 H60" stroke="#FF6600" strokeWidth="1" />
        <path d="M190 160 H170 V180 H140" stroke="#FF6600" strokeWidth="1" />
        {/* Nodes */}
        <circle cx="40" cy="40" r="2" fill="#FF6600" />
        <circle cx="70" cy="70" r="2" fill="#FF6600" />
        <circle cx="160" cy="40" r="2" fill="#FF6600" />
        <circle cx="130" cy="70" r="2" fill="#FF6600" />
        <circle cx="30" cy="160" r="2" fill="#FF6600" />
        <circle cx="170" cy="160" r="2" fill="#FF6600" />
      </g>

      {/* Robot head - main shape */}
      <rect x="55" y="30" width="90" height="80" rx="12" fill="#0f1a10" stroke="#FFB800" strokeWidth="2" />
      {/* Antenna */}
      <line x1="100" y1="30" x2="100" y2="15" stroke="#FFB800" strokeWidth="2" />
      <circle cx="100" cy="12" r="4" fill="#FFB800" opacity="0.8">
        <animate attributeName="opacity" values="0.8;0.3;0.8" dur="2s" repeatCount="indefinite" />
      </circle>
      {/* Ear panels */}
      <rect x="45" y="50" width="10" height="25" rx="3" fill="#0f1a10" stroke="#FF6600" strokeWidth="1.5" />
      <rect x="145" y="50" width="10" height="25" rx="3" fill="#0f1a10" stroke="#FF6600" strokeWidth="1.5" />

      {/* Eyes - screen style */}
      <rect x="68" y="50" width="24" height="16" rx="3" fill="#0A0A0F" stroke="#FFB800" strokeWidth="1.5" />
      <rect x="108" y="50" width="24" height="16" rx="3" fill="#0A0A0F" stroke="#FFB800" strokeWidth="1.5" />
      {/* Eye glow */}
      <rect x="72" y="54" width="16" height="8" rx="2" fill="#FFB800" opacity="0.7" />
      <rect x="112" y="54" width="16" height="8" rx="2" fill="#FFB800" opacity="0.7" />
      {/* Scanline on eyes */}
      <line x1="68" y1="58" x2="92" y2="58" stroke="#FFB800" strokeWidth="0.5" opacity="0.3" />
      <line x1="108" y1="58" x2="132" y2="58" stroke="#FFB800" strokeWidth="0.5" opacity="0.3" />

      {/* Mouth - terminal style */}
      <rect x="75" y="80" width="50" height="16" rx="2" fill="#0A0A0F" stroke="#FF6600" strokeWidth="1" />
      {/* Terminal text lines */}
      <line x1="80" y1="86" x2="105" y2="86" stroke="#FFB800" strokeWidth="1.5" opacity="0.6" />
      <line x1="80" y1="91" x2="95" y2="91" stroke="#FF6600" strokeWidth="1.5" opacity="0.4" />
      {/* Blinking cursor */}
      <rect x="97" y="89" width="6" height="4" fill="#FFB800" className="animate-terminal-blink" />

      {/* Neck */}
      <rect x="90" y="110" width="20" height="12" fill="#0f1a10" stroke="#FFB800" strokeWidth="1" />

      {/* Body / chest plate */}
      <rect x="60" y="122" width="80" height="55" rx="8" fill="#0f1a10" stroke="#FFB800" strokeWidth="2" />
      {/* Chest circle */}
      <circle cx="100" cy="145" r="15" fill="none" stroke="#FF6600" strokeWidth="1.5" />
      <circle cx="100" cy="145" r="8" fill="#FF6600" opacity="0.2" />
      <circle cx="100" cy="145" r="3" fill="#FFB800" opacity="0.6">
        <animate attributeName="r" values="3;5;3" dur="3s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="0.6;0.3;0.6" dur="3s" repeatCount="indefinite" />
      </circle>

      {/* Status LEDs on chest */}
      <circle cx="75" cy="132" r="3" fill="#00D68F" opacity="0.7" />
      <circle cx="85" cy="132" r="3" fill="#FFB800" opacity="0.7" />
      <circle cx="115" cy="132" r="3" fill="#FF4444" opacity="0.4" />
      <circle cx="125" cy="132" r="3" fill="#00D68F" opacity="0.7" />

      {/* Shoulder joints */}
      <circle cx="55" cy="128" r="6" fill="#0f1a10" stroke="#FFB800" strokeWidth="1.5" />
      <circle cx="145" cy="128" r="6" fill="#0f1a10" stroke="#FFB800" strokeWidth="1.5" />

      {/* Arms */}
      <path d="M49 128 L35 155 L45 158" stroke="#FFB800" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M151 128 L165 155 L155 158" stroke="#FFB800" strokeWidth="2" fill="none" strokeLinecap="round" />

      {/* Data streams on sides */}
      <g opacity="0.2">
        <text x="20" y="90" fill="#FFB800" fontSize="8" fontFamily="monospace">01</text>
        <text x="20" y="100" fill="#FF6600" fontSize="8" fontFamily="monospace">10</text>
        <text x="20" y="110" fill="#FFB800" fontSize="8" fontFamily="monospace">11</text>
        <text x="170" y="90" fill="#FF6600" fontSize="8" fontFamily="monospace">10</text>
        <text x="170" y="100" fill="#FFB800" fontSize="8" fontFamily="monospace">01</text>
        <text x="170" y="110" fill="#FF6600" fontSize="8" fontFamily="monospace">00</text>
      </g>
    </svg>
  )
}
