type Props = { disabled: boolean; starting: boolean; onClick: () => void }

export function GoogleSignInButton({ disabled, starting, onClick }: Props) {
  return <button className="google-sign-in" type="button" disabled={disabled} aria-busy={starting} onClick={onClick}>
    <svg aria-hidden="true" viewBox="0 0 18 18" width="20" height="20">
      <path fill="#4285F4" d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.715v2.258h2.909c1.702-1.568 2.683-3.879 2.683-6.613Z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.468-.806 5.957-2.182l-2.909-2.258c-.806.54-1.837.859-3.048.859-2.344 0-4.328-1.584-5.036-3.711H.957v2.331A9 9 0 0 0 9 18Z" />
      <path fill="#FBBC05" d="M3.964 10.708a5.414 5.414 0 0 1 0-3.416V4.961H.957a9 9 0 0 0 0 8.078l3.007-2.331Z" />
      <path fill="#EA4335" d="M9 3.581c1.321 0 2.508.454 3.441 1.346l2.582-2.582C13.464.891 11.426 0 9 0A9 9 0 0 0 .957 4.961l3.007 2.331C4.672 5.165 6.656 3.581 9 3.581Z" />
    </svg>
    {starting ? 'Abriendo Google…' : 'Continuar con Google'}
  </button>
}
