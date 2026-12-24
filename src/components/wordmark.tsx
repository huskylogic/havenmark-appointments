/**
 * The Havenmark Appointments name, set like the Havenmark Software and Havenmark Games
 * wordmarks: HAVENMARK in bold capitals, the product name under it, spaced
 * out, in the brand orange.
 */
export default function Wordmark({ size = 24 }: { size?: number }) {
  return (
    <span className="wordmark" aria-label="Havenmark Appointments">
      {/* A tiny SVG: nothing for next/image to optimize. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/havenmark-mark.svg" alt="" width={size} height={size} style={{ width: size, height: size }} />
      <span aria-hidden="true">
        <b>Havenmark</b>
        <i>Appointments</i>
      </span>
    </span>
  );
}
