import { zodResolver } from '@hookform/resolvers/zod';
import {
  type AuthResponse,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '@filametris/shared';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import type { z } from 'zod';
import { Field, handleFormError } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useDocumentTitle } from '@/lib/hooks';

function Heading({ title, subtitle }: { title: string; subtitle?: React.ReactNode }) {
  useDocumentTitle(title);
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
    </div>
  );
}

function Submit({ busy, children }: { busy: boolean; children: React.ReactNode }) {
  return (
    <Button type="submit" className="w-full" disabled={busy}>
      {busy && <Loader2 className="animate-spin" />}
      {children}
    </Button>
  );
}

export function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const form = useForm<z.input<typeof loginSchema>, unknown, z.output<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const session = await api<AuthResponse>('/auth/login', {
        method: 'POST',
        body: values,
        noRefresh: true,
      });
      signIn(session);
      navigate(from, { replace: true });
    } catch (err) {
      handleFormError(form, err);
    }
  });

  const e = form.formState.errors;
  return (
    <>
      <Heading title="Entrar" subtitle="Acesse sua conta do Filametris." />
      <form onSubmit={onSubmit} className="grid gap-4" noValidate>
        <Field label="E-mail" error={e.email?.message}>
          {(p) => <Input {...p} type="email" autoComplete="email" {...form.register('email')} />}
        </Field>
        <Field label="Senha" error={e.password?.message}>
          {(p) => (
            <Input
              {...p}
              type="password"
              autoComplete="current-password"
              {...form.register('password')}
            />
          )}
        </Field>
        <div className="-mt-1 text-right">
          <Link to="/esqueci-senha" className="text-sm text-primary hover:underline">
            Esqueci minha senha
          </Link>
        </div>
        <Submit busy={form.formState.isSubmitting}>Entrar</Submit>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Ainda não tem conta?{' '}
        <Link to="/cadastro" className="font-medium text-primary hover:underline">
          Criar conta
        </Link>
      </p>
    </>
  );
}

export function RegisterPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const form = useForm<z.input<typeof registerSchema>, unknown, z.output<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', organizationName: '' },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const session = await api<AuthResponse>('/auth/register', {
        method: 'POST',
        body: values,
        noRefresh: true,
      });
      signIn(session);
      toast.success('Conta criada. Bem-vindo ao Filametris!');
      navigate('/', { replace: true });
    } catch (err) {
      handleFormError(form, err);
    }
  });

  const e = form.formState.errors;
  return (
    <>
      <Heading title="Criar conta" subtitle="Comece a calcular custos e preços em minutos." />
      <form onSubmit={onSubmit} className="grid gap-4" noValidate>
        <Field label="Seu nome" error={e.name?.message}>
          {(p) => <Input {...p} autoComplete="name" {...form.register('name')} />}
        </Field>
        <Field label="Nome da empresa ou ateliê" error={e.organizationName?.message}>
          {(p) => (
            <Input {...p} autoComplete="organization" {...form.register('organizationName')} />
          )}
        </Field>
        <Field label="E-mail" error={e.email?.message}>
          {(p) => <Input {...p} type="email" autoComplete="email" {...form.register('email')} />}
        </Field>
        <Field
          label="Senha"
          error={e.password?.message}
          hint="Pelo menos 8 caracteres, com letras e números."
        >
          {(p) => (
            <Input
              {...p}
              type="password"
              autoComplete="new-password"
              {...form.register('password')}
            />
          )}
        </Field>
        <Submit busy={form.formState.isSubmitting}>Criar conta</Submit>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Já tem conta?{' '}
        <Link to="/entrar" className="font-medium text-primary hover:underline">
          Entrar
        </Link>
      </p>
    </>
  );
}

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const form = useForm<
    z.input<typeof forgotPasswordSchema>,
    unknown,
    z.output<typeof forgotPasswordSchema>
  >({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: '' } });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await api('/auth/forgot-password', { method: 'POST', body: values, noRefresh: true });
      setSent(true);
    } catch (err) {
      handleFormError(form, err);
    }
  });

  if (sent)
    return (
      <>
        <Heading
          title="Confira seu e-mail"
          subtitle="Se o e-mail estiver cadastrado, você vai receber um link para criar uma nova senha. O link vale por 1 hora."
        />
        <Button asChild variant="outline" className="w-full">
          <Link to="/entrar">Voltar para o login</Link>
        </Button>
      </>
    );

  return (
    <>
      <Heading
        title="Recuperar senha"
        subtitle="Informe o e-mail da sua conta e enviaremos um link para criar uma nova senha."
      />
      <form onSubmit={onSubmit} className="grid gap-4" noValidate>
        <Field label="E-mail" error={form.formState.errors.email?.message}>
          {(p) => <Input {...p} type="email" autoComplete="email" {...form.register('email')} />}
        </Field>
        <Submit busy={form.formState.isSubmitting}>Enviar link</Submit>
      </form>
      <p className="mt-6 text-center text-sm">
        <Link to="/entrar" className="text-primary hover:underline">
          Voltar para o login
        </Link>
      </p>
    </>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') ?? '';
  const form = useForm<
    z.input<typeof resetPasswordSchema>,
    unknown,
    z.output<typeof resetPasswordSchema>
  >({ resolver: zodResolver(resetPasswordSchema), defaultValues: { token, password: '' } });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await api('/auth/reset-password', { method: 'POST', body: values, noRefresh: true });
      toast.success('Senha alterada. Entre com a nova senha.');
      navigate('/entrar', { replace: true });
    } catch (err) {
      handleFormError(form, err);
    }
  });

  const e = form.formState.errors;
  return (
    <>
      <Heading title="Criar nova senha" />
      {!token || e.token ? (
        <div className="grid gap-4">
          <p className="text-sm text-destructive">
            {e.token?.message ?? 'Link de recuperação inválido. Peça um novo link.'}
          </p>
          <Button asChild variant="outline">
            <Link to="/esqueci-senha">Pedir novo link</Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          <Field
            label="Nova senha"
            error={e.password?.message}
            hint="Pelo menos 8 caracteres, com letras e números."
          >
            {(p) => (
              <Input
                {...p}
                type="password"
                autoComplete="new-password"
                {...form.register('password')}
              />
            )}
          </Field>
          <Submit busy={form.formState.isSubmitting}>Salvar nova senha</Submit>
        </form>
      )}
    </>
  );
}
