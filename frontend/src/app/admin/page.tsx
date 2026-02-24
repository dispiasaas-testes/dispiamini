'use client';

import { useRequireAuth } from '@/hooks/useAuth';
import { UserRole } from '@/types';
import { useQuery } from '@tanstack/react-query';
import { licenseApi } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  Shield,
  Users,
  Building2,
  CreditCard,
  Search,
  Plus,
  MoreHorizontal,
  CheckCircle,
  XCircle,
} from 'lucide-react';
import { formatDate, formatCNPJ } from '@/lib/utils';
import { useState } from 'react';

export default function AdminPage() {
  useRequireAuth([UserRole.SUPER_ADMIN]);
  
  const [search, setSearch] = useState('');
  
  const { data: licensesData, isLoading } = useQuery({
    queryKey: ['admin-licenses', search],
    queryFn: async () => {
      const response = await licenseApi.list({ search });
      return response.data;
    },
  });

  const licenses = licensesData?.data || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            Painel Administrativo
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            Gerencie licenças e usuários do sistema
          </p>
        </div>
        <Button>
          <Plus className="h-4 w-4 mr-2" />
          Nova Licença
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <StatCard
          title="Total de Licenças"
          value={licenses.length}
          icon={<Building2 className="h-5 w-5" />}
        />
        <StatCard
          title="Licenças Ativas"
          value={licenses.filter((l: any) => l.status === 'ACTIVE').length}
          icon={<CheckCircle className="h-5 w-5" />}
          color="green"
        />
        <StatCard
          title="Licenças Suspensas"
          value={licenses.filter((l: any) => l.status === 'SUSPENDED').length}
          icon={<XCircle className="h-5 w-5" />}
          color="red"
        />
        <StatCard
          title="Total de Usuários"
          value={licenses.reduce((acc: number, l: any) => acc + (l._count?.users || 0), 0)}
          icon={<Users className="h-5 w-5" />}
          color="blue"
        />
      </div>

      {/* Licenses Table */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Licenças</CardTitle>
            <div className="relative w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Buscar licenças..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-dispia-600"></div>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empresa</TableHead>
                  <TableHead>CNPJ</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Usuários</TableHead>
                  <TableHead>Créditos</TableHead>
                  <TableHead>Criada em</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {licenses.map((license: any) => (
                  <TableRow key={license.id}>
                    <TableCell>
                      <div>
                        <p className="font-medium">{license.razaoSocial}</p>
                        {license.nomeFantasia && (
                          <p className="text-sm text-gray-500">
                            {license.nomeFantasia}
                          </p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>{formatCNPJ(license.cnpj)}</TableCell>
                    <TableCell>
                      <LicenseStatusBadge status={license.status} />
                    </TableCell>
                    <TableCell>
                      {license._count?.users} / {license.maxUsers}
                    </TableCell>
                    <TableCell>{license.messageCredits}</TableCell>
                    <TableCell>{formatDate(license.createdAt)}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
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

function StatCard({
  title,
  value,
  icon,
  color = 'gray',
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
  color?: 'gray' | 'green' | 'red' | 'blue';
}) {
  const colorClasses = {
    gray: 'bg-gray-50 text-gray-600',
    green: 'bg-green-50 text-green-600',
    red: 'bg-red-50 text-red-600',
    blue: 'bg-blue-50 text-blue-600',
  };

  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-muted-foreground">{title}</p>
            <p className="text-2xl font-bold mt-1">{value}</p>
          </div>
          <div className={`p-3 rounded-full ${colorClasses[color]}`}>
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function LicenseStatusBadge({ status }: { status: string }) {
  const config: Record<string, { label: string; variant: any }> = {
    ACTIVE: { label: 'Ativa', variant: 'success' },
    INACTIVE: { label: 'Inativa', variant: 'secondary' },
    SUSPENDED: { label: 'Suspensa', variant: 'destructive' },
    PENDING: { label: 'Pendente', variant: 'warning' },
    EXPIRED: { label: 'Expirada', variant: 'destructive' },
  };

  const { label, variant } = config[status] || { label: status, variant: 'default' };

  return <Badge variant={variant}>{label}</Badge>;
}
