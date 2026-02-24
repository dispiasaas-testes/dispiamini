'use client';

import { useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuthStore } from '@/store/authStore';
import { useUIStore } from '@/store/uiStore';
import {
  WebSocketCampaignProgress,
  WebSocketCampaignStatus,
  WebSocketWhatsAppQR,
  WebSocketWhatsAppConnected,
  WebSocketNotification,
} from '@/types';

// ============================================
// Hook de WebSocket
// ============================================

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3001';

interface UseWebSocketOptions {
  onCampaignProgress?: (data: WebSocketCampaignProgress) => void;
  onCampaignStatus?: (data: WebSocketCampaignStatus) => void;
  onWhatsAppQR?: (data: WebSocketWhatsAppQR) => void;
  onWhatsAppConnected?: (data: WebSocketWhatsAppConnected) => void;
  onWhatsAppDisconnected?: (data: { sessionId: string; reason?: string }) => void;
  onNotification?: (data: WebSocketNotification) => void;
}

export function useWebSocket(options: UseWebSocketOptions = {}) {
  const socketRef = useRef<Socket | null>(null);
  const token = useAuthStore((state) => state.token);
  const addNotification = useUIStore((state) => state.addNotification);

  const {
    onCampaignProgress,
    onCampaignStatus,
    onWhatsAppQR,
    onWhatsAppConnected,
    onWhatsAppDisconnected,
    onNotification,
  } = options;

  // Conectar ao WebSocket
  useEffect(() => {
    if (!token) return;

    const socket = io(WS_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socketRef.current = socket;

    // Eventos de conexão
    socket.on('connect', () => {
      console.log('WebSocket conectado');
    });

    socket.on('disconnect', (reason) => {
      console.log('WebSocket desconectado:', reason);
    });

    socket.on('connect_error', (error) => {
      console.error('Erro de conexão WebSocket:', error);
    });

    // Eventos de campanha
    socket.on('campaign:progress', (data: WebSocketCampaignProgress) => {
      onCampaignProgress?.(data);
    });

    socket.on('campaign:status', (data: WebSocketCampaignStatus) => {
      onCampaignStatus?.(data);
      
      if (data.status === 'COMPLETED') {
        addNotification({
          type: 'success',
          title: 'Campanha Concluída',
          message: 'A campanha foi finalizada com sucesso!',
        });
      }
    });

    // Eventos de WhatsApp
    socket.on('whatsapp:qr', (data: WebSocketWhatsAppQR) => {
      onWhatsAppQR?.(data);
    });

    socket.on('whatsapp:connected', (data: WebSocketWhatsAppConnected) => {
      onWhatsAppConnected?.(data);
      addNotification({
        type: 'success',
        title: 'WhatsApp Conectado',
        message: `Sessão ${data.phoneNumber} conectada com sucesso!`,
      });
    });

    socket.on('whatsapp:disconnected', (data: { sessionId: string; reason?: string }) => {
      onWhatsAppDisconnected?.(data);
      addNotification({
        type: 'warning',
        title: 'WhatsApp Desconectado',
        message: data.reason || 'A sessão foi desconectada',
      });
    });

    // Notificações gerais
    socket.on('notification', (data: WebSocketNotification) => {
      onNotification?.(data);
      addNotification(data);
    });

    // Cleanup
    return () => {
      socket.disconnect();
    };
  }, [token, onCampaignProgress, onCampaignStatus, onWhatsAppQR, onWhatsAppConnected, onWhatsAppDisconnected, onNotification, addNotification]);

  // Funções de subscrição
  const subscribeToCampaign = useCallback((campaignId: string) => {
    socketRef.current?.emit('subscribe:campaign', campaignId);
  }, []);

  const unsubscribeFromCampaign = useCallback((campaignId: string) => {
    socketRef.current?.emit('unsubscribe:campaign', campaignId);
  }, []);

  const subscribeToWhatsApp = useCallback((sessionId: string) => {
    socketRef.current?.emit('subscribe:whatsapp', sessionId);
  }, []);

  const ping = useCallback(() => {
    socketRef.current?.emit('ping');
  }, []);

  return {
    socket: socketRef.current,
    subscribeToCampaign,
    unsubscribeFromCampaign,
    subscribeToWhatsApp,
    ping,
    isConnected: socketRef.current?.connected || false,
  };
}

export default useWebSocket;
