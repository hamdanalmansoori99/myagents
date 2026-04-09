const SIZES = { avatar: "w-8 h-8", card: "w-16 h-16", profile: "w-30 h-30" } as const

export default function ScholarCharacter({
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
      {/* Owl body */}
      <ellipse cx="100" cy="120" rx="50" ry="55" fill="#1a1810" stroke="#00C2FF" strokeWidth="2" />
      {/* Owl head */}
      <circle cx="100" cy="70" r="38" fill="#1a1810" stroke="#00C2FF" strokeWidth="2" />
      {/* Ear tufts */}
      <path d="M70 42 L62 20 L78 38" fill="#1a1810" stroke="#00C2FF" strokeWidth="2" />
      <path d="M130 42 L138 20 L122 38" fill="#1a1810" stroke="#00C2FF" strokeWidth="2" />
      {/* Eyes - outer rings */}
      <circle cx="82" cy="68" r="14" fill="#0A0A0F" stroke="#00C2FF" strokeWidth="1.5" />
      <circle cx="118" cy="68" r="14" fill="#0A0A0F" stroke="#00C2FF" strokeWidth="1.5" />
      {/* Eyes - irises */}
      <circle cx="82" cy="68" r="7" fill="#00C2FF" opacity="0.8" />
      <circle cx="118" cy="68" r="7" fill="#00C2FF" opacity="0.8" />
      {/* Eyes - pupils */}
      <circle cx="84" cy="66" r="3" fill="#0A0A0F" />
      <circle cx="120" cy="66" r="3" fill="#0A0A0F" />
      {/* Eye shine */}
      <circle cx="86" cy="64" r="1.5" fill="white" opacity="0.8" />
      <circle cx="122" cy="64" r="1.5" fill="white" opacity="0.8" />
      {/* Beak */}
      <path d="M96 78 L100 86 L104 78" fill="#8B6914" stroke="#8B6914" strokeWidth="1" />
      {/* Chest feathers */}
      <path d="M80 100 Q90 110 100 100 Q110 110 120 100" stroke="#00C2FF" strokeWidth="1" fill="none" opacity="0.4" />
      <path d="M82 112 Q92 122 100 112 Q108 122 118 112" stroke="#00C2FF" strokeWidth="1" fill="none" opacity="0.3" />
      {/* Wings */}
      <path d="M50 100 Q40 120 55 145 Q60 130 58 110" fill="#1a1810" stroke="#00C2FF" strokeWidth="1.5" opacity="0.7" />
      <path d="M150 100 Q160 120 145 145 Q140 130 142 110" fill="#1a1810" stroke="#00C2FF" strokeWidth="1.5" opacity="0.7" />
      {/* Quill in right wing */}
      <g className="origin-[155px_150px] animate-quill-write">
        <line x1="145" y1="155" x2="175" y2="105" stroke="#8B6914" strokeWidth="2" />
        <path d="M175 105 L180 95 L170 100 Z" fill="#8B6914" />
        <line x1="175" y1="105" x2="178" y2="100" stroke="#00C2FF" strokeWidth="0.5" opacity="0.5" />
      </g>
      {/* Scroll at bottom */}
      <rect x="65" y="158" width="70" height="22" rx="4" fill="#1a1810" stroke="#8B6914" strokeWidth="1.5" />
      <line x1="75" y1="164" x2="125" y2="164" stroke="#8B6914" strokeWidth="0.8" opacity="0.5" />
      <line x1="75" y1="169" x2="120" y2="169" stroke="#8B6914" strokeWidth="0.8" opacity="0.4" />
      <line x1="75" y1="174" x2="110" y2="174" stroke="#8B6914" strokeWidth="0.8" opacity="0.3" />
      {/* Scroll curls */}
      <circle cx="65" cy="169" r="5" fill="none" stroke="#8B6914" strokeWidth="1.5" />
      <circle cx="135" cy="169" r="5" fill="none" stroke="#8B6914" strokeWidth="1.5" />
      {/* Graduation cap */}
      <polygon points="100,35 60,50 100,58 140,50" fill="#00C2FF" opacity="0.2" stroke="#00C2FF" strokeWidth="1" />
      <line x1="140" y1="50" x2="140" y2="65" stroke="#8B6914" strokeWidth="1" />
      <circle cx="140" cy="67" r="2" fill="#8B6914" />
    </svg>
  )
}
