'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  BentoCard,
  FintechBadge,
  FintechButton,
  FintechIcon,
  FintechInput,
} from '@/components/pos/bento';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api';

const REASONS: Record<string, string> = {
  idle: 'You were logged out after 15 minutes of inactivity.',
  expired: 'Your session has expired. Please log in again.',
};

export default function LoginPage() {
  const { user, ready, login } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const containerRef = useRef<HTMLElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get('reason');
    if (reason && REASONS[reason]) setNotice(REASONS[reason]);
  }, []);

  useEffect(() => {
    if (ready && user) router.replace(user.mustChangePassword ? '/change-password' : '/dashboard');
  }, [ready, user, router]);

  useEffect(() => {
    const container = containerRef.current;
    const glow = glowRef.current;
    if (!container || !glow) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const RADIUS = 230;
    const target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };
    let visible = false;
    let rafId = 0;

    const renderFrame = () => {
      rafId = 0;
      current.x += (target.x - current.x) * 0.14;
      current.y += (target.y - current.y) * 0.14;
      glow.style.transform = `translate3d(${current.x - RADIUS}px, ${current.y - RADIUS}px, 0)`;

      if (Math.abs(target.x - current.x) > 0.2 || Math.abs(target.y - current.y) > 0.2) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      target.x = x;
      target.y = y;

      if (!visible) {
        visible = true;
        current.x = x;
        current.y = y;
        glow.style.transform = `translate3d(${x - RADIUS}px, ${y - RADIUS}px, 0)`;
        glow.style.opacity = '1';
      }
      if (!rafId) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const onPointerLeave = () => {
      visible = false;
      glow.style.opacity = '0';
    };

    container.addEventListener('pointermove', onPointerMove, { passive: true });
    container.addEventListener('pointerleave', onPointerLeave);
    return () => {
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const u = await login(username.trim(), password);
      router.replace(u.mustChangePassword ? '/change-password' : '/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Cannot reach the server. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main
      ref={containerRef}
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0B0F14] px-4 py-10 text-[#F1F5F9]"
    >
      {/* Architectural Fintech Backdrop: subtle dot matrix + controlled ambient glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage: 'radial-gradient(#273442 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
        aria-hidden="true"
      />
      <div
        ref={glowRef}
        className="pointer-events-none absolute left-0 top-0 z-0 h-[460px] w-[460px] rounded-full opacity-0 blur-2xl transition-opacity duration-300 will-change-transform"
        style={{
          background:
            'radial-gradient(circle, rgba(56, 189, 248, 0.24) 0%, rgba(56, 189, 248, 0.11) 34%, rgba(34, 197, 94, 0.04) 56%, transparent 72%)',
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -left-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-[#38BDF8]/12 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-40 right-[-6rem] h-[30rem] w-[30rem] rounded-full bg-[#22C55E]/[0.07] blur-3xl"
        aria-hidden="true"
      />

      <div className="relative z-10 grid w-full max-w-6xl items-center gap-6 lg:grid-cols-12 lg:gap-8">
        {/* LEFT COLUMN: Attention-Grabbing Fintech Bento Overview */}
        <section className="space-y-6 lg:col-span-7">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2.5 rounded-full border border-[#273442] bg-[#151D27]/90 px-3.5 py-1.5 shadow-sm">
              <span className="flex h-2 w-2 rounded-full bg-[#22C55E]" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wider text-[#38BDF8]">
                Unified Store Operations
              </span>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-[#F1F5F9] sm:text-4xl lg:text-[2.65rem] lg:leading-[1.12]">
              Inventory and POS{' '}
              <span className="text-[#38BDF8]">System</span>
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-[#94A3B8] sm:text-base">
              Built for fast counter checkouts, real-time stock control, shift drawer reconciliation, and audited store reporting.
            </p>
          </div>

          {/* Bento Showcase Grid */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <BentoCard className="relative overflow-hidden p-5 sm:col-span-2">
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#38BDF8]/50 to-transparent"
                aria-hidden="true"
              />
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/10 text-[#38BDF8]">
                    <FintechIcon.Cart className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-[#F1F5F9]">POS Checkout &amp; Shift Terminal</h2>
                      <FintechBadge tone="accent">Cashier</FintechBadge>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                      Barcode scanning, held transactions, Senior/PWD &amp; promo discounts, cash and cashless payments, thermal receipt reprints, and drawer closing.
                    </p>
                  </div>
                </div>
              </div>
            </BentoCard>

            <BentoCard className="p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#22C55E]/30 bg-[#22C55E]/10 text-[#22C55E]">
                  <FintechIcon.Box className="h-4 w-4" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-[#F1F5F9]">Inventory Control</h2>
                    <FintechBadge tone="success">Staff</FintechBadge>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                    Supplier stock-in deliveries, shelf adjustments, live stock thresholds, and movement history.
                  </p>
                </div>
              </div>
            </BentoCard>

            <BentoCard className="p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#F59E0B]">
                  <FintechIcon.ShieldCheck className="h-4 w-4" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-[#F1F5F9]">Admin &amp; Audit</h2>
                    <FintechBadge tone="warning">Owner</FintechBadge>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                    Void/refund approvals, CSV &amp; PDF exports, SMS alerts, discount codes, and immutable audit logs.
                  </p>
                </div>
              </div>
            </BentoCard>
          </div>

          {/* Security Strip */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-[#273442] bg-[#10161D]/90 px-4 py-3 text-xs text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5">
              <FintechIcon.Lock className="h-3.5 w-3.5 text-[#38BDF8]" />
              <span>Role-Based Access Control</span>
            </span>
            <span className="hidden h-3 w-px bg-[#273442] sm:inline-block" aria-hidden="true" />
            <span className="inline-flex items-center gap-1.5">
              <FintechIcon.Clock className="h-3.5 w-3.5 text-[#22C55E]" />
              <span>15-Min Idle Auto-Lock</span>
            </span>
            <span className="hidden h-3 w-px bg-[#273442] sm:inline-block" aria-hidden="true" />
            <span className="inline-flex items-center gap-1.5">
              <FintechIcon.FileText className="h-3.5 w-3.5 text-[#F59E0B]" />
              <span>Audited Operations</span>
            </span>
          </div>
        </section>

        {/* RIGHT COLUMN: Spotlight Staff Sign-In Card */}
        <section className="lg:col-span-5">
          <BentoCard className="relative overflow-hidden border-[#273442] bg-[#151D27] shadow-[0_24px_64px_-20px_rgba(0,0,0,0.85)]">
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#38BDF8] to-transparent"
              aria-hidden="true"
            />

            <div className="border-b border-[#273442] bg-[#10161D]/60 px-6 py-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#38BDF8]/35 bg-[#38BDF8]/12 text-[#38BDF8]">
                    <FintechIcon.Lock className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-lg font-semibold tracking-tight text-[#F1F5F9]">Staff Sign In</h2>
                    <p className="text-xs text-[#94A3B8]">Log in with your staff account</p>
                  </div>
                </div>
                <FintechBadge tone="neutral">Terminal</FintechBadge>
              </div>
            </div>

            <div className="p-6">
              <form onSubmit={onSubmit} className="space-y-4">
                {notice && (
                  <p role="status" className="rounded-xl border border-[#38BDF8]/35 bg-[#38BDF8]/12 px-3.5 py-2.5 text-sm text-[#E0F2FE]">
                    {notice}
                  </p>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="username" className="text-[#CBD5E1]">Username</Label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]">
                      <FintechIcon.User />
                    </span>
                    <FintechInput
                      id="username"
                      autoComplete="username"
                      autoFocus
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Enter your username"
                      className="h-12 pl-10"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password" className="text-[#CBD5E1]">Password</Label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]">
                      <FintechIcon.Lock />
                    </span>
                    <FintechInput
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="h-12 pl-10 pr-11"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#94A3B8] transition-colors hover:bg-[#1B2633] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
                    >
                      {showPassword ? <FintechIcon.EyeOff /> : <FintechIcon.Eye />}
                    </button>
                  </div>
                </div>

                {error && (
                  <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-3.5 py-2.5 text-sm text-[#FCA5A5]">
                    {error}
                  </p>
                )}

                <FintechButton
                  type="submit"
                  variant="primary"
                  size="xl"
                  className="mt-2 h-12 w-full gap-2 text-base shadow-[0_8px_24px_-6px_rgba(56,189,248,0.45)]"
                  disabled={busy}
                >
                  <span>{busy ? 'Logging in…' : 'Log in'}</span>
                  {!busy && <FintechIcon.ArrowRight />}
                </FintechButton>
              </form>

              <div className="mt-5 flex items-center justify-between border-t border-[#273442] pt-4 text-xs text-[#94A3B8]">
                <span>Workspace auto-routes by role</span>
                <span className="font-medium text-[#CBD5E1]">Admin · Inventory · Cashier</span>
              </div>
            </div>
          </BentoCard>
        </section>
      </div>
    </main>
  );
}
