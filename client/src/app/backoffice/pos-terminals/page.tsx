'use client';

import { useCallback, useEffect, useState } from 'react';

interface Terminal {
  requestId: string;
  terminalId: string;
  terminalName: string;
  status: string;
  requestedAt: string;
  decidedAt?: string | null;
}

export default function POSTerminalsPage() {
  const [terminals, setTerminals] = useState<Terminal[]>([]);
  const [pin, setPin] = useState('');
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState('');

  const loadTerminals = useCallback(async () => {
    try {
      const response = await fetch('/api/gateway/terminals', {
        cache: 'no-store',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Could not load terminals.');
      }

      setTerminals(data.terminals || []);
      setAuthenticated(true);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load terminals.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    async function initialize() {
      try {
        const response = await fetch('/api/gateway', {
          cache: 'no-store',
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.message || 'Gateway connection failed.');
        }

        if (data.authenticated) {
          await loadTerminals();
        } else {
          setAuthenticated(false);
          setLoading(false);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gateway connection failed.');
        setLoading(false);
      }
    }

    initialize();
  }, [loadTerminals]);

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSigningIn(true);
    setError('');

    try {
      const response = await fetch('/api/gateway', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ pin }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Administrator login failed.');
      }

      setPin('');
      await loadTerminals();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Administrator login failed.');
    } finally {
      setSigningIn(false);
    }
  }

  const pending = terminals.filter(terminal => terminal.status === 'PENDING_APPROVAL');

  const approved = terminals.filter(terminal => terminal.status === 'APPROVED');

  const rejected = terminals.filter(terminal => terminal.status === 'REJECTED');

  if (loading) {
    return <div className="p-6">Connecting to shop Gateway...</div>;
  }

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">POS Terminals</h1>
        <p className="mt-2 text-sm text-slate-600">
          Manage registered POS terminals and registration requests.
        </p>
      </div>

      {!authenticated ? (
        <div className="max-w-md rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">
            Gateway Administrator Login
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            Enter your Gateway administrator PIN to manage shop terminals.
          </p>

          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <input
              type="password"
              value={pin}
              onChange={event => setPin(event.target.value)}
              placeholder="Administrator PIN"
              inputMode="numeric"
              minLength={8}
              maxLength={12}
              pattern="[0-9]{8,12}"
              required
              className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
            />

            <button
              type="submit"
              disabled={signingIn}
              className="w-full rounded-lg bg-slate-900 px-4 py-3 font-semibold text-white disabled:opacity-50"
            >
              {signingIn ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border bg-white p-5">
              <p className="text-sm text-slate-500">Approved</p>
              <p className="mt-2 text-3xl font-bold text-green-700">{approved.length}</p>
            </div>

            <div className="rounded-xl border bg-white p-5">
              <p className="text-sm text-slate-500">Waiting for Approval</p>
              <p className="mt-2 text-3xl font-bold text-amber-600">{pending.length}</p>
            </div>

            <div className="rounded-xl border bg-white p-5">
              <p className="text-sm text-slate-500">Rejected</p>
              <p className="mt-2 text-3xl font-bold text-red-600">{rejected.length}</p>
            </div>
          </div>

          <div className="rounded-xl border bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
              <h2 className="font-semibold text-slate-900">Registered Terminals</h2>

              <button
                onClick={loadTerminals}
                className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-slate-50"
              >
                Refresh
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-4">Terminal Name</th>
                    <th className="px-5 py-4">Terminal ID</th>
                    <th className="px-5 py-4">Requested</th>
                    <th className="px-5 py-4">Status</th>
                  </tr>
                </thead>

                <tbody className="divide-y">
                  {terminals.map(terminal => (
                    <tr key={terminal.requestId}>
                      <td className="px-5 py-4 font-medium">{terminal.terminalName}</td>

                      <td className="px-5 py-4 text-slate-500">{terminal.terminalId}</td>

                      <td className="px-5 py-4 text-slate-500">
                        {terminal.requestedAt
                          ? new Date(terminal.requestedAt).toLocaleString()
                          : '—'}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            terminal.status === 'APPROVED'
                              ? 'bg-green-100 text-green-700'
                              : terminal.status === 'REJECTED'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {terminal.status === 'PENDING_APPROVAL'
                            ? 'Waiting'
                            : terminal.status}
                        </span>
                      </td>
                    </tr>
                  ))}

                  {terminals.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-5 py-10 text-center text-slate-500">
                        No registered terminals found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}
        </>
      )}
    </div>
  );
}
