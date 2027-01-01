'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { LoaderCircle } from 'lucide-react'
import { browserClient } from '@/lib/supabase/browser'

export default function Login({recoveryEnabled=false}:{recoveryEnabled?:boolean}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signup, setSignup] = useState(false)
  const [forgot, setForgot] = useState(false)
  const [busy, setBusy] = useState(false)
  const [redirecting, setRedirecting] = useState(false)
  const [notice, setNotice] = useState('')
  const router = useRouter()

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    if (signup && !forgot && password.length < 12) {
      setNotice('Use at least 12 characters for your new password.')
      return
    }
    setBusy(true)
    setRedirecting(false)
    setNotice('')
    try {
      if (forgot) {
        const res = await fetch('/api/auth/forgot-password', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email})})
        setNotice(res.ok ? 'If an account exists, check your inbox for a recovery link.' : 'Password recovery is currently unavailable. Please try again later.')
        setBusy(false)
        return
      }
      const supabase = browserClient()
      const { data, error } = signup
        ? await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: window.location.origin + '/auth/callback' },
          })
        : await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error

      if (signup && !data.session) {
        setNotice('Check your email to confirm your account, then sign in.')
        setBusy(false)
      } else {
        // Keep the loading indicator visible while Next.js loads the dashboard.
        setRedirecting(true)
        router.replace('/dashboard')
        router.refresh()
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Authentication failed')
      setRedirecting(false)
      setBusy(false)
    }
  }

  const loadingText = redirecting
    ? 'Opening your workspace…'
    : forgot ? 'Requesting recovery…' : signup
      ? 'Creating your account…'
      : 'Signing you in…'

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-3xl border bg-white p-9 shadow-xl">
        <Link href="/" className="text-sm font-bold text-indigo-600">← AI Lead Agent</Link>
        <h1 className="mt-8 text-3xl font-bold">{forgot ? 'Recover your account' : signup ? 'Create your account' : 'Welcome back'}</h1>
        <p className="mt-2 text-slate-500">
          {forgot ? 'Enter your registered email address.' : signup ? 'Start your AI lead management workspace.' : 'Sign in to manage your leads.'}
        </p>
        <form onSubmit={submit} aria-busy={busy} className="mt-8 flex flex-col gap-4">
          <label className="flex flex-col gap-2 text-sm font-medium">
            Email
            <input type="email" autoComplete="email" required disabled={busy}
              value={email} onChange={e => setEmail(e.target.value)} />
          </label>
          {!forgot && <label className="flex flex-col gap-2 text-sm font-medium">
            Password
            <input type="password" minLength={signup ? 12 : undefined}
              autoComplete={signup ? 'new-password' : 'current-password'}
              required disabled={busy} value={password}
              onChange={e => setPassword(e.target.value)} />
            {signup && <span className="text-sm text-slate-500">Use at least 12 characters.</span>}
          </label>}
          <button type="submit" disabled={busy}
            className="mt-2 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-indigo-600 p-3 font-semibold text-white disabled:cursor-wait disabled:opacity-75">
            {busy ? (
              <>
                <LoaderCircle aria-hidden="true" size={19} className="animate-spin" />
                <span>{loadingText}</span>
              </>
            ) : forgot ? 'Send recovery link' : signup ? 'Create account' : 'Sign in'}
          </button>
        </form>
        {notice && <p role="alert" className="mt-4 rounded-lg bg-slate-100 p-3 text-sm">{notice}</p>}
        {recoveryEnabled && !signup && !forgot && <button type="button" disabled={busy} className="mt-4 block text-sm font-medium text-indigo-600" onClick={()=>{setForgot(true);setPassword('');setNotice('')}}>Forgot password?</button>}
        <button type="button" disabled={busy}
          className="mt-4 text-sm font-medium text-indigo-600 disabled:opacity-50"
          onClick={() => { if(forgot){setForgot(false)}else{setSignup(!signup)} setPassword('');setNotice('') }}>
          {forgot ? 'Return to sign in' : signup ? 'Already registered? Sign in' : 'New here? Create an account'}
        </button>
      </div>
    </main>
  )
}
