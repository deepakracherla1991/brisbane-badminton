/**
 * All site copy, links and contact details live here so the site can be
 * updated without touching components.
 *
 * Items marked TODO need real values (booking links, photos, prices,
 * timetables) before going live.
 */

export type Program = {
  slug: string;
  name: string;
  audience: string;
  summary: string;
  points: string[];
  /** Optional photo. Path in /public (e.g. "/images/academy.jpg") or an allowed remote URL. */
  image?: string;
  /** Where "Explore program" goes: the existing timetable, booking or enquiry page. */
  href: string;
};

export const coachesIntro =
  "All coaches are qualified, accredited, and active players, bringing both technical expertise and on-court experience to every session.";

export const coaches = [
  { name: "Arthur Lee", image: "/images/coaches/arthur-lee.jpg" },
  { name: "Apoorv Mathur", image: "/images/coaches/apoorv.jpg" },
];

export const gallery = [
  { src: "/images/gallery/courts1.jpg", alt: "Nine courts under high ceilings" },
  { src: "/images/academy/academy27jan.jpg", alt: "Academy players and coaches" },
  { src: "/images/home/home2.jpg", alt: "Players on court" },
  { src: "/images/socials/fbwall.jpg", alt: "Social players group photo" },
  { src: "/images/gallery/location-building.jpg", alt: "Brisbane Badminton building in Crestmead" },
  { src: "/images/academy/training2.jpg", alt: "Training session" },
  { src: "/images/gallery/pro-shop2.jpg", alt: "Pro shop wall of racquets and apparel" },
  { src: "/images/coaches/pavan.jpg", alt: "Coach-led drills at the net" },
];

export const site = {
  name: "Brisbane Badminton",
  tagline: "Built for badminton",
  strapline: "Play. Improve. Compete.",
  description:
    "Queensland's first dedicated badminton venue. Nine BWF-standard courts, court hire seven days a week, a coaching academy, social play and club membership in Crestmead, Brisbane.",
  url: "https://www.badmintonbrisbane.com.au",

  links: {
    // TODO: replace with the real online court-booking URL.
    /** Online court booking (YepBooking). */
    bookCourt: "https://badmintonbrisbane.yepbooking.com.au/",
    /** Academy enrolment form. */
    academyEnrol: "/portal/book",
    academyClasses: "/academy/enrol",
    portal: "/portal",
    // TODO: replace with the club registration form URL.
    clubJoin: "/club#join",
  },

  contact: {
    address: "39 Quilton Pl, Crestmead QLD 4132",
    addressFull: "39 Quilton Pl, Crestmead QLD 4132, Australia",
    /** Searching by business name shows the Google Business pin, name and rating. */
    mapsQuery: "Brisbane Badminton, 39 Quilton Pl, Crestmead QLD 4132",
    mapsUrl:
      "https://www.google.com/maps/search/?api=1&query=Brisbane+Badminton+39+Quilton+Pl+Crestmead+QLD+4132",
    phones: [
      { label: "General enquiries", number: "+61433300506", display: "+61 433 300 506" },
      { label: "Academy", number: "+61433300506", display: "+61 433 300 506" },
    ],
    email: "admin@badmintonbrisbane.com.au",
    whatsapp: "+61433300506",
    whatsappDisplay: "0433 300 506",
    facebook: "https://www.facebook.com/profile.php?id=61565851985037",
    instagram: "https://www.instagram.com/brisbanebadminton/",
  },

  hours: [
    { days: "Monday – Friday", time: "10:00am – 11:00pm" },
    { days: "Saturday", time: "6:00am – 11:00pm" },
    { days: "Sunday", time: "6:00am – 9:00pm" },
  ],

  nav: [
    { href: "/", label: "Home" },
    { href: "/about", label: "About" },
    { href: "/court-hire", label: "Court Hire" },
    { href: "/academy", label: "Academy" },
    { href: "/socials", label: "Socials" },
    { href: "/services", label: "Services" },
    { href: "/club", label: "Club" },
    { href: "/events", label: "Events & Tournaments", short: "Events" },
    { href: "/pro-shop", label: "Pro Shop" },
    { href: "/contact", label: "Contact" },
  ],

  highlights: [
    { icon: "courts", label: "9 BWF-standard courts" },
    { icon: "academy", label: "Coaching academy" },
    { icon: "award", label: "QBA-affiliated club" },
    { icon: "ticket", label: "PlayOn vouchers accepted" },
    { icon: "community", label: "Community focused" },
    { icon: "value", label: "Best-value court hire" },
  ],

  /**
   * Home page hero. Add the two video files to public/videos (see the video brief) and set their paths here;
   * leave them empty to show the poster photo only. The poster also shows while the video loads and for
   * visitors who prefer reduced motion.
   */
  heroMedia: {
    poster: "/images/home/hero-poster.jpg",
    videoDesktop: "/videos/home-hero.mp4", // 1024 x 576, 9 s, no sound
    videoMobile: "", // optional portrait version, e.g. "/videos/home-hero-mobile.mp4" (1080 x 1920)
  },

  courtHire: {
    points: [
      "Open 7 days a week, year-round",
      "Air-conditioned facility",
      "Queensland's highest-ceiling badminton courts",
      "Instant online booking",
      "From $15/hr off-peak",
      "Great for events, corporate badminton and school programs",
    ],
    // Weekday rates as shown on the booking system. TODO: confirm weekend and public holiday rates.
    rates: [
      { label: "Off-peak", price: "$15", unit: "per court / hour", note: "Weekdays, before 2pm" },
      { label: "Afternoon", price: "$20", unit: "per court / hour", note: "Weekdays, 2pm – 5pm" },
      { label: "Peak", price: "$25", unit: "per court / hour", note: "Weekdays, from 5pm" },
    ],
  },

  academy: {
    // TODO: add bank transfer details (account name, BSB, account number) if you accept transfers.
    paymentInstructions:
      "Pay at the front desk before your first class. Once paid, our team will mark it as paid in your portal.",
    points: [
      "Structured training programs",
      "Junior development pathway",
      "Personal and group training",
      "Skill development for all ages",
      "Individual player assessments",
      "Flexible training schedules",
    ],
    // Six programs, copy from the academy redesign brief (Dec 2026). Each card links
    // to an existing page: the timetable, the trials & camps flow, or the contact page.
    programs: [
      {
        slug: "little-smashers",
        image: "/images/academy/little-smashers.jpg",
        name: "Little Smashers",
        audience: "Young beginners",
        summary: "Fun, confidence-building badminton sessions for young children.",
        points: ["Games-based learning", "Beginner friendly", "Builds coordination"],
        href: "/contact",
      },
      {
        slug: "junior-squad",
        image: "/images/academy/weekly-group-training.jpg",
        name: "Junior Academy Training",
        audience: "Junior development",
        summary: "Structured 10-week programs with four development levels.",
        points: ["Term programs", "Skill-level groups", "Regular assessments"],
        href: "/academy/enrol",
      },
      {
        slug: "adult-terms",
        image: "/images/academy/adults-terms.jpg",
        name: "Adult Badminton Coaching",
        audience: "Adults",
        summary: "Improve your technique, movement and match confidence.",
        points: ["Beginner to intermediate", "Term-based", "Social and supportive"],
        href: "/academy/enrol",
      },
      {
        slug: "personal-training",
        image: "/images/academy/personal-training-2.jpg",
        name: "Personal Training",
        audience: "All skill levels",
        summary: "Individual coaching tailored to your development goals.",
        points: ["Tailored to your game", "One-on-one or small group", "Flexible times"],
        href: "/contact",
      },
      {
        slug: "sparring",
        image: "/images/academy/sparring.jpg",
        name: "Sparring & Match Training",
        audience: "Competitive players",
        summary: "Competitive match practice and tactical development.",
        points: ["Match play focus", "Coach supervised", "Tournament prep"],
        href: "/contact",
      },
      {
        slug: "holiday-camps",
        image: "/images/academy/kids-group-training.jpg",
        name: "School Holiday Training",
        audience: "School holidays",
        summary: "More court time, more learning and more opportunities to improve.",
        points: ["School holidays", "All abilities", "Coaching and games"],
        href: "/academy/enrol#camps",
      },
    ] as Program[],

    // "Why choose our academy?" cards (claims confirmed by the academy, Dec 2026).
    benefits: [
      { icon: "award", title: "Accredited Coaches", body: "Learn from experienced and qualified badminton coaches." },
      { icon: "building", title: "Dedicated Badminton Facility", body: "Train at our dedicated nine-court badminton centre." },
      { icon: "curriculum", title: "Structured Curriculum", body: "Progress through planned 10-week junior training programs." },
      { icon: "progress", title: "Player Progress Tracking", body: "Regular skill assessments and end-of-term feedback." },
      { icon: "group", title: "Small Training Groups", body: "Train alongside players of similar ability." },
      { icon: "trophy", title: "Competitive Development", body: "Develop the skills and confidence to compete." },
    ],

    // Junior development pathway. Advanced+ is coach-invited (the Advanced Squad).
    levels: [
      { name: "Beginner", tagline: "Build the foundation", body: "Grip, coordination, basic strokes and footwork." },
      { name: "Intermediate", tagline: "Develop your game", body: "Stroke consistency, court movement and rally control." },
      { name: "Advanced", tagline: "Play with confidence", body: "Advanced techniques, speed, tactics and match play." },
      { name: "Advanced+", tagline: "Train to compete", body: "Competitive singles and doubles, tournament preparation and performance development." },
    ],

    steps: [
      { title: "Find your level", body: "Book a player assessment, or ask our coaches which level suits you." },
      { title: "Choose your training session", body: "Select a suitable day and time from our academy timetable." },
      { title: "Start your 10-week training program", body: "Follow a structured curriculum with experienced coaches." },
      { title: "Receive your progress report", body: "Understand achievements, areas for improvement and recommended next steps." },
      { title: "Progress to the next level", body: "Move through our development pathway based on coach assessments." },
    ],

    // Academy FAQs (PlayOn and progress reports confirmed by the academy, Dec 2026).
    faqs: [
      { q: "Does my child need previous badminton experience?", a: "No. Our Beginner program introduces new players to badminton." },
      { q: "How do I know which level to enrol in?", a: "Book a trial session or ask our coaching team for an assessment, and we'll recommend the right level." },
      { q: "How long is an academy term?", a: "Our regular junior academy program runs for 10 weeks, with two-hour training sessions." },
      { q: "Will I receive feedback on my child's progress?", a: "Yes. Every player receives an end-of-term assessment with development recommendations." },
      { q: "Can my child train more than once a week?", a: "Additional sessions can be arranged based on player level and class availability." },
      { q: "Do you accept PlayOn vouchers?", a: "Yes, PlayOn vouchers are accepted for academy training." },
    ],

  },

  socials: {
    points: [
      "Open to all communities, ages and skill levels",
      "Mixed and open groups welcome",
      "Suitable for regular community bookings",
      "Professional facility with front-desk support",
    ],
    // TODO: confirm social session days, times and prices.
    sessions: [
      { name: "Friday Night League", detail: "Friendly league matches to end the week. Teams and individuals welcome." },
      { name: "Open social play", detail: "Turn up, get rotated onto courts and play with people at your level." },
      { name: "Community group bookings", detail: "Regular court blocks for clubs, cultural groups and friends." },
    ],
  },

  services: {
    restringing: [
      "Best-value restringing in Queensland",
      "Same-day and express service",
      "4-knot method",
      "Wide range of strings available",
      "Bring your own string",
    ],
    // TODO: confirm which of these services are offered.
    other: [
      { name: "Corporate events", detail: "Team-building badminton with courts, equipment and optional coaching." },
      { name: "School programs", detail: "Curriculum sport, carnivals and after-school programs at a dedicated venue." },
      { name: "Birthday parties", detail: "Court time and games for kids' parties. Ask us about packages." },
    ],
  },

  club: {
    points: [
      "QBA-affiliated club recognised by Badminton Australia",
      "Safe, structured environment for junior and adult players",
      "Access to QBA-sanctioned tournaments and competitions",
      "Eligible to compete in affiliated events across Queensland and Australia",
      "Insurance cover at QBA tournaments and affiliated clubs",
      "Pathways to state squads, coaching programs and representative teams",
    ],
  },

  faqs: [
    {
      // TODO: confirm racquet hire is offered.
      q: "Do I need to bring my own racquet?",
      a: "Bring your own if you have one. If not, ask the front desk about racquet hire.",
    },
    {
      q: "How do I book a court?",
      a: "Courts can be booked instantly online. You can also call in or message us on WhatsApp.",
    },
    {
      q: "Do you accept PlayOn vouchers?",
      a: "Yes, PlayOn vouchers are accepted. Contact us to check which programs are eligible.",
    },
    {
      q: "What should I wear?",
      a: "Comfortable sportswear and non-marking indoor court shoes. Running shoes with black soles can damage the court surface.",
    },
    {
      q: "I'm a complete beginner. Where should I start?",
      a: "Try a social session or an adult term class. Our coaches and front-desk team can point you to the right level.",
    },
  ],
} as const;

export type Site = typeof site;
