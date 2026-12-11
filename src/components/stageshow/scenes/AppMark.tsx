/** The app's logo as a notification icon in the demo phones: one 20px picture inside a scaled illustration. */
export function AppMark() {
  // eslint-disable-next-line @next/next/no-img-element -- a 20px icon inside a CSS-scaled demo stage; next/image would add a wrapper and a loader for nothing.
  return <img src="/logo-mark.png" alt="" width={20} height={20} style={{ borderRadius: 5 }} />;
}
