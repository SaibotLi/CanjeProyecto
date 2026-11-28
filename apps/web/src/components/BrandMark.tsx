/** The Cards platform mark; never a substitute for a merchant's own logo. */
export function BrandMark({size = 36, className}: {size?: number; className?: string}) {
  return <img src="/icons/app.svg" alt="" width={size} height={size} className={className} decoding="async" />
}
