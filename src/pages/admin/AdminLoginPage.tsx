import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { useStore } from '@/src/context/StoreContext';
import { dataService } from '@/src/lib/dataService';

export function AdminLoginPage(): React.ReactElement {
  const { session, signIn, signInAdminPasscode, claimAdminPasscode } = useStore();
  const navigate = useNavigate();
  const isSupabase = dataService.isLiveSupabase();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authStatus, setAuthStatus] = useState<{
    passcodeConfigured: boolean;
    claimed: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isSupabase) {
      dataService
        .getAdminAuthStatus()
        .then(setAuthStatus)
        .catch(() => setAuthStatus({ passcodeConfigured: false, claimed: false }));
    }
  }, [isSupabase]);

  if (session.role === 'admin') {
    return <Navigate to="/operator" replace />;
  }

  const needsFirstRunClaim =
    !isSupabase && authStatus !== null && !authStatus.passcodeConfigured && !authStatus.claimed;

  const handleSupabaseSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setLoading(true);
    try {
      const nextSession = await signIn(email.trim(), password);
      if (nextSession.role === 'admin') {
        toast.success('Authenticated');
        navigate('/operator', { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasscodeSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (needsFirstRunClaim && password !== confirmPassword) {
      toast.error('Passcodes do not match.');
      return;
    }
    setLoading(true);
    try {
      if (needsFirstRunClaim) {
        await claimAdminPasscode(password);
        toast.success('Operator passcode claimed');
      } else {
        await signInAdminPasscode(password);
        toast.success('Operator session authenticated');
      }
      navigate('/operator', { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
            <Lock className="h-3.5 w-3.5" />
            <span>OPERATOR ACCESS</span>
          </div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            {needsFirstRunClaim ? 'Set Initial Operator Passcode' : 'Operator Sign-In'}
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            {isSupabase
              ? 'Authenticate with an authorized administrator account.'
              : needsFirstRunClaim
              ? 'No operator passcode is configured yet. Create a passcode (minimum 8 characters) to lock and protect the operations console.'
              : 'Enter the server-configured operator passcode to access the operations console.'}
          </p>
        </div>

        {isSupabase ? (
          <form onSubmit={handleSupabaseSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="op-email">Administrator Email</Label>
              <Input
                id="op-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="op-password">Password</Label>
              <Input
                id="op-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>
        ) : (
          <form onSubmit={handlePasscodeSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="op-passcode">
                {needsFirstRunClaim ? 'Create Operator Passcode' : 'Operator Passcode'}
              </Label>
              <Input
                id="op-passcode"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
              />
            </div>

            {needsFirstRunClaim && (
              <div className="space-y-1.5">
                <Label htmlFor="op-passcode-confirm">Confirm Passcode</Label>
                <Input
                  id="op-passcode-confirm"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  minLength={8}
                  required
                />
              </div>
            )}

            <Button type="submit" className="w-full" disabled={loading || authStatus === null}>
              {loading
                ? 'Verifying...'
                : needsFirstRunClaim
                ? 'Claim Operator Passcode & Enter'
                : 'Sign In'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
