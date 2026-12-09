/** Flat one-colour pictures in front of each category heading, in two colours: yellow and green. */
const YELLOW = "#f5c400";
const GREEN = "#2dc275";

const ICONS: Record<string, { color: string; shape: React.ReactNode }> = {
  // Two theatre masks: the laughing one in front, the second peeking out behind, with a small spark.
  "san-khau-nghe-thuat": {
    color: YELLOW,
    shape: (
      <>
        <path d="M2 6.2c3.6 1.3 7.4 1 10.6-.9.9 5.6-.6 10.4-4.100 11.5C5 17.7 2.300 13 2 6.200Z" />
        <circle cx="5.300" cy="9.700" r=".9" fill="#fff" />
        <circle cx="9.600" cy="9.100" r=".9" fill="#fff" />
        <path d="M5 12.300c1.9 2.4 4.500 2 5.800-.7-1.9.7-3.900 1-5.800.700Z" fill="#fff" />
        <path d="M14 8.200c2.400 1.400 5.100 1.800 8 1.100-.3 6-2.9 10.400-6.4 10.9-1.9.2-3.600-.800-4.800-2.700 3-1.600 4-5 3.200-9.300Z" />
        <path d="m18.5 1.500.8 2.200 2.200.8-2.200.8-.8 2.200-.8-2.200-2.200-.8 2.200-.8Z" />
      </>
    ),
  },
  // An armchair seen from the front.
  "hoi-thao-workshop": {
    color: YELLOW,
    shape: (
      <>
        <path d="M6 4.500A2.500 2.500 0 0 1 8.500 2h7A2.500 2.500 0 0 1 18 4.500V12H6Z" />
        <path d="M2.500 10.500a1.750 1.750 0 0 1 3.500 0V13h12v-2.500a1.750 1.750 0 0 1 3.500 0V17a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1Z" />
        <path d="M5 18.500h2.500L6.800 22H5Zm11.500 0H19V22h-1.800Z" />
      </>
    ),
  },
  // A ball above a pair of running shoes.
  "the-thao": {
    color: GREEN,
    shape: (
      <>
        <circle cx="6.500" cy="6.500" r="4" />
        <path d="M3.200 4.600c2.400.2 4.400 1.700 5.300 5.400" fill="none" stroke="#fff" strokeWidth="1.100" />
        <path d="M11 8.500l3.200-1.200c1 2 3 3.300 6 3.800 1.400.3 2 1.200 1.800 2.600-3.900.8-8.100-.2-11-2.600Z" />
        <path d="M2 14.800l3.300-1.300c1.100 2.100 3.200 3.500 6.400 4 1.500.3 2.1 1.300 1.9 2.8-4.200.8-8.500-.2-11.600-2.700Z" />
      </>
    ),
  },
  // Music: two joined notes.
  "am-nhac": {
    color: GREEN,
    shape: <path d="M9 4.500 20 2v13.500a3.500 3.500 0 1 1-2-3.160V6.600L11 8.200V18.500a3.500 3.500 0 1 1-2-3.160Z" />,
  },
  // Family: two grown-ups with a child between them.
  "gia-dinh-thieu-nhi": {
    color: YELLOW,
    shape: (
      <>
        <circle cx="6" cy="5" r="2.800" />
        <circle cx="18" cy="5" r="2.800" />
        <circle cx="12" cy="11" r="2.300" />
        <path d="M1.500 20v-6.500A4.500 4.500 0 0 1 6 9c1.400 0 2.600.6 3.400 1.600a4 4 0 0 0 .2 3.600A5 5 0 0 0 7.600 18v2Zm21 0v-6.500A4.500 4.500 0 0 0 18 9c-1.400 0-2.600.6-3.400 1.600a4 4 0 0 1-.2 3.600 5 5 0 0 1 2 3.800v2Z" />
        <path d="M8.500 22v-3.500a3.500 3.500 0 0 1 7 0V22Z" />
      </>
    ),
  },
};

// Any other category ("Tham quan & Trải nghiệm", …): the little cluster of connected dots.
const FALLBACK = {
  color: GREEN,
  shape: (
    <>
      <path d="M12 5v14M12 10 6 7M12 10l6-3M12 15l-6-1M12 15l6-1" fill="none" stroke={GREEN} strokeWidth="1.600" />
      <circle cx="12" cy="4" r="2.600" />
      <circle cx="5" cy="7" r="2.200" />
      <circle cx="19" cy="7" r="2.200" />
      <circle cx="5" cy="14" r="2.200" />
      <circle cx="19" cy="14" r="2.200" />
      <circle cx="12" cy="20" r="2.600" />
    </>
  ),
};

export function CategoryIcon({ slug, className = "h-7 w-7" }: { slug: string; className?: string }) {
  const { color, shape } = ICONS[slug] ?? FALLBACK;
  return (
    <svg viewBox="0 0 24 24" fill={color} className={`shrink-0 ${className}`} aria-hidden>
      {shape}
    </svg>
  );
}
