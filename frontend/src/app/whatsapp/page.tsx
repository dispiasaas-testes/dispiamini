'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { whatsappApi } from '@/lib/api';
import { WhatsappSession, WhatsappSessionStatus } from '@/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Smartphone,
  Plus,
  QrCode,
  Power,
  Trash2,
  RefreshCw,
  CheckCircle,
  XCircle,
  Loader2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import Image from 'next/image';

const statusConfig: Record<
  WhatsappSessionStatus,
  { label: string; variant: 'default' | 'success' | 'warning' | 'destructive' | 'secondary'; icon: React.ReactNode }
> = {
  QR_PENDING: { label: 'Aguardando QR', variant: 'warning', icon: <QrCode className="h-4 w-4" /> },
  CONNECTING: { label: 'Conectando', variant: 'secondary', icon: <Loader2 className="h-4 w-4 animate-spin" /> },
  CONNECTED: { label: 'Conectado', variant: 'success', icon: <CheckCircle className="h-4 w-4" /> },
  DISCONNECTED: { label: 'Desconectado', variant: 'destructive', icon: <XCircle className="h-4 w-4" /> },
  FAILED: { label: 'Falhou', variant: 'destructive', icon: <XCircle className="h-4 w-4" /> },
};

export default function WhatsAppPage() {
  const [showNewSessionDialog, setShowNewSessionDialog] = useState(false);
  const [newSessionName, setNewSessionName] = useState('');
  const [qrCodeSession, setQrCodeSession] = useState<WhatsappSession | null>(null);
  
  const queryClient = useQueryClient();

  const { data: sessions, isLoading } = useQuery({
    queryKey: ['whatsapp-sessions'],
    queryFn: async () => {
      const response = await whatsappApi.listSessions();
      return response.data.data as WhatsappSession[];
    },
  });

  const createSessionMutation = useMutation({
    mutationFn: (name: string) => whatsappApi.createSession(name),
    onSuccess: (response) => {
      const session = response.data.data;
      if (session.qrCode) {
        setQrCodeSession(session);
      }
      queryClient.invalidateQueries({ queryKey: ['whatsapp-sessions'] });
      toast.success('Sessão criada! Escaneie o QR Code.');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Erro ao criar sessão');
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: (id: string) => whatsappApi.disconnect(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-sessions'] });
      toast.success('Sessão desconectada');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => whatsappApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-sessions'] });
      toast.success('Sessão deletada');
    },
  });

  const handleCreateSession = () => {
    if (!newSessionName.trim()) {
      toast.error('Digite um nome para a sessão');
      return;
    }
    createSessionMutation.mutate(newSessionName);
    setNewSessionName('');
    setShowNewSessionDialog(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            WhatsApp
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            Gerencie suas sessões do WhatsApp
          </p>
        </div>
        <Button onClick={() => setShowNewSessionDialog(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Nova Sessão
        </Button>
      </div>

      {/* Sessions Grid */}
      {isLoading ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-12 w-12 animate-spin text-dispia-600" />
        </div>
      ) : sessions?.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Smartphone className="h-16 w-16 text-gray-300 mb-4" />
            <h3 className="text-lg font-medium text-gray-900 dark:text-white">
              Nenhuma sessão conectada
            </h3>
            <p className="text-gray-500 mt-1 text-center max-w-md">
              Conecte uma sessão do WhatsApp para começar a enviar mensagens
            </p>
            <Button onClick={() => setShowNewSessionDialog(true)} className="mt-4">
              <Plus className="h-4 w-4 mr-2" />
              Conectar WhatsApp
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {sessions?.map((session) => (
            <Card key={session.id}>
              <CardHeader className="pb-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-full bg-gray-100 dark:bg-gray-800`}>
                      <Smartphone className="h-5 w-5 text-gray-600" />
                    </div>
                    <div>
                      <CardTitle className="text-lg">{session.name}</CardTitle>
                      <p className="text-sm text-gray-500">
                        {session.phoneNumber || 'Não conectado'}
                      </p>
                    </div>
                  </div>
                  <Badge variant={statusConfig[session.status].variant}>
                    {statusConfig[session.status].label}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {session.status === 'QR_PENDING' && session.qrCode && (
                    <div className="flex justify-center">
                      <div className="relative">
                        <img
                          src={session.qrCode}
                          alt="QR Code"
                          className="w-48 h-48"
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-white/80">
                          <p className="text-sm text-center">
                            Escaneie com o WhatsApp
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2">
                    {session.status === 'CONNECTED' && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => disconnectMutation.mutate(session.id)}
                      >
                        <Power className="h-4 w-4 mr-2" />
                        Desconectar
                      </Button>
                    )}
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => deleteMutation.mutate(session.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* New Session Dialog */}
      <Dialog open={showNewSessionDialog} onOpenChange={setShowNewSessionDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova Sessão WhatsApp</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium">Nome da Sessão</label>
              <Input
                placeholder="Ex: Principal, Vendas, Suporte..."
                value={newSessionName}
                onChange={(e) => setNewSessionName(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setShowNewSessionDialog(false)}
              >
                Cancelar
              </Button>
              <Button
                onClick={handleCreateSession}
                disabled={createSessionMutation.isPending}
              >
                {createSessionMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Plus className="h-4 w-4 mr-2" />
                )}
                Criar Sessão
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* QR Code Dialog */}
      <Dialog open={!!qrCodeSession} onOpenChange={() => setQrCodeSession(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Escaneie o QR Code</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col items-center space-y-4">
            {qrCodeSession?.qrCode && (
              <img
                src={qrCodeSession.qrCode}
                alt="QR Code"
                className="w-64 h-64"
              />
            )}
            <p className="text-sm text-center text-gray-500">
              Abra o WhatsApp no seu celular, vá em Configurações {'>'} Dispositivos Conectados {'>'} Conectar Dispositivo
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
