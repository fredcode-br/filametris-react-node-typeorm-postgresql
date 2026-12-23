import { zodResolver } from '@hookform/resolvers/zod';
import {
  changePasswordSchema,
  updateProfileSchema,
  type AuthOrganization,
  type AuthUser,
} from '@filametris/shared';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { Field, handleFormError } from '@/components/form';
import { PageHeader } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, NativeSelect } from '@/components/ui/input';
import { http } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const TIMEZONES = [
  'America/Sao_Paulo',
  'America/Manaus',
  'America/Cuiaba',
  'America/Belem',
  'America/Fortaleza',
  'America/Recife',
  'America/Bahia',
  'America/Porto_Velho',
  'America/Rio_Branco',
  'America/Noronha',
];

export default function ProfilePage() {
  const { user, organization, updateSession, signOut } = useAuth();
  const isOwner = organization?.role === 'owner';

  const profile = useForm<
    z.input<typeof updateProfileSchema>,
    unknown,
    z.output<typeof updateProfileSchema>
  >({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      name: user?.name ?? '',
      timezone: user?.timezone ?? 'America/Sao_Paulo',
      organizationName: organization?.name ?? '',
    },
  });

  const password = useForm<
    z.input<typeof changePasswordSchema>,
    unknown,
    z.output<typeof changePasswordSchema>
  >({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });

  const saveProfile = profile.handleSubmit(async (values) => {
    try {
      const body = isOwner ? values : { ...values, organizationName: undefined };
      const res = await http.patch<{ user: AuthUser; organization: AuthOrganization }>(
        '/auth/me',
        body,
      );
      updateSession(res);
      profile.reset(values);
      toast.success('Perfil atualizado.');
    } catch (err) {
      handleFormError(profile, err);
    }
  });

  const savePassword = password.handleSubmit(async (values) => {
    try {
      await http.post('/auth/change-password', values);
      password.reset();
      toast.success('Senha alterada. As outras sessões foram encerradas.');
    } catch (err) {
      handleFormError(password, err);
    }
  });

  const pe = profile.formState.errors;
  const we = password.formState.errors;
  return (
    <>
      <PageHeader title="Meu perfil" description={user?.email} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Dados da conta</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveProfile} className="grid gap-4" noValidate>
              <Field label="Nome" error={pe.name?.message} required>
                {(p) => <Input {...p} autoComplete="name" {...profile.register('name')} />}
              </Field>
              <Field
                label="Empresa"
                error={pe.organizationName?.message}
                hint={isOwner ? undefined : 'Só o dono pode alterar.'}
              >
                {(p) => (
                  <Input {...p} disabled={!isOwner} {...profile.register('organizationName')} />
                )}
              </Field>
              <Field
                label="Fuso horário"
                error={pe.timezone?.message}
                hint="Usado para datas como “vencido hoje”."
              >
                {(p) => (
                  <NativeSelect {...p} {...profile.register('timezone')}>
                    {TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz.replace('America/', '').replace('_', ' ')}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </Field>
              <div>
                <Button
                  type="submit"
                  disabled={profile.formState.isSubmitting || !profile.formState.isDirty}
                >
                  Salvar
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Alterar senha</CardTitle>
            <CardDescription>Outros dispositivos conectados serão desconectados.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={savePassword} className="grid gap-4" noValidate>
              <Field label="Senha atual" error={we.currentPassword?.message} required>
                {(p) => (
                  <Input
                    {...p}
                    type="password"
                    autoComplete="current-password"
                    {...password.register('currentPassword')}
                  />
                )}
              </Field>
              <Field
                label="Nova senha"
                error={we.newPassword?.message}
                required
                hint="Pelo menos 8 caracteres, com letras e números."
              >
                {(p) => (
                  <Input
                    {...p}
                    type="password"
                    autoComplete="new-password"
                    {...password.register('newPassword')}
                  />
                )}
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={password.formState.isSubmitting}>
                  Alterar senha
                </Button>
                <Button type="button" variant="ghost" onClick={() => void signOut()}>
                  Sair desta conta
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
