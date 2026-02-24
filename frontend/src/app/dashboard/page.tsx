'use client';

import { useQuery } from '@tanstack/react-query';
import { licenseApi } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  MessageSquare,
  Send,
  CheckCircle,
  XCircle,
  Smartphone,
  CreditCard,
  TrendingUp,
  Users,
} from 'lucide-react';
import { formatNumber } from '@/lib/utils';
import { DashboardStats } from '@/types';

export default function DashboardPage() {
  const { data: stats, isLoading } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: async () => {
      const response = await licenseApi.getMyDashboard();
      return response.data.data as DashboardStats;
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-dispia-600"></div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Erro ao carregar estatísticas</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
          Dashboard
        </h1>
        <p className="text-gray-600 dark:text-gray-400 mt-1">
          Visão geral do seu sistema de disparo
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Campanhas"
          value={stats.totalCampaigns}
          subtitle={`${stats.activeCampaigns} ativas`}
          icon={<MessageSquare className="h-6 w-6" />}
          color="blue"
        />
        <StatCard
          title="Mensagens Enviadas"
          value={stats.sentMessages}
          subtitle={`${formatNumber(stats.messagesThisMonth)} este mês`}
          icon={<Send className="h-6 w-6" />}
          color="green"
        />
        <StatCard
          title="Taxa de Entrega"
          value={`${stats.totalMessages > 0 ? Math.round((stats.deliveredMessages / stats.totalMessages) * 100) : 0}%`}
          subtitle={`${formatNumber(stats.deliveredMessages)} entregues`}
          icon={<CheckCircle className="h-6 w-6" />}
          color="emerald"
        />
        <StatCard
          title="Créditos"
          value={formatNumber(stats.creditsRemaining)}
          subtitle="disponíveis"
          icon={<CreditCard className="h-6 w-6" />}
          color="purple"
        />
      </div>

      {/* Secondary Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* WhatsApp Sessions */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Sessões WhatsApp
            </CardTitle>
            <Smartphone className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats.connectedSessions} / {stats.whatsappSessions}
            </div>
            <p className="text-xs text-muted-foreground">
              sessões conectadas
            </p>
            <div className="mt-4 flex items-center gap-2">
              <Badge variant={stats.connectedSessions > 0 ? 'success' : 'destructive'}>
                {stats.connectedSessions > 0 ? 'Ativo' : 'Inativo'}
              </Badge>
            </div>
          </CardContent>
        </Card>

        {/* Messages Overview */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Visão Geral de Mensagens
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Total</span>
                <span className="font-medium">{formatNumber(stats.totalMessages)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-green-600">Entregues</span>
                <span className="font-medium">{formatNumber(stats.deliveredMessages)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-red-600">Falhas</span>
                <span className="font-medium">{formatNumber(stats.failedMessages)}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Ações Rápidas
            </CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <QuickActionLink href="/campaigns/new" label="Nova Campanha" />
              <QuickActionLink href="/contacts/import" label="Importar Contatos" />
              <QuickActionLink href="/whatsapp" label="Conectar WhatsApp" />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  subtitle,
  icon,
  color,
}: {
  title: string;
  value: string | number;
  subtitle: string;
  icon: React.ReactNode;
  color: 'blue' | 'green' | 'emerald' | 'purple';
}) {
  const colorClasses = {
    blue: 'bg-blue-50 text-blue-600 dark:bg-blue-900/20 dark:text-blue-400',
    green: 'bg-green-50 text-green-600 dark:bg-green-900/20 dark:text-green-400',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20 dark:text-emerald-400',
    purple: 'bg-purple-50 text-purple-600 dark:bg-purple-900/20 dark:text-purple-400',
  };

  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-muted-foreground">{title}</p>
            <p className="text-2xl font-bold mt-1">{value}</p>
            <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
          </div>
          <div className={`p-3 rounded-full ${colorClasses[color]}`}>
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function QuickActionLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      className="block w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-md transition-colors"
    >
      {label}
    </a>
  );
}
