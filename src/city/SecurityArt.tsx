type ArtKind = 'welcome' | 'mail' | 'key' | 'success'

export function SecurityArt({ kind }: { kind: ArtKind }) {
  const success = kind === 'success'
  const ink = success ? '#b7e7c8' : '#d5e6f8'
  const tile = success ? '#315245' : '#3b506a'
  return <svg className="security-art" viewBox="0 0 280 150" aria-hidden="true">
    <rect width="280" height="150" rx="18" fill={success ? '#293e36' : '#313e50'}/>
    <circle cx="140" cy="75" r="58" fill={tile}/>
    <circle cx="140" cy="75" r="66" fill="none" stroke={ink} opacity=".25"/>
    <path d="M38 72h12m-6-6v12m186 8h12m-6-6v12M72 37h8m-4-4v8m126 80h8m-4-4v8" stroke={ink} strokeLinecap="round" opacity=".62"/>
    <circle cx="61" cy="109" r="3" fill={ink} opacity=".52"/>
    <circle cx="216" cy="42" r="3" fill={ink} opacity=".52"/>
    {kind === 'mail' ? <>
      <rect x="99" y="48" width="82" height="55" rx="10" fill="#d5e6f8"/>
      <path d="m104 54 36 26 36-26m-70 43 23-23m45 23-23-23" fill="none" stroke="#536d8d" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/>
      <circle cx="180" cy="99" r="14" fill="#375b85" stroke="#d5e6f8" strokeWidth="2"/>
      <path d="m174 99 4 4 8-8" fill="none" stroke="#f6f9fd" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
    </> : kind === 'key' ? <>
      <rect x="112" y="67" width="56" height="43" rx="11" fill="#d5e6f8"/>
      <path d="M123 67V55a17 17 0 0 1 34 0v12" fill="none" stroke="#d5e6f8" strokeWidth="7"/>
      <circle cx="140" cy="86" r="4.5" fill="#375b85"/>
      <path d="M140 88v8" stroke="#375b85" strokeWidth="4" strokeLinecap="round"/>
    </> : <>
      <path d="M140 34c10 8 22 13 36 17v24c0 22-14 36-36 46-22-10-36-24-36-46V51c14-4 26-9 36-17Z" fill={ink}/>
      <path d="M140 45c8 6 17 10 26 13v17c0 16-9 27-26 36-17-9-26-20-26-36V58c9-3 18-7 26-13Z" fill={success ? '#3f7459' : '#5278a3'}/>
      <path d="m126 76 10 10 19-21" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"/>
    </>}
  </svg>
}
