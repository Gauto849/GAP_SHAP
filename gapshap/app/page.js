// app/page.tsx
import { auth, signIn , signOut } from "../auth"
import Link from "next/link"

export default async function HomePage() {
  // Check the session server-side
  const session = await auth()

  return (
    <div style={{ padding: '40px', fontFamily: 'sans-serif', color: 'black' }}>
      <h1>Gapshap Landing Page Skeleton (v5)</h1>
      <hr />

      {session ? (
        /* State 1: User is already authenticated */
        <div style={{ border: '1px solid black', padding: '20px', marginTop: '20px', maxWidth: '500px' }}>
          <p>Logged in as: <strong>{session.user?.email}</strong></p>
          
          <div style={{ display: 'flex', gap: '10px', marginTop: '15px' }}>
            <Link href="/chat">
              <button style={{ padding: '10px 20px', cursor: 'pointer' }}>
                Enter Chat Workspace →
              </button>
            </Link>

            {/* Server action form to sign out */}
            <form
              action={async () => {
                'use server'
                await signOut({ redirectTo: "/" })
              }}
            >
              <button 
                type="submit" 
                style={{ padding: '10px 20px', cursor: 'pointer', background: 'none', border: '1px solid black' }}
              >
                Sign Out
              </button>
            </form>
          </div>
        </div>
      ) : (
        /* State 2: User is a guest (Unauthenticated) */
        <div style={{ border: '1px dashed black', padding: '20px', marginTop: '20px', maxWidth: '400px' }}>
          <h3>Join Gapshap</h3>
          <p style={{ fontSize: '14px', color: '#555' }}>Select an authentication provider:</p>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '15px' }}>
            
            {/* Server action form for Google Sign-In */}
            <form
              action={async () => {
                'use server'
                await signIn("google", { redirectTo: "/chat" })
              }}
            >
              <button 
                type="submit" 
                style={{ width: '100%', padding: '12px', cursor: 'pointer', textAlign: 'left', border: '1px solid black', background: '#fff' }}
              >
                [G] Sign in with Google
              </button>
            </form>
            
            {/* Server action form for GitHub Sign-In */}
            <form
              action={async () => {
                'use server'
                await signIn("github", { redirectTo: "/chat" })
              }}
            >
              <button 
                type="submit" 
                style={{ width: '100%', padding: '12px', cursor: 'pointer', textAlign: 'left', border: '1px solid black', background: '#fff' }}
              >
                [🐙] Sign in with GitHub
              </button>
            </form>

          </div>
        </div>
      )}
    </div>
  )
}