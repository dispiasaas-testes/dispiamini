'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useCampaigns } from '@/hooks/useCampaigns';
import { CampaignStatus } from '@/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Plus,
  Search,
  Play,
  Pause,
  RotateCcw,
  X,
  BarChart3,
  MoreHorizontal,
} from 'lucide-react';
import { formatDate, cn } from '@/lib/utils';
import toast from 'react-hot-toast';

const statusConfig: Record<
  CampaignStatus,
  { label: string; variant: 'default' | 'success' | 'warning' | 'destructive' | 'secondary' }
> = {
  PENDING: { label: 'Pendente', variant: 'secondary' },
  PROCESSING: { label: 'Em Andamento', variant: 'success' },
  PAUSED: { label: 'Pausada', variant: 'warning' },
  CANCELED: { label: 'Cancelada', variant: 'destructive' },
  COMPLETED: { label: 'Concluída', variant: 'default' },
  FAILED: { label: 'Falhou', variant: 'destructive' },
};

export default function CampaignsPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<CampaignStatus | ''>('');
  
  const { data: campaignsData, isLoading } = useCampaigns({
    search: search || undefined,
    status: statusFilter || undefined,
  });

  const campaigns = campaignsData?.data || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            Campanhas
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            Gerencie seus disparos de mensagens
          </p>
        </div>
        <Link href="/campaigns/new">
          <Button>
            <Plus className="h-4 w-4 mr-2" />
            Nova Campanha
          </Button>
        </Link>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Buscar campanhas..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as CampaignStatus | '')}
              className="px-3 py-2 border rounded-md text-sm"
            >
              <option value="">Todos os status</option>
              {Object.entries(statusConfig).map(([status, config]) => (
                <option key={status} value={status}>
                  {config.label}
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Campaigns Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-dispia-600"></div>
            </div>
          ) : campaigns.length === 0 ? (
            <div className="text-center py-12">
              <MessageSquare className="h-12 w-12 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">
                Nenhuma campanha encontrada
              </h3>
              <p className="text-gray-500 mt-1">
                Crie sua primeira campanha para começar
              </p>
              <Link href="/campaigns/new" className="mt-4 inline-block">
                <Button>
                  <Plus className="h-4 w-4 mr-2" />
                  Nova Campanha
                </Button>
              </Link>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Progresso</TableHead>
                  <TableHead>Criada em</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {campaigns.map((campaign) => (
                  <TableRow key={campaign.id}>
                    <TableCell>
                      <div>
                        <p className="font-medium">{campaign.name}</p>
                        {campaign.description && (
                          <p className="text-sm text-gray-500 truncate max-w-xs">
                            {campaign.description}
                          </p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusConfig[campaign.status].variant}>
                        {statusConfig[campaign.status].label}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="w-24 h-2 bg-gray-200 rounded-full overflow-hidden">
                          <div
                            className={cn(
                              'h-full transition-all',
                              campaign.status === 'COMPLETED'
                                ? 'bg-green-500'
                                : campaign.status === 'FAILED'
                                ? 'bg-red-500'
                                : 'bg-dispia-500'
                            )}
                            style={{
                              width: `${
                                campaign.totalContacts > 0
                                  ? Math.round(
                                      ((campaign.sentCount +
                                        campaign.deliveredCount +
                                        campaign.failedCount) /
                                        campaign.totalContacts) *
                                        100
                                    )
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                        <span className="text-sm text-gray-500">
                          {campaign.sentCount + campaign.deliveredCount} /{' '}
                          {campaign.totalContacts}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>{formatDate(campaign.createdAt)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link href={`/campaigns/${campaign.id}`}>
                          <Button variant="ghost" size="icon">
                            <BarChart3 className="h-4 w-4" />
                          </Button>
                        </Link>
                        <CampaignActions campaign={campaign} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function CampaignActions({ campaign }: { campaign: any }) {
  const [isLoading, setIsLoading] = useState(false);

  const handleAction = async (action: string) => {
    setIsLoading(true);
    try {
      // Implementar ações
      toast.success(`Ação ${action} executada`);
    } catch (error) {
      toast.error('Erro ao executar ação');
    } finally {
      setIsLoading(false);
    }
  };

  if (campaign.status === 'PENDING') {
    return (
      <Button
        size="sm"
        onClick={() => handleAction('start')}
        disabled={isLoading}
      >
        <Play className="h-4 w-4 mr-1" />
        Iniciar
      </Button>
    );
  }

  if (campaign.status === 'PROCESSING') {
    return (
      <Button
        size="sm"
        variant="outline"
        onClick={() => handleAction('pause')}
        disabled={isLoading}
      >
        <Pause className="h-4 w-4 mr-1" />
        Pausar
      </Button>
    );
  }

  if (campaign.status === 'PAUSED') {
    return (
      <Button
        size="sm"
        onClick={() => handleAction('resume')}
        disabled={isLoading}
      >
        <RotateCcw className="h-4 w-4 mr-1" />
        Retomar
      </Button>
    );
  }

  return null;
}

// Icon placeholder
function MessageSquare(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}
