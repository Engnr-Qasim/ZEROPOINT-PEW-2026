import type { ReactNode } from 'react'

export function Provenance({ kind, children }: {
  kind: 'synthetic' | 'modeled' | 'reference' | 'illustrative' | 'verified' | 'private' | 'live'
  children?: ReactNode
}) {
  return <span className="provenance" data-kind={kind}>{children ?? kind}</span>
}
