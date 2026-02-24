'use client';

import { useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { MessageSquare, Shield, Zap, BarChart3 } from 'lucide-react';
import toast from 'react-hot-toast';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, login } = useAuthStore();

  // Verificar token na URL (callback do Google)
  useEffect(() => {
    const token = searchParams.get('token');
    
    if (token) {
      // Verificar token com a API
      fetch(`${API_URL}/api/auth/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.success && data.data?.user) {
            login(data.data.user, token);
            toast.success('Login realizado com sucesso!');
            router.push('/dashboard');
          } else {
            toast.error('Erro ao verificar autenticação');
          }
        })
        .catch(() => {
          toast.error('Erro ao verificar autenticação');
        });
    }
  }, [searchParams, login, router]);

  // Redirecionar se já estiver autenticado
  useEffect(() => {
    if (isAuthenticated) {
      router.push('/dashboard');
    }
  }, [isAuthenticated, router]);

  const handleGoogleLogin = () => {
    window.location.href = `${API_URL}/api/auth/google`;
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-dispia-50 to-dispia-100 dark:from-gray-900 dark:to-gray-800 p-4">
      <div className="w-full max-w-5xl grid lg:grid-cols-2 gap-8 items-center">
        {/* Left side - Features */}
        <div className="hidden lg:block space-y-8">
          <div className="space-y-4">
            <h1 className="text-4xl font-bold text-gray-900 dark:text-white">
              DispIA Mini
            </h1>
            <p className="text-xl text-gray-600 dark:text-gray-300">
              Disparo inteligente de mensagens WhatsApp para seu negócio
            </p>
          </div>

          <div className="grid gap-4">
            <FeatureCard
              icon={<MessageSquare className="h-6 w-6 text-dispia-600" />}
              title="Envio em Massa"
              description="Envie mensagens personalizadas para milhares de contatos"
            />
            <FeatureCard
              icon={<Shield className="h-6 w-6 text-dispia-600" />}
              title="Anti-Bloqueio"
              description="Intervalos randômicos e remoção automática do 9º dígito"
            />
            <FeatureCard
              icon={<Zap className="h-6 w-6 text-dispia-600" />}
              title="Automação Inteligente"
              description="Fila de processamento com horário comercial e não perturbe"
            />
            <FeatureCard
              icon={<BarChart3 className="h-6 w-6 text-dispia-600" />}
              title="Relatórios Detalhados"
              description="Acompanhe entregas, leituras e taxas de sucesso"
            />
          </div>
        </div>

        {/* Right side - Login */}
        <Card className="w-full max-w-md mx-auto">
          <CardHeader className="text-center">
            <div className="mx-auto w-16 h-16 bg-dispia-100 rounded-full flex items-center justify-center mb-4">
              <MessageSquare className="h-8 w-8 text-dispia-600" />
            </div>
            <CardTitle className="text-2xl">Bem-vindo</CardTitle>
            <CardDescription>
              Faça login para acessar sua conta
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button
              onClick={handleGoogleLogin}
              className="w-full h-12"
              size="lg"
            >
              <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
                <path
                  fill="currentColor"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="currentColor"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="currentColor"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="currentColor"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              Entrar com Google
            </Button>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">
                  Acesso restrito
                </span>
              </div>
            </div>

            <p className="text-center text-sm text-muted-foreground">
              Apenas usuários autorizados podem acessar o sistema.
              <br />
              Entre em contato com o administrador.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start space-x-4 p-4 bg-white dark:bg-gray-800 rounded-lg shadow-sm">
      <div className="flex-shrink-0">{icon}</div>
      <div>
        <h3 className="font-semibold text-gray-900 dark:text-white">{title}</h3>
        <p className="text-sm text-gray-600 dark:text-gray-400">{description}</p>
      </div>
    </div>
  );
}
