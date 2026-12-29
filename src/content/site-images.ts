/**
 * Every changeable photo on the website. Admins replace them in Admin → Site images (migration 0018);
 * `src` is the original, used until a new photo is uploaded or after "Use original".
 * Program card photos are changed in Admin → Programs instead.
 */
export const SITE_IMAGE_SLOTS = [
  { key: "home.hero", page: "Home", label: "Hero background (shows before the video loads, and on slow connections)", src: "/images/home/hero-poster.jpg" },
  { key: "home.court-hire", page: "Home", label: "Court hire card", src: "/images/home/court-hire.jpg" },
  { key: "home.academy", page: "Home", label: "Academy card", src: "/images/academy/academyhome.jpg" },
  { key: "home.socials", page: "Home", label: "Socials card", src: "/images/socials/socials-2.jpg" },

  { key: "about.hero", page: "About", label: "Page background", src: "/images/gallery/courts3.jpg" },
  { key: "about.venue", page: "About", label: "Venue photo", src: "/images/gallery/building.jpg" },
  { key: "gallery.1", page: "About", label: "Gallery photo 1 (large)", src: "/images/gallery/courts1.jpg" },
  { key: "gallery.2", page: "About", label: "Gallery photo 2", src: "/images/academy/academy27jan.jpg" },
  { key: "gallery.3", page: "About", label: "Gallery photo 3", src: "/images/home/home2.jpg" },
  { key: "gallery.4", page: "About", label: "Gallery photo 4", src: "/images/socials/fbwall.jpg" },
  { key: "gallery.5", page: "About", label: "Gallery photo 5", src: "/images/gallery/location-building.jpg" },
  { key: "gallery.6", page: "About", label: "Gallery photo 6", src: "/images/academy/training2.jpg" },
  { key: "gallery.7", page: "About", label: "Gallery photo 7", src: "/images/gallery/pro-shop2.jpg" },
  { key: "gallery.8", page: "About", label: "Gallery photo 8", src: "/images/coaches/pavan.jpg" },

  { key: "court-hire.hero", page: "Court hire", label: "Page background", src: "/images/gallery/courts1.jpg" },

  { key: "academy.hero", page: "Academy", label: "Page background", src: "/images/academy/training2.jpg" },
  { key: "academy.facility-1", page: "Academy", label: "Facility photo 1", src: "/images/gallery/courts1.jpg" },
  { key: "academy.facility-2", page: "Academy", label: "Facility photo 2", src: "/images/gallery/courts3.jpg" },
  { key: "academy.facility-3", page: "Academy", label: "Facility photo 3", src: "/images/academy/training2.jpg" },
  { key: "academy.facility-4", page: "Academy", label: "Facility photo 4", src: "/images/gallery/building.jpg" },
  { key: "enrol.hero", page: "Academy", label: "Enrol page background", src: "/images/academy/training2.jpg" },

  { key: "socials.hero", page: "Socials", label: "Page background", src: "/images/home/home1.jpg" },
  { key: "socials.photo", page: "Socials", label: "Group photo", src: "/images/socials/fbwall.jpg" },

  { key: "services.hero", page: "Services", label: "Page background", src: "/images/home/home3.jpg" },
  { key: "services.restringing", page: "Services", label: "Restringing photo", src: "/images/home/restringing.jpg" },

  { key: "club.hero", page: "Club", label: "Page background", src: "/images/club/club.jpg" },
  { key: "club.photo", page: "Club", label: "Club members photo", src: "/images/club/club-banner.jpg" },

  { key: "pro-shop.hero", page: "Pro shop", label: "Page background", src: "/images/gallery/pro-shop2.jpg" },
  { key: "events.hero", page: "Events & tournaments", label: "Page background", src: "/images/gallery/courts-landscape.jpg" },
  { key: "pro-shop.banner", page: "Pro shop", label: "Wide shop photo", src: "/images/gallery/pro-shop2.jpg" },

  { key: "contact.hero", page: "Contact", label: "Page background", src: "/images/gallery/location-building.jpg" },
  { key: "contact.building", page: "Contact", label: "Building photo", src: "/images/gallery/building.jpg" },
] as const;

export type SiteImageKey = (typeof SITE_IMAGE_SLOTS)[number]["key"];
export const SITE_IMAGE_BUCKET = "site-images";
