import React, { useState } from 'react';
import { ArrowRight, Database, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import type { Owner } from '../types/crm';
import { OWNERS } from '../data/initialData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface LoginScreenProps {
  onAuthenticated: (user: Owner) => void;
}

function buildInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function translateAuthError(raw: string): string {
  const msg = raw.toLowerCase();
  if (msg.includes('rate limit')) {
    return 'Limite de envio de e-mails atingido no momento. Aguarde alguns minutos ou desative a confirmação por e-mail no Supabase.';
  }
  if (msg.includes('invalid login credentials') || msg.includes('invalid credentials')) {
    return 'E-mail ou senha incorretos. Confira os dados e tente novamente.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada ou confirme o usuário no Supabase.';
  }
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return 'Este e-mail já está cadastrado. Use a aba "Entrar" para acessar sua conta.';
  }
  if (msg.includes('password should be at least') || msg.includes('weak password')) {
    return 'A senha precisa ter pelo menos 6 caracteres.';
  }
  if (msg.includes('unable to validate email') || msg.includes('invalid email')) {
    return 'Informe um endereço de e-mail válido.';
  }
  if (msg.includes('signups not allowed') || msg.includes('signup is disabled')) {
    return 'O cadastro de novos colaboradores está desativado nas configurações do Supabase.';
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'Não foi possível conectar ao servidor de autenticação. Verifique sua internet e tente novamente.';
  }
  return 'Não foi possível concluir a autenticação. Tente novamente em instantes.';
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('Executivo de Prospecção');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    if (!email.trim() || !password.trim()) {
      setError('Preencha e-mail e senha.');
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      // Fallback local para operar imediatamente antes de conectar o Supabase
      const matched = OWNERS.find(
        (o) => o.email.toLowerCase() === email.trim().toLowerCase()
      );
      const displayName =
        mode === 'signup' && fullName.trim()
          ? fullName.trim()
          : matched?.name ?? email.split('@')[0];
      onAuthenticated({
        id: matched?.id ?? `local-${Date.now()}`,
        name: displayName,
        shortName: displayName.split(' ')[0],
        role: mode === 'signup' ? role : matched?.role ?? 'Prospecção B2B',
        email: email.trim(),
        avatarUrl: '',
        initials: matched?.initials ?? buildInitials(displayName),
      });
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        if (!fullName.trim()) {
          setError('Informe seu nome completo para criar a conta.');
          setLoading(false);
          return;
        }
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              role: role.trim() || 'Prospecção B2B',
            },
          },
        });
        if (signUpErr) throw signUpErr;

        if (data.user) {
          const initials = buildInitials(fullName.trim());
          await supabase.from('profiles').upsert({
            id: data.user.id,
            name: fullName.trim(),
            short_name: fullName.trim().split(' ')[0],
            role: role.trim() || 'Prospecção B2B',
            email: email.trim(),
            initials,
          });
        }

        if (!data.session) {
          setInfo(
            'Conta criada! Verifique seu e-mail para confirmar o acesso antes de entrar.'
          );
          setMode('login');
          setLoading(false);
          return;
        }

        if (data.user) {
          const cleanName = fullName.trim();
          onAuthenticated({
            id: data.user.id,
            name: cleanName,
            shortName: cleanName.split(' ')[0],
            role: role.trim() || 'Prospecção B2B',
            email: data.user.email ?? email.trim(),
            avatarUrl: '',
            initials: buildInitials(cleanName),
          });
        }
      } else {
        const { data, error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;

        if (data.user) {
          const metaName =
            (data.user.user_metadata?.full_name as string) ||
            email.split('@')[0];
          const metaRole =
            (data.user.user_metadata?.role as string) || 'Prospecção B2B';
          onAuthenticated({
            id: data.user.id,
            name: metaName,
            shortName: metaName.split(' ')[0],
            role: metaRole,
            email: data.user.email ?? email.trim(),
            avatarUrl: '',
            initials: buildInitials(metaName),
          });
        }
      }
    } catch (err) {
      const raw =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : '';
      setError(raw ? translateAuthError(raw) : 'Não foi possível autenticar.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemoLogin = (owner: Owner) => {
    onAuthenticated(owner);
  };

  return (
    <div className="bg-hero-grid flex min-h-dvh w-full text-[#FAFAFA]">
      {/* Left Architectural Column */}
      <div className="hidden w-[44%] flex-col justify-between border-r border-[#222226] bg-[#0E0E11]/55 p-10 backdrop-blur-[2px] lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#A3E635] text-[#09090B]">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M4 3.5V12.5H12"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="11.5" cy="4.5" r="1.5" fill="#09090B" />
            </svg>
          </div>
          <div className="leading-tight">
            <span className="block font-semibold tracking-tight text-[#FAFAFA] text-[15px]">
              LabThec
            </span>
            <span className="block text-[10px] font-medium uppercase tracking-wider text-[#A3E635]">
              Magalhães
            </span>
          </div>
        </div>

        <div className="space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#27272A] bg-[#141417] px-3 py-1 text-xs text-[#A1A1AA]">
            <span className="h-2 w-2 rounded-full bg-[#A3E635]" />
            <span>Sistema de Prospecção B2B</span>
          </div>

          <h1 className="text-3xl font-semibold leading-tight text-[#FAFAFA]">
            Do primeiro contato ao contrato assinado, com precisão.
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-[#A1A1AA]">
            Organize sua operação comercial em tempo real: qualifique contas
            estratégicas, acompanhe visitas e testes grátis e escale a
            conversão da sua equipe.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 border-t border-[#222226] pt-6 text-xs">
          <div>
            <p className="font-tabular font-semibold text-[#A3E635]">Pipeline</p>
            <p className="mt-0.5 text-[#71717A]">Funil visual por etapa</p>
          </div>
          <div>
            <p className="font-tabular font-semibold text-[#38BDF8]">Aquisição</p>
            <p className="mt-0.5 text-[#71717A]">Visitas e testes grátis</p>
          </div>
          <div>
            <p className="font-tabular font-semibold text-[#A78BFA]">Operação</p>
            <p className="mt-0.5 text-[#71717A]">Equipe sincronizada</p>
          </div>
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex flex-1 flex-col items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-[400px] space-y-6">
          {/* Mobile Brand */}
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#A3E635] text-[#09090B] font-bold text-xs">
              L
            </div>
            <span className="font-semibold text-[#FAFAFA]">
              LabThec Magalhães
            </span>
          </div>

          <div className="rounded-xl border border-[#222226] bg-[#141417] p-6 shadow-2xl">
            <div className="mb-5">
              <h2 className="text-lg font-semibold text-[#FAFAFA]">
                {mode === 'login' ? 'Bem-vindo de volta' : 'Novo colaborador'}
              </h2>
              <p className="mt-1 text-xs text-[#71717A]">
                {mode === 'login'
                  ? 'Acesse sua conta para gerenciar oportunidades e metas.'
                  : 'Crie seu acesso para atuar na prospecção da equipe.'}
              </p>
            </div>

            {/* Mode Switch */}
            <div className="mb-5 grid grid-cols-2 rounded-md border border-[#27272A] bg-[#0E0E11] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`rounded py-1.5 text-xs font-medium transition-colors ${
                  mode === 'login'
                    ? 'bg-[#A3E635] text-[#09090B] font-semibold'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError('');
                }}
                className={`rounded py-1.5 text-xs font-medium transition-colors ${
                  mode === 'signup'
                    ? 'bg-[#A3E635] text-[#09090B] font-semibold'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                Novo colaborador
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#A1A1AA]">
                      Nome completo
                    </label>
                    <div className="relative mt-1">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ex.: Lucas Ferreira"
                        className="h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] pl-8 pr-3 text-[13px] text-[#FAFAFA] placeholder:text-[#71717A] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#A1A1AA]">
                      Cargo / Função
                    </label>
                    <input
                      type="text"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      placeholder="Ex.: SDR / Prospecção"
                      className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] placeholder:text-[#71717A] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA]">
                  E-mail corporativo
                </label>
                <div className="relative mt-1">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@labthecmagalhaes.com.br"
                    className="h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] pl-8 pr-3 text-[13px] text-[#FAFAFA] placeholder:text-[#71717A] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA]">
                  Senha
                </label>
                <div className="relative mt-1">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] pl-8 pr-3 text-[13px] text-[#FAFAFA] placeholder:text-[#71717A] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-md border border-[#FB7185]/30 bg-[#FB7185]/10 px-3 py-2 text-xs text-[#FB7185]">
                  {error}
                </div>
              )}

              {info && (
                <div className="rounded-md border border-[#A3E635]/30 bg-[#A3E635]/10 px-3 py-2 text-xs text-[#BEF264]">
                  {info}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex h-9 w-full items-center justify-center gap-2 rounded-md bg-[#A3E635] text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#BEF264] disabled:opacity-50"
              >
                <span>
                  {loading
                    ? 'Autenticando...'
                    : mode === 'login'
                    ? 'Entrar no CRM'
                    : 'Criar conta e entrar'}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </form>

            {!isSupabaseConfigured && (
              <div className="mt-5 border-t border-[#222226] pt-4">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#A1A1AA]">
                  <Database className="h-3.5 w-3.5 text-[#FBBF24]" />
                  <span>Acesso rápido (modo local sem Supabase)</span>
                </div>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {OWNERS.slice(0, 2).map((owner) => (
                    <button
                      key={owner.id}
                      type="button"
                      onClick={() => handleQuickDemoLogin(owner)}
                      className="flex items-center gap-2 rounded-md border border-[#27272A] bg-[#0E0E11] px-2.5 py-2 text-left text-xs text-[#E4E4E7] transition-colors hover:border-[#A3E635]/50 hover:text-[#A3E635]"
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#18181B] text-[10px] font-semibold">
                        {owner.initials}
                      </span>
                      <span className="truncate">{owner.shortName}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#71717A]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#A3E635]" />
            {isSupabaseConfigured
              ? 'Autenticação gerenciada por Supabase Auth'
              : 'Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env para ativar o banco'}
          </p>
        </div>
      </div>
    </div>
  );
};
