'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { campaignApi } from '@/lib/api';
import { Campaign, CampaignStats, QueryFilters } from '@/types';
import toast from 'react-hot-toast';

// ============================================
// Hook de Campanhas - React Query
// ============================================

const CAMPAIGNS_KEY = 'campaigns';

export function useCampaigns(filters?: QueryFilters) {
  return useQuery({
    queryKey: [CAMPAIGNS_KEY, filters],
    queryFn: async () => {
      const response = await campaignApi.list(filters);
      return response.data;
    },
  });
}

export function useCampaign(id: string) {
  return useQuery({
    queryKey: [CAMPAIGNS_KEY, id],
    queryFn: async () => {
      const response = await campaignApi.getById(id);
      return response.data.data as Campaign;
    },
    enabled: !!id,
  });
}

export function useCampaignStats(id: string) {
  return useQuery({
    queryKey: [CAMPAIGNS_KEY, id, 'stats'],
    queryFn: async () => {
      const response = await campaignApi.getStats(id);
      return response.data.data as CampaignStats;
    },
    enabled: !!id,
    refetchInterval: 5000, // Atualizar a cada 5 segundos
  });
}

export function useCreateCampaign() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: campaignApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [CAMPAIGNS_KEY] });
      toast.success('Campanha criada com sucesso!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Erro ao criar campanha');
    },
  });
}

export function useUpdateCampaign(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: unknown) => campaignApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [CAMPAIGNS_KEY, id] });
      toast.success('Campanha atualizada com sucesso!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Erro ao atualizar campanha');
    },
  });
}

export function useDeleteCampaign() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: campaignApi.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [CAMPAIGNS_KEY] });
      toast.success('Campanha deletada com sucesso!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Erro ao deletar campanha');
    },
  });
}

export function useStartCampaign() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: campaignApi.start,
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: [CAMPAIGNS_KEY, id] });
      queryClient.invalidateQueries({ queryKey: [CAMPAIGNS_KEY, id, 'stats'] });
      toast.success('Campanha iniciada!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Erro ao iniciar campanha');
    },
  });
}

export function usePauseCampaign() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: campaignApi.pause,
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: [CAMPAIGNS_KEY, id] });
      toast.success('Campanha pausada');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Erro ao pausar campanha');
    },
  });
}

export function useResumeCampaign() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: campaignApi.resume,
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: [CAMPAIGNS_KEY, id] });
      toast.success('Campanha retomada');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Erro ao retomar campanha');
    },
  });
}

export function useCancelCampaign() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: campaignApi.cancel,
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: [CAMPAIGNS_KEY, id] });
      toast.success('Campanha cancelada');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Erro ao cancelar campanha');
    },
  });
}

export function useAddContactsToCampaign() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, contacts }: { id: string; contacts: Array<{ telefone: string; nome?: string; email?: string }> }) =>
      campaignApi.addContacts(id, contacts),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: [CAMPAIGNS_KEY, variables.id] });
      toast.success('Contatos adicionados com sucesso!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Erro ao adicionar contatos');
    },
  });
}

export default useCampaigns;
