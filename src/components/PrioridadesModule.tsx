import React, { useEffect, useMemo, useState } from 'react';
import {
  User as UserIcon,
  Calendar,
  Clock,
  Star,
  Check,
  Zap,
  Layers,
  ExternalLink,
  CheckCircle2,
  Square,
  CheckSquare,
  MessageSquare,
  Send,
  X,
  TrendingUp,
  Eye,
  ChevronLeft,
  ChevronRight,
  Link2
} from 'lucide-react';
import { Client, Campaign, User, CampaignStatus, CalendarContent, ContentComment } from '../types';
import { ContentPlanningModule } from './ContentPlanningModule';
import { db } from '../services/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { createAndNotify } from '../lib/notificationService';
import { toast } from 'sonner';
import {
  countCampaignContents,
  countCampaignSprints,
  matchesCampaignClient,
  matchesCampaignQuarter,
  getFilteredUsersForContent,
  copyContentCardLink,
} from '../lib/campaignUtils';

interface PrioridadesModuleProps {
  clients: Client[];
  campaigns: Campaign[];
  allCampaigns?: Campaign[];
  users: User[];
  currentUser: User | null;
  isAdmin?: boolean;
  activeQuarter?: string;
  activeClientId?: string | null;
  client?: Client | undefined;
  onUpdateContentFields?: (contentId: string, updates: Partial<CalendarContent>) => Promise<void> | void;
  onNavigateToContent?: (contentId: string) => void;
  onRequestAllClientsCampaigns?: () => void;
}

const getQuarterMonths = (quarter: string) => {
  switch (quarter) {
    case 'Q1': return [{ name: 'Enero', index: 0 }, { name: 'Febrero', index: 1 }, { name: 'Marzo', index: 2 }];
    case 'Q2': return [{ name: 'Abril', index: 3 }, { name: 'Mayo', index: 4 }, { name: 'Junio', index: 5 }];
    case 'Q3': return [{ name: 'Julio', index: 6 }, { name: 'Agosto', index: 7 }, { name: 'Septiembre', index: 8 }];
    case 'Q4': return [{ name: 'Octubre', index: 9 }, { name: 'Noviembre', index: 10 }, { name: 'Diciembre', index: 11 }];
    default: return [{ name: 'Enero', index: 0 }, { name: 'Febrero', index: 1 }, { name: 'Marzo', index: 2 }];
  }
};

const cleanObject = (obj: any): any => {
  if (obj === undefined) return null;
  if (Array.isArray(obj)) {
    return obj
      .filter(item => item !== undefined)
      .map(item => cleanObject(item));
  }
  if (obj !== null && typeof obj === 'object') {
    const cleaned: any = {};
    Object.keys(obj).forEach(key => {
      const val = (obj as any)[key];
      if (val !== undefined) {
        cleaned[key] = cleanObject(val);
      }
    });
    return cleaned;
  }
  return obj;
};

const parseStrictDate = (dateString?: string): Date | null => {
  if (!dateString || typeof dateString !== 'string') return null;
  const trimmed = dateString.trim();
  if (!trimmed) return null;

  // Match YYYY-MM-DD (or ISO prefix)
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    const parsed = new Date(y, m - 1, d);
    if (
      !isNaN(parsed.getTime()) &&
      parsed.getFullYear() === y &&
      parsed.getMonth() === m - 1 &&
      parsed.getDate() === d
    ) {
      parsed.setHours(0, 0, 0, 0);
      return parsed;
    }
    return null;
  }

  // Match DD/MM/YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    const parsed = new Date(y, m - 1, d);
    if (
      !isNaN(parsed.getTime()) &&
      parsed.getFullYear() === y &&
      parsed.getMonth() === m - 1 &&
      parsed.getDate() === d
    ) {
      parsed.setHours(0, 0, 0, 0);
      return parsed;
    }
    return null;
  }

  return null;
};

const formatDateTooltip = (dateString?: string) => {
  const date = parseStrictDate(dateString);
  if (!date) return 'Fecha no establecida';
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
};

const getCountdownInfo = (dateString?: string, isCompleted?: boolean) => {
  if (isCompleted) {
    return {
      label: '✓',
      isCompleted: true,
      tooltip: dateString ? `Completado (${formatDateTooltip(dateString)})` : 'Completado',
      colorClass: 'bg-emerald-600 text-white border border-emerald-600 font-black shadow-xs'
    };
  }

  const target = parseStrictDate(dateString);
  if (!target) {
    return {
      label: '0',
      isCompleted: false,
      tooltip: 'Fecha no establecida',
      colorClass: 'bg-slate-100 text-slate-400 border border-slate-200 font-bold'
    };
  }

  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const diffTime = target.getTime() - now.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
  const dateHint = formatDateTooltip(dateString);

  if (diffDays < 0) {
    return {
      label: `${diffDays}d`,
      isCompleted: false,
      tooltip: `Vencido hace ${Math.abs(diffDays)} día(s) (${dateHint})`,
      colorClass: 'bg-red-100 text-red-700 border border-red-300 font-black'
    };
  }
  if (diffDays === 0) {
    return {
      label: '0d',
      isCompleted: false,
      tooltip: `Vence hoy (${dateHint})`,
      colorClass: 'bg-orange-100 text-orange-700 border border-orange-300 font-black'
    };
  }
  if (diffDays <= 3) {
    return {
      label: `${diffDays}d`,
      isCompleted: false,
      tooltip: `Faltan ${diffDays} día(s) (${dateHint})`,
      colorClass: 'bg-amber-100 text-amber-800 border border-amber-300 font-black'
    };
  }
  return {
    label: `${diffDays}d`,
    isCompleted: false,
    tooltip: `Faltan ${diffDays} días (${dateHint})`,
    colorClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold'
  };
};

export const PrioridadesModule: React.FC<PrioridadesModuleProps> = ({
  clients,
  campaigns,
  allCampaigns,
  users,
  currentUser,
  isAdmin,
  activeQuarter = 'Q1',
  activeClientId,
  client,
  onUpdateContentFields,
  onNavigateToContent,
  onRequestAllClientsCampaigns
}) => {
  const pool = (allCampaigns && allCampaigns.length > 0) ? allCampaigns : campaigns;
  const effectiveIsAdmin = isAdmin ?? (currentUser?.role === 'admin');
  const [selectedContentIds, setSelectedContentIds] = useState<string[]>([]);
  const [isApprovedModalOpen, setIsApprovedModalOpen] = useState(false);

  const [selectedSuperviseMemberId, setSelectedSuperviseMemberId] = useState<string>('all');
  const [showAllClientsForMember, setShowAllClientsForMember] = useState(false);

  useEffect(() => {
    if (showAllClientsForMember) {
      onRequestAllClientsCampaigns?.();
    }
  }, [showAllClientsForMember, onRequestAllClientsCampaigns]);

  const superviseMembers = useMemo(() => {
    const allowed = new Set(['editor', 'designer', 'diseñador', 'disenador', 'cm', 'community manager', 'director', 'director creativo']);
    return users.filter(u => allowed.has((u.role || '').trim().toLowerCase()));
  }, [users]);

  const getSuperviseRoleLabel = (role?: string) => {
    const normalized = (role || '').trim().toLowerCase();
    if (normalized === 'editor') return 'Editor';
    if (normalized === 'designer' || normalized === 'diseñador' || normalized === 'disenador') return 'Diseñador';
    if (normalized === 'cm' || normalized === 'community manager') return 'CM';
    if (normalized === 'director' || normalized === 'director creativo') return 'Director Creativo';
    return role || '';
  };

  // Modal state for "A revisar" (requires comment on card)
  const [reviewModalTarget, setReviewModalTarget] = useState<{
    content: CalendarContent;
    campaignId: string;
    clientId: string;
    clientName: string;
  } | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // Modal state for "Listo" (2 dates + delivery checkboxes + "Aprobado" button)
  const [readyModalTarget, setReadyModalTarget] = useState<{
    content: CalendarContent;
    campaignId: string;
    clientId: string;
    clientName: string;
  } | null>(null);
  const [modalDeliveryDate, setModalDeliveryDate] = useState('');
  const [modalPublishDate, setModalPublishDate] = useState('');
  const [modalDeliveryCompleted, setModalDeliveryCompleted] = useState(false);
  const [modalPublishCompleted, setModalPublishCompleted] = useState(false);
  const [isSubmittingReady, setIsSubmittingReady] = useState(false);

  const quarterMonths = useMemo(() => getQuarterMonths(activeQuarter), [activeQuarter]);
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number | 'all'>('all');
  const hasActiveSuperviseFilters =
    selectedSuperviseMemberId !== 'all' || showAllClientsForMember || selectedMonthIndex !== 'all';

  const handleClearSuperviseFilters = () => {
    setSelectedSuperviseMemberId('all');
    setShowAllClientsForMember(false);
    setSelectedMonthIndex('all');
  };
  const ITEMS_PER_PAGE = 12;
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeQuarter, activeClientId, selectedMonthIndex, selectedSuperviseMemberId, showAllClientsForMember]);

  const selectedClient = useMemo(() => {
    if (activeClientId === 'all') return undefined;
    if (activeClientId) {
      const matched = clients.find(
        cl =>
          cl.id === activeClientId ||
          (cl.name && cl.name.toLowerCase() === activeClientId.toLowerCase()) ||
          (cl.fantasyName && cl.fantasyName.toLowerCase() === activeClientId.toLowerCase())
      );
      if (matched) return matched;
    }
    return client;
  }, [activeClientId, clients, client]);

  const selectedClientLabel = activeClientId === 'all'
    ? 'Todas las cuentas'
    : (selectedClient?.fantasyName || selectedClient?.name || 'Empresa seleccionada');

  // Gather active (non-approved, non-published) contents for the active quarter filtered by
  // the selected client ("Empresa Seleccionada") and assigned team member, sorted by priority first.
  const teamContents = useMemo(() => {
    const list: { content: CalendarContent & { weekNumber?: number }, campaignId: string, clientId: string, clientName: string }[] = [];
    const seenClientContentKeys = new Set<string>();

    // Prefer richer campaign docs first, using deterministic ID (campaign_*) only as tie-breaker
    const orderedPool = [...pool].sort((a, b) => {
      const contentsDiff = countCampaignContents(b) - countCampaignContents(a);
      if (contentsDiff !== 0) return contentsDiff;
      const sprintsDiff = countCampaignSprints(b) - countCampaignSprints(a);
      if (sprintsDiff !== 0) return sprintsDiff;
      const aDet = a.id?.startsWith('campaign_') ? 1 : 0;
      const bDet = b.id?.startsWith('campaign_') ? 1 : 0;
      return bDet - aDet;
    });

    orderedPool.forEach(camp => {
      if (activeQuarter && !matchesCampaignQuarter(camp, activeQuarter)) return;

      if (!showAllClientsForMember && activeClientId !== 'all') {
        if (!matchesCampaignClient(camp, activeClientId, clients, selectedClient)) return;
      }

      const clientObj = clients.find(cl => cl.id === camp.clientId || cl.name?.toLowerCase() === camp.clientId?.toLowerCase() || cl.fantasyName?.toLowerCase() === camp.clientId?.toLowerCase());
      const clientName = clientObj?.fantasyName || clientObj?.name || camp.clientId || 'Cliente General';
      const normalizedClientKey = clientObj?.id || camp.clientId || clientName;

      (camp.sprints || []).forEach(sprint => {
        (sprint.weeks || []).forEach(week => {
          (week.contents || []).forEach(content => {
            if (selectedMonthIndex !== 'all') {
              const d = parseStrictDate(content.deliveryDate || content.publishDate);
              if (!d || d.getMonth() !== selectedMonthIndex) return;
            }

            const dedupeKey = `${normalizedClientKey}::${content.id}`;
            if (seenClientContentKeys.has(dedupeKey)) return;
            seenClientContentKeys.add(dedupeKey);

            if (content.status === 'Aprobado' || content.status === 'Publicado') return;

            let isAssigned = false;
            if (effectiveIsAdmin) {
              if (selectedSuperviseMemberId === 'all') {
                isAssigned = true;
              } else if (selectedSuperviseMemberId === 'unassigned') {
                isAssigned = !content.memberId || content.memberId === '';
              } else {
                isAssigned = content.memberId === selectedSuperviseMemberId;
              }
            } else {
              isAssigned = !currentUser || 
                ['director', 'client'].includes(currentUser.role) || 
                content.memberId === currentUser.id;
            }

            if (isAssigned) {
              list.push({
                content,
                campaignId: camp.id,
                clientId: camp.clientId,
                clientName
              });
            }
          });
        });
      });
    });

    // Sort: priority items first
    return list.sort((a, b) => {
      const pA = a.content.isPriority ? 1 : 0;
      const pB = b.content.isPriority ? 1 : 0;
      return pB - pA;
    });
  }, [pool, clients, activeQuarter, currentUser, activeClientId, selectedClient, selectedMonthIndex, effectiveIsAdmin, selectedSuperviseMemberId, showAllClientsForMember]);

  const totalPages = Math.max(1, Math.ceil(teamContents.length / ITEMS_PER_PAGE));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const pageStartIndex = (safeCurrentPage - 1) * ITEMS_PER_PAGE;

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const visibleContents = useMemo(
    () => teamContents.slice(pageStartIndex, pageStartIndex + ITEMS_PER_PAGE),
    [teamContents, pageStartIndex]
  );

  const pageNumbers = useMemo(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: (number | 'ellipsis-left' | 'ellipsis-right')[] = [1];
    if (safeCurrentPage > 3) pages.push('ellipsis-left');
    const start = Math.max(2, safeCurrentPage - 1);
    const end = Math.min(totalPages - 1, safeCurrentPage + 1);
    for (let p = start; p <= end; p++) {
      pages.push(p);
    }
    if (safeCurrentPage < totalPages - 2) pages.push('ellipsis-right');
    pages.push(totalPages);
    return pages;
  }, [totalPages, safeCurrentPage]);

  // Previously approved contents for read-only inspection modal
  const approvedContents = useMemo(() => {
    const list: { content: CalendarContent & { weekNumber?: number }, campaignId: string, clientId: string, clientName: string }[] = [];
    const seenClientContentKeys = new Set<string>();

    const orderedPool = [...pool].sort((a, b) => {
      const contentsDiff = countCampaignContents(b) - countCampaignContents(a);
      if (contentsDiff !== 0) return contentsDiff;
      const sprintsDiff = countCampaignSprints(b) - countCampaignSprints(a);
      if (sprintsDiff !== 0) return sprintsDiff;
      const aDet = a.id?.startsWith('campaign_') ? 1 : 0;
      const bDet = b.id?.startsWith('campaign_') ? 1 : 0;
      return bDet - aDet;
    });

    orderedPool.forEach(camp => {
      if (activeQuarter && !matchesCampaignQuarter(camp, activeQuarter)) return;

      if (activeClientId !== 'all') {
        if (!matchesCampaignClient(camp, activeClientId, clients, selectedClient)) return;
      }

      const clientObj = clients.find(cl => cl.id === camp.clientId || cl.name?.toLowerCase() === camp.clientId?.toLowerCase() || cl.fantasyName?.toLowerCase() === camp.clientId?.toLowerCase());
      const clientName = clientObj?.fantasyName || clientObj?.name || camp.clientId || 'Cliente General';
      const normalizedClientKey = clientObj?.id || camp.clientId || clientName;

      (camp.sprints || []).forEach(sprint => {
        (sprint.weeks || []).forEach(week => {
          (week.contents || []).forEach(content => {
            const dedupeKey = `${normalizedClientKey}::${content.id}`;
            if (seenClientContentKeys.has(dedupeKey)) return;
            seenClientContentKeys.add(dedupeKey);

            if (content.status !== 'Aprobado') return;

            const isAssigned = !currentUser ||
              ['admin', 'director', 'client'].includes(currentUser.role) ||
              content.memberId === currentUser.id;

            if (isAssigned) {
              list.push({
                content,
                campaignId: camp.id,
                clientId: camp.clientId,
                clientName
              });
            }
          });
        });
      });
    });

    return list;
  }, [pool, clients, activeQuarter, currentUser, activeClientId, selectedClient]);

  // Stats matching "Tu Espacio" for the selected client and active quarter
  const brandStats = useMemo(() => {
    const brandContents: CalendarContent[] = [];
    const seenKeys = new Set<string>();

    const orderedPool = [...pool].sort((a, b) => {
      const contentsDiff = countCampaignContents(b) - countCampaignContents(a);
      if (contentsDiff !== 0) return contentsDiff;
      const sprintsDiff = countCampaignSprints(b) - countCampaignSprints(a);
      if (sprintsDiff !== 0) return sprintsDiff;
      const aDet = a.id?.startsWith('campaign_') ? 1 : 0;
      const bDet = b.id?.startsWith('campaign_') ? 1 : 0;
      return bDet - aDet;
    });

    orderedPool.forEach(camp => {
      if (activeQuarter && !matchesCampaignQuarter(camp, activeQuarter)) return;

      if (currentUser?.role === 'client') {
        const assigned = currentUser.assignedClientIds || [];
        if (!assigned.some(id => matchesCampaignClient(camp, id, clients))) return;
      } else if (activeClientId !== 'all') {
        if (!matchesCampaignClient(camp, activeClientId, clients, selectedClient)) return;
      }

      const clientObj = clients.find(
        cl =>
          cl.id === camp.clientId ||
          cl.name?.toLowerCase() === camp.clientId?.toLowerCase() ||
          cl.fantasyName?.toLowerCase() === camp.clientId?.toLowerCase()
      );
      const normalizedClientKey = clientObj?.id || camp.clientId || 'default';

      (camp.sprints || []).forEach(sprint => {
        (sprint.weeks || []).forEach(week => {
          (week.contents || []).forEach(c => {
            const dedupeKey = `${normalizedClientKey}::${c.id}`;
            if (seenKeys.has(dedupeKey)) return;
            seenKeys.add(dedupeKey);
            brandContents.push(c);
          });
        });
      });
    });

    const total = brandContents.length;
    const published = brandContents.filter(c => c.status === 'Publicado').length;
    const approved = brandContents.filter(c => c.status === 'Aprobado').length;
    const producing = brandContents.filter(c => c.status !== 'Publicado' && c.status !== 'Aprobado').length;
    const progress = total > 0 ? ((published + approved) / total) * 100 : 0;

    return { total, published, producing, progress };
  }, [pool, clients, activeQuarter, currentUser, activeClientId, selectedClient]);

  const planningCampaigns = useMemo(() => {
    return pool.filter(camp => {
      if (activeQuarter && !matchesCampaignQuarter(camp, activeQuarter)) return false;
      if (!activeClientId || activeClientId === 'all') return true;
      return matchesCampaignClient(camp, activeClientId, clients, selectedClient);
    });
  }, [pool, activeQuarter, activeClientId, clients, selectedClient]);

  const applyContentUpdates = async (contentId: string, campaignId: string, updates: Partial<CalendarContent>) => {
    if (onUpdateContentFields) {
      await onUpdateContentFields(contentId, updates);
      return true;
    }

    const campaign = pool.find(c => c.id === campaignId);
    if (!campaign) {
      toast.error('No se encontró la campaña');
      return false;
    }

    const updatedSprints = JSON.parse(JSON.stringify(campaign.sprints));
    let found = false;

    updatedSprints.forEach((s: any) => {
      (s.weeks || []).forEach((w: any) => {
        (w.contents || []).forEach((c: any) => {
          if (c.id === contentId) {
            Object.assign(c, updates);
            found = true;
          }
        });
      });
    });

    if (found) {
      const campaignRef = doc(db, 'campaigns', campaignId);
      await updateDoc(campaignRef, cleanObject({ sprints: updatedSprints }));
      return true;
    }

    toast.error('No se encontró la tarjeta en la campaña');
    return false;
  };

  const handleOpenReviewModal = (item: { content: CalendarContent; campaignId: string; clientId: string; clientName: string }) => {
    setReviewModalTarget(item);
    setReviewComment('');
  };

  const handleSubmitReviewComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModalTarget) return;
    const trimmed = reviewComment.trim();
    if (!trimmed) {
      toast.error('Por favor escribe un comentario para marcar como "A revisar"');
      return;
    }

    setIsSubmittingReview(true);
    try {
      const { content, campaignId, clientId } = reviewModalTarget;
      const author = currentUser?.name || currentUser?.email || 'Equipo Coach';
      const roleMap: Record<string, ContentComment['role']> = {
        admin: 'admin',
        editor: 'editor',
        designer: 'designer',
        client: 'client',
        filmmaker: 'filmmaker'
      };
      const commentRole: ContentComment['role'] = roleMap[currentUser?.role || 'admin'] || 'admin';

      const newComment: ContentComment = {
        id: Math.random().toString(36).substr(2, 9),
        author,
        role: commentRole,
        text: trimmed,
        timestamp: new Date().toISOString(),
        isResolved: false
      };

      const updatedComments = [...(content.comments || []), newComment];
      const ok = await applyContentUpdates(content.id, campaignId, {
        status: 'Revisar',
        comments: updatedComments,
        feedbackResolved: false
      });

      if (ok) {
        try {
          await createAndNotify({
            title: `Nuevo comentario en ${content.title || 'Contenido'}`,
            body: `${author}: "${trimmed}"`,
            type: 'comment',
            clientId: clientId || activeClientId || '',
            target: content.id,
            authorId: currentUser?.id,
          });
        } catch (err) {
          console.warn('Could not create notification:', err);
        }
        toast.success('Comentario guardado y tarjeta marcada como "A revisar"');
        setReviewModalTarget(null);
        setReviewComment('');
      }
    } catch (e) {
      console.error('Error submitting review comment:', e);
      toast.error('Error al enviar comentario');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleOpenReadyModal = (item: { content: CalendarContent; campaignId: string; clientId: string; clientName: string }) => {
    setReadyModalTarget(item);
    setModalDeliveryDate(item.content.deliveryDate || '');
    setModalPublishDate(item.content.publishDate || '');
    setModalDeliveryCompleted(!!item.content.deliveryCompleted);
    setModalPublishCompleted(!!item.content.publishCompleted);
  };

  const handleSaveReadyDates = async (markApproved: boolean) => {
    if (!readyModalTarget) return;
    setIsSubmittingReady(true);
    try {
      const { content, campaignId } = readyModalTarget;
      const updates: Partial<CalendarContent> = {
        deliveryDate: modalDeliveryDate,
        publishDate: modalPublishDate,
        deliveryCompleted: modalDeliveryCompleted,
        publishCompleted: modalPublishCompleted,
        ...(markApproved ? { status: 'Aprobado' as CampaignStatus } : {})
      };

      const ok = await applyContentUpdates(content.id, campaignId, updates);
      if (ok) {
        if (markApproved) {
          toast.success('Video marcado como "Aprobado" y enviado a Administración para pago');
        } else {
          toast.success('Fechas de entrega actualizadas');
        }
        setReadyModalTarget(null);
      }
    } catch (e) {
      console.error('Error updating delivery/approval:', e);
      toast.error('Error al guardar los cambios');
    } finally {
      setIsSubmittingReady(false);
    }
  };

  const handleChangeMember = async (contentId: string, campaignId: string, memberId: string) => {
    try {
      const ok = await applyContentUpdates(contentId, campaignId, { memberId });
      if (ok) {
        toast.success('Responsable actualizado');
      }
    } catch (e) {
      console.error('Error updating memberId:', e);
      toast.error('Error al actualizar responsable');
    }
  };

  const togglePriority = async (contentId: string, campaignId: string, currentPriority: boolean) => {
    try {
      const ok = await applyContentUpdates(contentId, campaignId, { isPriority: !currentPriority });
      if (ok) {
        toast.success('Prioridad actualizada');
      }
    } catch (e) {
      console.error('Error toggling priority:', e);
      toast.error('Error al actualizar prioridad');
    }
  };

  const toggleSelectAll = () => {
    const visibleIds = visibleContents.map(i => i.content.id);
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every(id => selectedContentIds.includes(id));
    if (allVisibleSelected) {
      setSelectedContentIds(prev => prev.filter(id => !visibleIds.includes(id)));
    } else {
      setSelectedContentIds(prev => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedContentIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const getStatusBadgeColor = (status: string) => {
    switch (status) {
      case 'Aprobado': return 'bg-emerald-100 text-emerald-700 border border-emerald-300';
      case 'Publicado': return 'bg-teal-100 text-teal-700 border border-teal-300';
      case 'Pendiente': return 'bg-slate-100 text-slate-600 border border-slate-200';
      case 'Crudo': return 'bg-indigo-100 text-indigo-700 border border-indigo-200';
      case 'Revisar': return 'bg-amber-100 text-amber-700 border border-amber-300';
      case 'Modificando': return 'bg-purple-100 text-purple-700 border border-purple-300';
      case 'En Edición': return 'bg-sky-100 text-sky-700 border border-sky-300';
      default: return 'bg-blue-100 text-blue-700 border border-blue-300';
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* Header White Section + Compact KPI Cards */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white border-2 border-slate-100 px-5 py-4 md:px-6 md:py-5 rounded-[24px] text-[#0F172A] shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
              <Zap size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-100 text-[9px] font-black uppercase text-blue-600 tracking-wider">
                  {activeQuarter || 'Q1'}
                </span>
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                  {selectedClientLabel}
                </span>
              </div>
              <h1 className="text-xl md:text-2xl font-black italic uppercase tracking-tight text-[#0F172A] leading-tight">
                Prioridades del Miembro
              </h1>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5 leading-snug">
                Contenidos asignados para {currentUser?.name || 'ti'} en {selectedClientLabel} ({activeQuarter}).
              </p>
            </div>
          </div>

          {/* Month Selector Tabs (Todos + Quarter Months) */}
          <div className="grid grid-cols-4 md:flex items-center gap-1 md:gap-1.5 w-full md:w-auto bg-slate-100 p-1 md:p-1.5 rounded-xl md:rounded-2xl shrink-0">
            <button
              type="button"
              onClick={() => setSelectedMonthIndex('all')}
              className={`px-1 sm:px-3 md:px-4 py-1.5 md:py-2 rounded-lg md:rounded-xl text-[9.5px] sm:text-xs font-black uppercase tracking-tight sm:tracking-wider italic transition-all cursor-pointer whitespace-nowrap text-center ${
                selectedMonthIndex === 'all'
                  ? 'bg-blue-600 text-white shadow-sm md:shadow-md'
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              Todos
            </button>
            {quarterMonths.map((qm) => (
              <button
                key={qm.index}
                type="button"
                onClick={() => setSelectedMonthIndex(qm.index)}
                className={`px-1 sm:px-3 md:px-4 py-1.5 md:py-2 rounded-lg md:rounded-xl text-[9.5px] sm:text-xs font-black uppercase tracking-tight sm:tracking-wider italic transition-all cursor-pointer whitespace-nowrap text-center ${
                  selectedMonthIndex === qm.index
                    ? 'bg-blue-600 text-white shadow-sm md:shadow-md'
                    : 'text-slate-600 hover:bg-slate-200'
                }`}
              >
                {qm.name}
              </button>
            ))}
          </div>
        </div>

        {/* Compact Full-Width Horizontal KPI Cards */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
          {[
            { icon: <Calendar size={17} />, label: 'Total Contenidos', value: brandStats.total, colorClass: 'bg-blue-50 text-blue-600 border-blue-100' },
            { icon: <CheckCircle2 size={17} />, label: 'Publicados', value: brandStats.published, colorClass: 'bg-emerald-50 text-emerald-600 border-emerald-100' },
            { icon: <Zap size={17} />, label: 'En Producción', value: brandStats.producing, colorClass: 'bg-amber-50 text-amber-600 border-amber-100' },
            { icon: <TrendingUp size={17} />, label: 'Progreso', value: `${brandStats.progress.toFixed(0)}%`, colorClass: 'bg-purple-50 text-purple-600 border-purple-100' },
          ].map((stat) => (
            <div
              key={stat.label}
              className="px-4 py-3 md:px-5 md:py-3.5 rounded-[20px] bg-white border-2 border-slate-100 shadow-sm flex items-center gap-3.5 cursor-default"
            >
              <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${stat.colorClass}`}>
                {stat.icon}
              </div>
              <div className="min-w-0">
                <p className="text-[9px] font-black text-slate-400 uppercase tracking-[0.1em] leading-tight truncate">
                  {stat.label}
                </p>
                <h4 className="text-xl md:text-2xl font-black text-[#0F172A] italic tracking-tighter leading-none mt-1 truncate">
                  {stat.value}
                </h4>
              </div>
            </div>
          ))}
        </section>
      </div>

      {/* CALENDARIO DE ENTREGAS PROGRAMADAS (Desplegable comprimido por defecto, arriba del listado) */}
      <ContentPlanningModule
        clientId={activeClientId || 'all'}
        campaigns={planningCampaigns}
        isAdmin={effectiveIsAdmin}
        clients={clients}
        users={users}
        onNavigateToContent={onNavigateToContent}
        quarterMonths={quarterMonths}
        selectedMonthIndex={selectedMonthIndex}
        onSelectMonth={setSelectedMonthIndex}
      />

      {/* SINGLE LINE COMPACT LIST VIEW */}
      <section className="bg-white rounded-[32px] md:rounded-[40px] border-2 border-slate-100 p-5 md:p-7 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-base font-black text-slate-900 uppercase italic flex items-center gap-2">
              <Layers size={18} className="text-indigo-600" />
              Listado de Prioridades · {selectedClientLabel} ({activeQuarter})
            </h3>
            <button
              type="button"
              onClick={() => setIsApprovedModalOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-black uppercase tracking-wider italic transition-colors cursor-pointer"
            >
              <Eye size={14} />
              Contenidos Aprobados ({approvedContents.length})
            </button>
          </div>
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            {teamContents.length > 0
              ? `Mostrando ${pageStartIndex + 1}–${Math.min(pageStartIndex + ITEMS_PER_PAGE, teamContents.length)} de ${teamContents.length} ${teamContents.length === 1 ? 'contenido' : 'contenidos'} (${selectedContentIds.length} seleccionados)`
              : `0 contenidos en total (${selectedContentIds.length} seleccionados)`}
          </span>
        </div>

        {visibleContents.length === 0 ? (
          <div className="p-16 text-center text-slate-400">
            <Clock size={40} className="mx-auto mb-3 text-slate-300 animate-pulse" />
            <p className="text-sm font-black uppercase italic tracking-widest">No hay contenidos asignados</p>
            <p className="text-xs text-slate-400 mt-1 uppercase font-bold">
              No hay piezas de contenido asignadas para {selectedClientLabel} en el trimestre {activeQuarter}.
            </p>
          </div>
        ) : (
          <>
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-left border-collapse min-w-[1060px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[9px] font-black text-slate-400 uppercase tracking-wider italic whitespace-nowrap">
                  <th className="py-3 px-2 w-[42px] text-center">
                    <button onClick={toggleSelectAll} className="cursor-pointer">
                      {visibleContents.length > 0 && visibleContents.every(i => selectedContentIds.includes(i.content.id)) ? (
                        <CheckSquare size={16} className="text-blue-600" />
                      ) : (
                        <Square size={16} className="text-slate-400" />
                      )}
                    </button>
                  </th>
                  <th className="py-3 px-3 w-[116px] text-center">Estado</th>
                  <th className="py-3 px-4">Título de la Tarjeta</th>
                  <th className="py-3 px-3 w-[165px]">Responsable</th>
                  <th className="py-3 px-2 w-[112px] text-center">Entrega</th>
                  <th className="py-3 px-2 w-[120px] text-center">Publicación</th>
                  <th className="py-3 px-2 w-[48px] text-center">Prio</th>
                  <th className="py-3 px-3 w-[265px] text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleContents.map(({ content, campaignId, clientId, clientName }, idx) => {
                  const isSelected = selectedContentIds.includes(content.id);
                  const isPriority = !!content.isPriority;
                  const deliveryInfo = getCountdownInfo(content.deliveryDate, content.deliveryCompleted);
                  const publishInfo = getCountdownInfo(content.publishDate, content.publishCompleted);
                  const assignedUser = users.find(u => u.id === content.memberId);
                  const assignedUserName = assignedUser?.name || assignedUser?.email || 'Sin asignar';

                  return (
                    <tr 
                      key={`${campaignId}-${content.id}-${idx}`} 
                      className={`transition-colors whitespace-nowrap text-xs ${
                        isPriority ? 'bg-amber-50/70 hover:bg-amber-100/60 font-semibold' : 'hover:bg-slate-50/60'
                      }`}
                    >
                      {/* 1. SELECTION CHECKBOX */}
                      <td className="py-3 px-2 w-[42px] text-center">
                        <button onClick={() => toggleSelectOne(content.id)} className="cursor-pointer">
                          {isSelected ? (
                            <CheckSquare size={16} className="text-blue-600" />
                          ) : (
                            <Square size={16} className="text-slate-300 hover:text-slate-500" />
                          )}
                        </button>
                      </td>

                      {/* 2. ESTADO DE LA TARJETA (Next to checkbox) */}
                      <td className="py-3 px-3 w-[116px] text-center">
                        <span className={`inline-flex max-w-full truncate px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider italic ${getStatusBadgeColor(content.status)}`}>
                          {content.status === 'Review' ? 'Revisar' : (content.status || 'Pendiente')}
                        </span>
                      </td>

                      {/* 3. TITULO DE LA TARJETA */}
                      <td className="py-3 px-4 font-black text-slate-900 italic truncate" title={content.title}>
                        {content.title || 'Sin Título'}
                      </td>

                      {/* 4. RESPONSABLE */}
                      <td className="py-3 px-3 w-[165px]">
                        {effectiveIsAdmin ? (
                          <select
                            value={content.memberId || ''}
                            onChange={(e) => handleChangeMember(content.id, campaignId, e.target.value)}
                            className="w-full bg-white border border-slate-200 focus:border-blue-500 rounded-lg px-2 py-1 text-[11px] font-bold text-[#0F172A] outline-none cursor-pointer truncate"
                          >
                            <option value="" className="bg-white text-[#0F172A]">Sin asignar</option>
                            {getFilteredUsersForContent(content.format, clientId, clients, users).map(u => (
                              <option key={u.id} value={u.id} className="bg-white text-[#0F172A]">
                                {u.name || u.email} ({u.role})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="inline-flex max-w-full items-center gap-1.5 px-2.5 py-1 bg-slate-100 text-slate-800 rounded-lg text-[11px] font-black uppercase italic" title={assignedUserName}>
                            <UserIcon size={11} className="text-slate-500 shrink-0" />
                            <span className="truncate">{assignedUserName}</span>
                          </span>
                        )}
                      </td>

                      {/* 5. FECHA DE ENTREGA */}
                      <td className="py-3 px-2 w-[112px] text-center">
                        <span
                          title={deliveryInfo.tooltip}
                          className={`inline-flex items-center justify-center w-[64px] h-7 rounded-lg text-xs tabular-nums select-none ${deliveryInfo.colorClass}`}
                        >
                          {deliveryInfo.isCompleted ? <Check size={13} strokeWidth={3} /> : deliveryInfo.label}
                        </span>
                      </td>

                      {/* 6. FECHA DE PUBLICACION */}
                      <td className="py-3 px-2 w-[120px] text-center">
                        <span
                          title={publishInfo.tooltip}
                          className={`inline-flex items-center justify-center w-[64px] h-7 rounded-lg text-xs tabular-nums select-none ${publishInfo.colorClass}`}
                        >
                          {publishInfo.isCompleted ? <Check size={13} strokeWidth={3} /> : publishInfo.label}
                        </span>
                      </td>

                      {/* 7. PRIORIDAD BUTTON (STAR) - Moved to the right */}
                      <td className="py-3 px-2 w-[48px] text-center">
                        <button
                          onClick={() => togglePriority(content.id, campaignId, isPriority)}
                          title={isPriority ? 'Quitar prioridad' : 'Marcar como prioridad'}
                          className={`p-1.5 rounded-xl transition-all cursor-pointer ${
                            isPriority ? 'text-amber-500 bg-amber-100' : 'text-slate-300 hover:text-slate-500 bg-slate-100'
                          }`}
                        >
                          <Star size={14} className={isPriority ? 'fill-amber-500' : ''} />
                        </button>
                      </td>

                      {/* 8. ACTIONS: COPY LINK + 3 BUTTONS */}
                      <td className="py-3 px-3 w-[265px] text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyContentCardLink(content.id);
                              if (ok) toast.success('Link de la tarjeta copiado');
                              else toast.error('No se pudo copiar el link');
                            }}
                            title="Copiar link de la tarjeta"
                            className="p-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg transition-transform active:scale-95 cursor-pointer"
                          >
                            <Link2 size={12} />
                          </button>
                          <button
                            onClick={() => onNavigateToContent?.(content.id)}
                            title="Ir a la tarjeta"
                            className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[10px] font-black uppercase tracking-wider italic flex items-center gap-1 transition-transform active:scale-95 cursor-pointer shadow-sm"
                          >
                            <ExternalLink size={11} />
                            Ver
                          </button>
                          <button
                            onClick={() => handleOpenReviewModal({ content, campaignId, clientId, clientName })}
                            title="Dejar comentario y marcar A revisar"
                            className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[10px] font-black uppercase tracking-wider italic transition-transform active:scale-95 cursor-pointer shadow-sm"
                          >
                            A revisar
                          </button>
                          <button
                            onClick={() => handleOpenReadyModal({ content, campaignId, clientId, clientName })}
                            title="Control de fechas y aprobar video"
                            className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-black uppercase tracking-wider italic transition-transform active:scale-95 cursor-pointer shadow-sm"
                          >
                            Listo
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-100">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Página {safeCurrentPage} de {totalPages} · {ITEMS_PER_PAGE} por página
            </span>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                disabled={safeCurrentPage <= 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-black uppercase tracking-wider italic transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft size={14} />
                Anterior
              </button>

              {pageNumbers.map((pageItem) =>
                typeof pageItem === 'string' ? (
                  <span key={pageItem} className="px-2 text-xs font-black text-slate-400 select-none">
                    ...
                  </span>
                ) : (
                  <button
                    key={pageItem}
                    type="button"
                    onClick={() => setCurrentPage(pageItem)}
                    className={`min-w-[34px] h-[34px] px-2.5 rounded-xl text-xs font-black italic transition-all cursor-pointer ${
                      pageItem === safeCurrentPage
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {pageItem}
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                disabled={safeCurrentPage >= totalPages}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-black uppercase tracking-wider italic transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Siguiente
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
          </>
        )}
      </section>

      {/* STANDALONE SUPERVISION CONTROL CARD (Debajo de Listado de Prioridades) */}
      {effectiveIsAdmin ? (
        <section className="bg-white rounded-[28px] md:rounded-[34px] border-2 border-slate-100 p-5 md:p-6 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 shrink-0">
              <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                <UserIcon size={20} />
              </div>
              <div>
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] block leading-none mb-1">
                  Control de Equipo
                </span>
                <h4 className="text-sm font-black text-[#0F172A] uppercase italic tracking-tight">
                  Supervisar Miembro
                </h4>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 flex-1 lg:justify-end">
              <div className="relative min-w-[230px] sm:max-w-[300px] flex-1 sm:flex-initial">
                <select
                  value={selectedSuperviseMemberId}
                  onChange={(e) => setSelectedSuperviseMemberId(e.target.value)}
                  className="w-full bg-slate-50 hover:bg-slate-100/80 border-2 border-slate-200 focus:border-blue-500 focus:bg-white rounded-2xl px-4 py-2.5 text-xs font-extrabold text-[#0F172A] outline-none transition-all cursor-pointer"
                >
                  <option value="all">Todos los miembros (Ver toda la cuenta)</option>
                  <option value="unassigned">Sin miembro asignado</option>
                  {superviseMembers.map(u => (
                    <option key={u.id} value={u.id}>
                      {u.name || u.email} ({getSuperviseRoleLabel(u.role)})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => setShowAllClientsForMember((prev) => !prev)}
                aria-pressed={showAllClientsForMember}
                className={`inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-2xl border-2 text-xs font-black uppercase tracking-wide italic transition-all cursor-pointer active:scale-[0.98] ${
                  showAllClientsForMember
                    ? 'bg-blue-600 border-blue-600 text-white shadow-md shadow-blue-500/20'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                {showAllClientsForMember ? (
                  <CheckSquare size={16} className="shrink-0 text-white" />
                ) : (
                  <Square size={16} className="shrink-0 text-slate-400" />
                )}
                <span>Ver todo mi contenido asignado en todas las cuentas</span>
              </button>

              <button
                type="button"
                onClick={handleClearSuperviseFilters}
                disabled={!hasActiveSuperviseFilters}
                title="Quitar filtro de miembro y ver todo el contenido de la cuenta"
                className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl border-2 text-xs font-black uppercase tracking-wide italic transition-all ${
                  hasActiveSuperviseFilters
                    ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700 cursor-pointer active:scale-[0.98]'
                    : 'bg-slate-50 border-slate-100 text-slate-300 cursor-not-allowed'
                }`}
              >
                <X size={15} className="shrink-0" />
                <span>Limpiar filtros</span>
              </button>
            </div>
          </div>
        </section>
      ) : (
        <section className="bg-white rounded-[28px] md:rounded-[34px] border-2 border-slate-100 p-5 md:p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                <UserIcon size={20} />
              </div>
              <div>
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] block leading-none mb-1">
                  Vista Personal
                </span>
                <h4 className="text-sm font-black text-[#0F172A] uppercase italic tracking-tight">
                  Ver Todo Mi Contenido Asignado
                </h4>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowAllClientsForMember((prev) => !prev)}
                aria-pressed={showAllClientsForMember}
                className={`inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-2xl border-2 text-xs font-black uppercase tracking-wide italic transition-all cursor-pointer active:scale-[0.98] ${
                  showAllClientsForMember
                    ? 'bg-blue-600 border-blue-600 text-white shadow-md shadow-blue-500/20'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                {showAllClientsForMember ? (
                  <CheckSquare size={16} className="shrink-0 text-white" />
                ) : (
                  <Square size={16} className="shrink-0 text-slate-400" />
                )}
                <span>Ver todo mi contenido asignado en todas las cuentas</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* MODAL: A REVISAR (Solicitar comentario en la tarjeta) */}
      {reviewModalTarget && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-[#0F172A]/80 backdrop-blur-sm"
          onClick={() => !isSubmittingReview && setReviewModalTarget(null)}
        >
          <div
            className="bg-white rounded-[32px] shadow-2xl w-full max-w-lg p-6 md:p-8 space-y-6 border border-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black uppercase tracking-wider mb-2">
                  <MessageSquare size={12} />
                  A Revisar
                </div>
                <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tight">
                  {reviewModalTarget.content.title || 'Sin Título'}
                </h3>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mt-0.5">
                  {reviewModalTarget.clientName}
                </p>
              </div>
              <button
                onClick={() => setReviewModalTarget(null)}
                disabled={isSubmittingReview}
                className="p-2 bg-slate-100 text-slate-500 hover:text-slate-800 rounded-xl cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitReviewComment} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                  Comentario u observación para la tarjeta
                </label>
                <textarea
                  required
                  autoFocus
                  rows={4}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Describe qué se debe revisar o ajustar en esta pieza..."
                  className="w-full bg-white border-2 border-slate-200 focus:border-amber-500 rounded-2xl p-4 text-xs font-bold text-[#0F172A] placeholder:text-slate-400 outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={isSubmittingReview}
                  onClick={() => setReviewModalTarget(null)}
                  className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReview}
                  className="px-6 py-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-black uppercase tracking-wider italic flex items-center gap-2 shadow-lg shadow-amber-200 cursor-pointer disabled:opacity-50"
                >
                  <Send size={14} />
                  {isSubmittingReview ? 'Enviando...' : 'Enviar y Marcar A Revisar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: LISTO (Las 2 fechas + Marcar entregada + Aprobar video) */}
      {readyModalTarget && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-[#0F172A]/80 backdrop-blur-sm"
          onClick={() => !isSubmittingReady && setReadyModalTarget(null)}
        >
          <div
            className="bg-white rounded-[32px] shadow-2xl w-full max-w-xl p-6 md:p-8 space-y-6 border border-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase tracking-wider mb-2">
                  <Calendar size={12} />
                  Control de Fechas y Aprobación
                </div>
                <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tight">
                  {readyModalTarget.content.title || 'Sin Título'}
                </h3>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mt-0.5">
                  {readyModalTarget.clientName}
                </p>
              </div>
              <button
                onClick={() => setReadyModalTarget(null)}
                disabled={isSubmittingReady}
                className="p-2 bg-slate-100 text-slate-500 hover:text-slate-800 rounded-xl cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4">
              {/* Entrega */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 flex-1">
                  <label className="text-[10px] font-black text-slate-700 uppercase tracking-wider italic block">
                    Fecha de Entrega
                  </label>
                  <input
                    type="date"
                    value={modalDeliveryDate}
                    onChange={(e) => setModalDeliveryDate(e.target.value)}
                    onClick={(e) => (e.target as any).showPicker?.()}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#0F172A] outline-none"
                  />
                </div>
                <label className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 cursor-pointer shrink-0 select-none">
                  <input
                    type="checkbox"
                    checked={modalDeliveryCompleted}
                    onChange={(e) => setModalDeliveryCompleted(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <span className="text-xs font-black text-[#0F172A] uppercase tracking-wider">Entregada</span>
                </label>
              </div>

              {/* Publicación */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 flex-1">
                  <label className="text-[10px] font-black text-slate-700 uppercase tracking-wider italic block">
                    Fecha de Publicación
                  </label>
                  <input
                    type="date"
                    value={modalPublishDate}
                    onChange={(e) => setModalPublishDate(e.target.value)}
                    onClick={(e) => (e.target as any).showPicker?.()}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#0F172A] outline-none"
                  />
                </div>
                <label className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 cursor-pointer shrink-0 select-none">
                  <input
                    type="checkbox"
                    checked={modalPublishCompleted}
                    onChange={(e) => setModalPublishCompleted(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <span className="text-xs font-black text-[#0F172A] uppercase tracking-wider">Entregada</span>
                </label>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isSubmittingReady}
                onClick={() => handleSaveReadyDates(false)}
                className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-[#0F172A] rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                Guardar Fechas
              </button>

              <button
                type="button"
                disabled={isSubmittingReady}
                onClick={() => handleSaveReadyDates(true)}
                className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider italic flex items-center justify-center gap-2 shadow-lg shadow-emerald-200 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 size={16} />
                {isSubmittingReady ? 'Procesando...' : 'Marcar Video como Aprobado'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL SOLO LECTURA: CONTENIDOS APROBADOS PREVIAMENTE */}
      {isApprovedModalOpen && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-[#0F172A]/80 backdrop-blur-sm"
          onClick={() => setIsApprovedModalOpen(false)}
        >
          <div
            className="bg-white rounded-[32px] shadow-2xl w-full max-w-4xl max-h-[85vh] flex flex-col border border-slate-100 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 md:px-8 border-b border-slate-100 flex items-center justify-between gap-4 shrink-0">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black uppercase tracking-wider mb-1.5">
                  <CheckCircle2 size={12} />
                  Solo Lectura · {approvedContents.length} {approvedContents.length === 1 ? 'contenido' : 'contenidos'}
                </div>
                <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tight">
                  Contenidos Aprobados Previamente
                </h3>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mt-0.5">
                  {selectedClientLabel} · {activeQuarter}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsApprovedModalOpen(false)}
                className="p-2 bg-slate-100 text-slate-500 hover:text-slate-800 rounded-xl cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 md:p-8">
              {approvedContents.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <CheckCircle2 size={36} className="mx-auto mb-3 text-slate-300" />
                  <p className="text-sm font-black uppercase italic tracking-widest">
                    No hay contenidos aprobados
                  </p>
                  <p className="text-xs text-slate-400 mt-1 font-bold uppercase">
                    Aún no se registran piezas en estado Aprobado para {selectedClientLabel} ({activeQuarter}).
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[9px] font-black text-slate-400 uppercase tracking-wider italic whitespace-nowrap">
                        <th className="py-3 px-4">Título</th>
                        <th className="py-3 px-3">Formato</th>
                        <th className="py-3 px-3">Responsable</th>
                        <th className="py-3 px-3 text-center">Entrega</th>
                        <th className="py-3 px-3 text-center">Publicación</th>
                        <th className="py-3 px-3 text-right">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {approvedContents.map(({ content, campaignId }, idx) => {
                        const assignedUser = users.find(u => u.id === content.memberId);
                        const assignedUserName = assignedUser?.name || assignedUser?.email || 'Sin asignar';
                        return (
                          <tr key={`${campaignId}-approved-${content.id}-${idx}`} className="hover:bg-slate-50/60">
                            <td className="py-3 px-4 font-black text-slate-900 italic">
                              {content.title || 'Sin Título'}
                            </td>
                            <td className="py-3 px-3 text-slate-600 font-bold uppercase text-[10px]">
                              {content.format || '—'}
                            </td>
                            <td className="py-3 px-3 text-slate-700 font-bold text-[11px]">
                              {assignedUserName}
                            </td>
                            <td className="py-3 px-3 text-center text-[11px] font-semibold text-slate-500 tabular-nums whitespace-nowrap">
                              {parseStrictDate(content.deliveryDate) ? formatDateTooltip(content.deliveryDate) : '—'}
                            </td>
                            <td className="py-3 px-3 text-center text-[11px] font-semibold text-slate-500 tabular-nums whitespace-nowrap">
                              {parseStrictDate(content.publishDate) ? formatDateTooltip(content.publishDate) : '—'}
                            </td>
                            <td className="py-3 px-3 text-right">
                              <span className="inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider italic bg-emerald-100 text-emerald-700 border border-emerald-300">
                                Aprobado
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-6 py-4 md:px-8 bg-slate-50 border-t border-slate-100 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setIsApprovedModalOpen(false)}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-black uppercase tracking-wider italic cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
