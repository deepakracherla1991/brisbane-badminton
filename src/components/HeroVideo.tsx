import { site } from "@/content/site";

/**
 * Muted looping background video for the home page hero. Phones held upright get the portrait file,
 * everything else the landscape file. Hidden for visitors who prefer reduced motion (the poster photo
 * underneath shows instead). Renders nothing until a video path is set in site.heroMedia.
 */
export function HeroVideo({ poster = site.heroMedia.poster }: { poster?: string }) {
  const { videoDesktop, videoMobile } = site.heroMedia;
  if (!videoDesktop && !videoMobile) return null;
  return (
    <video
      className="absolute inset-0 h-full w-full object-cover motion-reduce:hidden"
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      poster={poster}
      aria-hidden="true"
    >
      {/* Browsers that ignore `media` on <source> play the first file, so the landscape one goes first. */}
      {videoDesktop && videoMobile && <source src={videoDesktop} type="video/mp4" media="(min-width: 768px), (orientation: landscape)" />}
      <source src={videoMobile || videoDesktop} type="video/mp4" />
    </video>
  );
}
